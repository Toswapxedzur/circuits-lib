package com.minecart.server.web;

import com.minecart.registry.AllComponents;
import com.minecart.registry.AllElementInfos;
import com.minecart.spice.NgSpice;
import io.netty.bootstrap.ServerBootstrap;
import io.netty.channel.*;
import io.netty.channel.nio.NioIoHandler;
import io.netty.channel.socket.nio.NioServerSocketChannel;
import io.netty.handler.codec.http.*;
import io.netty.handler.codec.http.websocketx.*;
import io.netty.handler.timeout.ReadTimeoutHandler;
import io.netty.util.concurrent.DefaultEventExecutor;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import static io.netty.handler.codec.http.HttpHeaderNames.*;
import static io.netty.handler.codec.http.HttpResponseStatus.*;
import static io.netty.handler.codec.http.HttpVersion.HTTP_1_1;

/** Standalone browser endpoint. The dedicated binary protocol server stays independent. */
public final class WebServer implements AutoCloseable {
    private final EventLoopGroup io = new MultiThreadIoEventLoopGroup(2, NioIoHandler.newFactory());
    private final DefaultEventExecutor simulation = new DefaultEventExecutor();
    private final Channel listener;
    private final LibraryApi api;

    public static void main(String[] args) throws Exception {
        int port = args.length == 0 ? 4876 : Integer.parseInt(args[0]);
        String host = env("CIRCUITSLIB_HOST", "127.0.0.1");
        WebServer server = new WebServer(new InetSocketAddress(host, port), Path.of(env("CIRCUITSLIB_ROOMS", "rooms")),
                Path.of(System.getProperty("circuitslib.dist", "web/dist")),
                Integer.parseInt(env("CIRCUITSLIB_MAX_PARTS", "2048")),
                Integer.parseInt(env("CIRCUITSLIB_MAX_BYTES", "2097152")));
        Runtime.getRuntime().addShutdownHook(new Thread(server::close, "web-shutdown"));
        LoggerFactory.getLogger(WebServer.class).info("CircuitsLib http://{}:{}/  WebSocket /ws  ngspice {}",
                host, server.port(), NgSpice.loadedFrom());
        server.listener.closeFuture().sync();
    }

    private static String env(String key, String fallback) {
        return System.getenv().getOrDefault(key, fallback);
    }

    WebServer(InetSocketAddress address, Path data, Path dist, int maxParts, int maxBytes) throws IOException {
        api = new LibraryApi(data.resolve("library"), maxParts);
        try {
            if (maxParts < 1 || maxBytes < 1) throw new IllegalArgumentException("Limits must be positive");
            AllComponents.init();
            AllElementInfos.init();
            if (!NgSpice.available()) throw new IOException("libngspice is unavailable");
            Rooms rooms = new Rooms(data, maxParts);
            listener = new ServerBootstrap().group(io).channel(NioServerSocketChannel.class)
                    .childOption(ChannelOption.TCP_NODELAY, true)
                    .childOption(ChannelOption.WRITE_BUFFER_WATER_MARK,
                            new WriteBufferWaterMark(256 * 1024, Math.max(4 * 1024 * 1024, maxBytes)))
                    .childHandler(new ChannelInitializer<>() {
                        @Override protected void initChannel(Channel channel) {
                            channel.pipeline().addLast(
                                    new ReadTimeoutHandler(45),
                                    new HttpServerCodec(),
                                    new HttpObjectAggregator(LibraryApi.MAX_REQUEST),
                                    new Assets(dist, data.resolve("library"), api),
                                    new WebSocketServerProtocolHandler("/ws", null, false, maxBytes),
                                    new WebSocketFrameAggregator(maxBytes),
                                    new Connection(rooms));
                        }
                    }).bind(address).syncUninterruptibly().channel();
            simulation.scheduleAtFixedRate(rooms::tick, 50, 50, TimeUnit.MILLISECONDS);
        } catch (Throwable failure) {
            close();
            throw failure;
        }
    }

    int port() {
        return ((InetSocketAddress) listener.localAddress()).getPort();
    }

    @Override public void close() {
        // Channel shutdown enqueues the final leave before the simulation worker drains.
        io.shutdownGracefully(0, 5, TimeUnit.SECONDS).syncUninterruptibly();
        api.close();
        simulation.shutdownGracefully(0, 5, TimeUnit.SECONDS).syncUninterruptibly();
    }

    private final class Connection extends SimpleChannelInboundHandler<WebSocketFrame> {
        private final Rooms rooms;
        private final AtomicInteger pending = new AtomicInteger();
        private ScheduledFuture<?> heartbeat;

        Connection(Rooms rooms) {
            this.rooms = rooms;
        }

