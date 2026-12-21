package com.minecart.server.web;

import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.google.common.net.InetAddresses;
import com.google.gson.*;
import com.google.gson.stream.JsonReader;
import com.google.gson.stream.JsonToken;
import io.netty.buffer.Unpooled;
import io.netty.channel.ChannelFutureListener;
import io.netty.channel.ChannelHandlerContext;
import io.netty.handler.codec.http.*;
import io.netty.handler.codec.http.cookie.ServerCookieDecoder;
import org.slf4j.LoggerFactory;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.io.IOException;
import java.io.StringReader;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.*;

import static com.minecart.server.web.WebCircuit.*;
import static io.netty.handler.codec.http.HttpHeaderNames.*;
import static io.netty.handler.codec.http.HttpResponseStatus.*;
import static io.netty.handler.codec.http.HttpVersion.HTTP_1_1;
import static java.nio.charset.StandardCharsets.UTF_8;
import static java.nio.file.StandardCopyOption.*;

/** Single writer for accounts, projects and publications. Never block simulation or Netty on disk or hashing. */
final class LibraryApi implements AutoCloseable {
    static final int MAX_REQUEST = 8 * 1024 * 1024 + 4096;
    static final Gson JSON = new GsonBuilder().setStrictness(Strictness.STRICT)
            .serializeNulls().disableHtmlEscaping().create();
    private static final String COOKIE_NAME = "circuits_session";
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of();
    private static final int ITERATIONS = 600_000;
    private final ExecutorService worker = new ThreadPoolExecutor(1, 1, 0L, TimeUnit.SECONDS,
            new ArrayBlockingQueue<>(8), Thread.ofPlatform().name("web-library").factory());
    private final Cache<String, String> sessions = CacheBuilder.newBuilder().maximumSize(4096)
            .expireAfterWrite(Duration.ofHours(24)).build();
    private final Cache<String, Counter> attempts = CacheBuilder.newBuilder().maximumSize(8192)
            .expireAfterWrite(Duration.ofMinutes(1)).build();
    private final Path accounts;
    private final DesignStore store;

    LibraryApi(Path root, int maxParts) {
        accounts = root.resolve("accounts");
        store = new DesignStore(root, maxParts);
    }

    @Override public void close() {
        worker.close();
    }

    void accept(ChannelHandlerContext ctx, FullHttpRequest request) {
        var headers = request.headers();
        String origin = headers.get(ORIGIN);
        String host = headers.get(HOST);
        String type = headers.get(CONTENT_TYPE, "").split(";", 2)[0].trim();
        if (!HttpMethod.POST.equals(request.method())) {
            error(ctx, METHOD_NOT_ALLOWED, "Use POST.");
        } else if (host == null || origin == null || headers.getAll(ORIGIN).size() != 1
                || headers.getAll(HOST).size() != 1
                || !(origin.equalsIgnoreCase("https://" + host) || origin.equalsIgnoreCase("http://" + host))) {
            error(ctx, FORBIDDEN, "Use the editor on this server.");
        } else if (!"application/json".equalsIgnoreCase(type) || headers.getAll(CONTENT_TYPE).size() != 1) {
            error(ctx, UNSUPPORTED_MEDIA_TYPE, "Use JSON.");
        } else {
            String cookie = ServerCookieDecoder.STRICT.decode(headers.get(COOKIE, "")).stream()
                    .filter(c -> COOKIE_NAME.equals(c.name())).map(c -> c.value()).findFirst().orElse("");
            String ip = rateLimitAddress(((InetSocketAddress) ctx.channel().remoteAddress()).getAddress(),
                    headers, Boolean.getBoolean("circuitslib.loopbackProxy"));
            boolean secure = origin.regionMatches(true, 0, "https:", 0, 6);
            // Copy before Netty releases the aggregated request. No references to other headers survive.
            String body = request.content().toString(UTF_8);
            try {
                worker.execute(() -> handle(ctx, ip, cookie, secure, body));
            } catch (RejectedExecutionException busy) {
                error(ctx, SERVICE_UNAVAILABLE, "Library busy. Try again shortly.");
            }
        }
    }

    // Direct Caddy overwrites X-Forwarded-For with the peer IP. Never trust a chain
    // or forwarded addresses on standalone servers and non-loopback connections.
    static String rateLimitAddress(InetAddress peer, HttpHeaders headers, boolean loopbackProxy) {
        if (loopbackProxy && peer.isLoopbackAddress()) {
            var values = headers.getAll("X-Forwarded-For");
            if (values.size() == 1 && InetAddresses.isInetAddress(values.getFirst()))
                return InetAddresses.forString(values.getFirst()).getHostAddress();
        }
        return peer.getHostAddress();
    }

    private void handle(ChannelHandlerContext ctx, String ip, String cookie, boolean secure, String body) {
        try {
            limit("ip:" + ip, 600);
            JsonObject input = parse(body);
            String action = string(input, "action");
            String user = sessions.getIfPresent(cookie);
            String setCookie = null;
            Object result;
            switch (action) {
                case "me" -> result = new Identity(user);
                case "login", "signup", "logout" -> {
                    if (!action.equals("logout")) {
                        limit("login:" + ip, 20);
                        user = authenticate(input, action.equals("signup"));
                    } else user = null;
                    sessions.invalidate(cookie);
                    String token = user != null ? random(32) : "";
                    if (user != null) sessions.put(token, user);
                    setCookie = COOKIE_NAME + "=" + token + "; Path=/api; HttpOnly; SameSite=Strict; Max-Age="
                            + (user == null ? 0 : 86400) + (secure ? "; Secure" : "");
                    result = new Identity(user);
                }
                default -> result = store.apply(action, input, user);
            }
            respond(ctx, OK, JSON.toJson(result), setCookie);
        } catch (Problem p) {
            error(ctx, p.status, p.getMessage());
        } catch (IOException | GeneralSecurityException e) {
            // Storage paths can contain unlisted publication tokens. Never log inputs or paths.
            LoggerFactory.getLogger(LibraryApi.class).warn("Library operation failed ({})", e.getClass().getSimpleName());
            error(ctx, INTERNAL_SERVER_ERROR, "Could not read or save this item.");
        } catch (RuntimeException e) {
            error(ctx, BAD_REQUEST, "Invalid request or board.");
        }
    }

    private static JsonObject parse(String body) throws IOException {
        try (var reader = new JsonReader(new StringReader(body))) {
            reader.setNestingLimit(52);
            reader.setStrictness(Strictness.STRICT);
            JsonObject value = JSON.fromJson(reader, JsonObject.class);
            require(value != null && reader.peek() == JsonToken.END_DOCUMENT);
            return value;
        } catch (com.google.gson.stream.MalformedJsonException e) {
            throw new Problem(BAD_REQUEST, "Malformed JSON.");
        }
    }

    private record Identity(String user) {}
    private record Password(String salt, int iterations, String hash) {}

    private String authenticate(JsonObject input, boolean signup) throws IOException, GeneralSecurityException {
        String name = string(input, "username").toLowerCase(Locale.ROOT);
        String password = string(input, "password");
        if (!name.matches("[a-z0-9_-]{3,32}"))
            throw new Problem(BAD_REQUEST, "Use 3–32 letters (A–Z), digits, underscores or hyphens.");
        if (password.length() < 8 || password.length() > 256 || !UTF_8.newEncoder().canEncode(password))
            throw new Problem(BAD_REQUEST, "Use a password of 8–256 characters.");
        limit("account:" + name, 10);
        Path file = accounts.resolve(name + ".json");
        boolean existing = !Files.notExists(file);
        if (signup && existing) throw new Problem(CONFLICT, "Username is already in use.");
        Password saved = existing ? JSON.fromJson(Files.readString(file), Password.class) : null;
        String salt = saved == null ? random(16) : saved.salt;
        int iterations = saved == null ? ITERATIONS : saved.iterations;
        var spec = new PBEKeySpec(password.toCharArray(), HEX.parseHex(salt), iterations, 256);
        byte[] candidate;
        try {
            candidate = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
        } finally {
            spec.clearPassword();
        }
        if (signup) {
            write(file, JSON.toJson(new Password(salt, iterations, HEX.formatHex(candidate))));
        } else if (saved == null || !MessageDigest.isEqual(HEX.parseHex(saved.hash), candidate)) {
            throw new Problem(UNAUTHORIZED, "Incorrect username or password.");
        }
        return name;
    }

    private static final class Counter { int count; }

    private void limit(String key, int max) {
        Counter counter = attempts.getIfPresent(key);
        if (counter == null) {
            counter = new Counter();
            attempts.put(key, counter);
        }
        if (++counter.count > max) throw new Problem(TOO_MANY_REQUESTS, "Too many requests. Wait a minute.");
    }

    static String random(int bytes) {
        byte[] value = new byte[bytes];
        RANDOM.nextBytes(value);
        return HEX.formatHex(value);
    }

    static void write(Path file, String json) throws IOException {
        Path dir = Files.createDirectories(file.getParent());
        Path temp = Files.createTempFile(dir, ".writing", ".tmp");
        try {
            Files.writeString(temp, json);
            Files.move(temp, file, ATOMIC_MOVE, REPLACE_EXISTING);
        } finally {
            Files.deleteIfExists(temp);
        }
    }

    static final class Problem extends RuntimeException {
        final HttpResponseStatus status;

        Problem(HttpResponseStatus status, String message) {
            super(message);
            this.status = status;
        }
    }

    private static void error(ChannelHandlerContext ctx, HttpResponseStatus status, String message) {
        respond(ctx, status, JSON.toJson(Map.of("error", message)), null);
    }

    private static void respond(ChannelHandlerContext ctx, HttpResponseStatus status, String body, String cookie) {
        var response = new DefaultFullHttpResponse(HTTP_1_1, status, Unpooled.copiedBuffer(body, UTF_8));
        response.headers().set(CONTENT_TYPE, "application/json; charset=utf-8")
                .set(CONTENT_LENGTH, response.content().readableBytes()).set(CONNECTION, "close")
                .set(CACHE_CONTROL, "no-store").set("X-Content-Type-Options", "nosniff");
        if (cookie != null) response.headers().set(SET_COOKIE, cookie);
        ctx.writeAndFlush(response).addListener(ChannelFutureListener.CLOSE);
    }
}