        @Override protected void channelRead0(ChannelHandlerContext ctx, WebSocketFrame frame) {
            if (!(frame instanceof TextWebSocketFrame text) || pending.incrementAndGet() > 8) {
                ctx.close();
                return;
            }
            String message = text.text();
            simulation.execute(() -> {
                try {
                    rooms.receive(ctx.channel(), message);
                } finally {
                    pending.decrementAndGet();
                }
            });
        }

        @Override public void userEventTriggered(ChannelHandlerContext ctx, Object evt) {
            if (evt instanceof WebSocketServerProtocolHandler.HandshakeComplete) {
                heartbeat = ctx.executor().scheduleAtFixedRate(
                        () -> ctx.writeAndFlush(new PingWebSocketFrame()), 15, 15, TimeUnit.SECONDS);
            }
        }

        @Override public void channelInactive(ChannelHandlerContext ctx) {
            if (heartbeat != null) {
                heartbeat.cancel(false);
                simulation.execute(() -> rooms.leave(ctx.channel()));
            }
        }

        @Override public void exceptionCaught(ChannelHandlerContext ctx, Throwable cause) {
            ctx.close();
        }
    }

    private static final class Assets extends SimpleChannelInboundHandler<FullHttpRequest> {
        private final Path dist;
        private final Path library;
        private final LibraryApi api;

        Assets(Path dist, Path library, LibraryApi api) {
            this.library = library;
            this.api = api;
            this.dist = dist.toAbsolutePath().normalize();
        }

        @Override protected void channelRead0(ChannelHandlerContext ctx, FullHttpRequest request) throws IOException {
            if (!request.decoderResult().isSuccess()) {
                respond(ctx, BAD_REQUEST);
                return;
            }
            if (request.uri().equals("/api")) {
                api.accept(ctx, request);
                return;
            }
            if (request.uri().equals("/ws")) {
                String host = request.headers().get(HOST);
                String origin = request.headers().get(ORIGIN);
                if (host == null || origin != null && !(origin.equalsIgnoreCase("http://" + host)
                        || origin.equalsIgnoreCase("https://" + host))) {
                    respond(ctx, FORBIDDEN);
                } else {
                    ctx.fireChannelRead(request.retain());
                }
                return;
            }
            boolean head = request.method().equals(HttpMethod.HEAD);
            if (!head && !request.method().equals(HttpMethod.GET)) {
                respond(ctx, METHOD_NOT_ALLOWED);
                return;
            }
            String path = new QueryStringDecoder(request.uri()).path();
            if (path.equals("/")) path = "/index.html";
            if (!path.startsWith("/") || path.indexOf('\0') >= 0) {
                respond(ctx, BAD_REQUEST);
                return;
            }
            Path file = dist.resolve(path.substring(1)).normalize();
            if (!file.startsWith(dist) || !Files.isRegularFile(file)) {
                respond(ctx, NOT_FOUND);
                return;
            }
            Path resolved = file.toRealPath();
            if (!resolved.startsWith(dist.toRealPath())
                    || Files.exists(library) && resolved.startsWith(library.toRealPath())) {
                respond(ctx, NOT_FOUND);
                return;
            }
            long size = Files.size(file);
            HttpResponse response = new DefaultHttpResponse(HTTP_1_1, OK);
            response.headers().set(CONTENT_TYPE, contentType(path)).set(CONTENT_LENGTH, size)
                    .set(CONNECTION, "close").set("X-Content-Type-Options", "nosniff")
                    .set(CACHE_CONTROL, "no-cache");
            ctx.write(response);
            if (!head && size > 0) ctx.write(new DefaultFileRegion(file.toFile(), 0, size));
            ctx.writeAndFlush(LastHttpContent.EMPTY_LAST_CONTENT).addListener(ChannelFutureListener.CLOSE);
        }

        private static String contentType(String path) {
            return switch (path.substring(path.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT)) {
                case "html" -> "text/html; charset=utf-8";
                case "js", "mjs" -> "text/javascript; charset=utf-8";
                case "css" -> "text/css; charset=utf-8";
                case "json" -> "application/json";
                case "wasm" -> "application/wasm";
                case "woff2" -> "font/woff2";
                case "png" -> "image/png";
                case "svg" -> "image/svg+xml";
                case "webmanifest" -> "application/manifest+json";
                default -> "application/octet-stream";
            };
        }

        private static void respond(ChannelHandlerContext ctx, HttpResponseStatus status) {
            var response = new DefaultFullHttpResponse(HTTP_1_1, status);
            response.headers().set(CONTENT_LENGTH, 0).set(CONNECTION, "close");
            ctx.writeAndFlush(response).addListener(ChannelFutureListener.CLOSE);
        }
    }
}
