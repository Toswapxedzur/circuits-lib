package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import com.google.gson.Gson;

import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;

/** Standalone yellow board studies. The drawn faces use one pixel per model unit. */
public final class BasePreview extends ApplicationAdapter {
    private static final Path ART = Path.of("docs/renders/base");
    private static final Path ASSETS = Path.of("display/build/base/assets");
    private static final Path BOARD = Path.of("display/src/main/resources/models/parts/base_yellow.json");
    private static final List<String> OPTIONS = List.of("B", "C", "D");
    private static final List<String> BLENDS = List.of("B", "BC1", "BC2", "BC3");
    private static final List<String> STUDS = List.of("BC3", "BC3a", "BC3b", "BC3c");
    private static final int[] PALETTE = {
        0xbd790b, 0xde980c, 0xf3b914, 0xffcf30, 0xffe572, 0xbfc6d7, 0xdbe0ed, 0xf3f5fa,
        0xe9a810, 0xfac522 // intermediate yellow shades for softer transitions
    };
    private static final Color BG = new Color(40, 46, 58);

    public static void main(String[] args) throws IOException {
        Files.createDirectories(ASSETS.resolve("models/parts"));
        Files.createDirectories(ASSETS.resolve("textures/parts"));
        for (String id : OPTIONS) export(id);
        for (String id : BLENDS.subList(1, BLENDS.size())) export(id);
        for (String id : STUDS.subList(1, STUDS.size())) export(id);
        exportDiode();
        var config = new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960, 540);
        config.setBackBufferConfig(8, 8, 8, 8, 24, 0, 4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30, 3, 2);
        new Lwjgl3Application(new BasePreview(), config);
    }

    private static List<String> drawing(String id) throws IOException {
        var rows = Files.readAllLines(ART.resolve(id + ".txt"));
        // Only the first three blends use a centre patch. Later studies are full drawings.
        if (!id.matches("BC[123]")) return rows;
        var base = Files.readAllLines(ART.resolve("B.txt"));
        if (rows.size() != 5) throw new IllegalArgumentException(id);
        for (int y = 0; y < rows.size(); y++) {
            String patch = rows.get(y);
            if (!patch.matches("[0-4]{15}")) throw new IllegalArgumentException(patch);
            String row = base.get(y + 2);
            base.set(y + 2, row.substring(0, 9) + patch + row.substring(24));
        }
        return base;
    }

    private static void export(String id) throws IOException {
        Gson gson = new Gson();
        var board = gson.fromJson(Files.readString(BOARD), ModelJson.class);
        board.id = "blank_" + id;
        var drawing = drawing(id);
        var underside = Files.readAllLines(ART.resolve("shell.txt"));
        if (drawing.size() != 11 || underside.size() != 9 ||
                drawing.stream().anyMatch(row -> !row.matches("[0-489]{33}")))
            throw new IllegalArgumentException(id);
        var top = drawing.subList(0, 9);
        var front = List.of(drawing.get(9), "7".repeat(33), "6".repeat(33), drawing.get(10));
        var end = List.of("111111111", "666666666", "555555555", "000000000");

        // Editable, upright texture net. Left and right end faces flank the long front face.
        var net = new BufferedImage(51, 26, BufferedImage.TYPE_INT_ARGB);
        paint(net, top, 9, 0);
        paint(net, front, 9, 9);
        paint(net, end, 0, 9);
        paint(net, end, 42, 9);
        paint(net, underside, 9, 13);
        paint(net, front, 9, 22);
        ImageIO.write(net, "png", ART.resolve(id + "-net.png").toFile());
        ImageIO.write(net.getSubimage(9, 0, 33, 9), "png", ART.resolve(id + "-top.png").toFile());

        // Only replace outward faces of the three plastic layers. Studs and sockets stay stock.
        face(board, 1, "up", top.reversed());
        face(board, 0, "down", underside);
        for (int box = 0; box < 3; box++) {
            int start = box == 0 ? 3 : box == 1 ? 0 : 1;
            int stop = start + (box == 2 ? 2 : 1);
            var edge = front.subList(start, stop).reversed();
            face(board, box, "south", edge);
            face(board, box, "north", edge);
            var cap = end.subList(start, stop).reversed();
            var columns = new java.util.ArrayList<String>();
            for (int x = 0; x < 9; x++) {
                var column = new StringBuilder();
                for (String row : cap) column.append(row.charAt(x));
                columns.add(column.toString());
            }
            face(board, box, "east", columns);
            face(board, box, "west", columns.reversed());
        }
        Files.writeString(ASSETS.resolve("models/parts/" + board.id + ".json"), gson.toJson(board));
    }

    // Reuse BC3b's exported plastic faces. The one printed face gets its own sprite.
    private static void exportDiode() throws IOException {
        var gson = new Gson();
        var base = gson.fromJson(Files.readString(ASSETS.resolve("models/parts/blank_BC3b.json")), ModelJson.class);
        var diode = gson.fromJson(Files.readString(BOARD.resolveSibling("diode.json")), ModelJson.class);
        var sprites = ASSETS.resolve("textures/parts");
        String original = diode.elements.get(1).faces.get("up");
        var printed = ImageIO.read(Path.of("display/src/main/resources/textures/parts", original + ".png").toFile());
        for (int box = 0; box < 3; box++) {
            var layer = base.elements.get(box);
            var target = diode.elements.get(box);
            if (!java.util.Arrays.equals(target.from, layer.from) || !java.util.Arrays.equals(target.to, layer.to))
                throw new IllegalStateException("Diode base dimensions differ at layer " + box);
            target.faces.putAll(layer.faces);
        }
        diode.id = "diode_BC3b";
        var faces = diode.elements.get(1).faces;
        var top = ImageIO.read(sprites.resolve(faces.get("up") + ".png").toFile());
        // The original 1-pixel trace runs between the inside edges of the two studs.
        for (int x = 6; x <= 26; x++) top.setRGB(x, 4, printed.getRGB(x, 4));
        String key = diode.id + "_top";
        faces.put("up", key);
        ImageIO.write(top, "png", sprites.resolve(key + ".png").toFile());
        Files.writeString(ASSETS.resolve("models/parts/" + diode.id + ".json"), gson.toJson(diode));
    }

    private static void paint(BufferedImage dst, List<String> lines, int left, int top) {
        for (int y = 0; y < lines.size(); y++) {
            String row = lines.get(y);
            if (row.length() != lines.getFirst().length() || !row.matches("[0-9]+"))
                throw new IllegalArgumentException(row);
            for (int x = 0; x < row.length(); x++)
                dst.setRGB(left + x, top + y, 0xff000000 | PALETTE[row.charAt(x)-'0']);
        }
    }

    private static void face(ModelJson board, int box, String side, List<String> lines) throws IOException {
        var faces = board.elements.get(box).faces;
        int w = lines.getFirst().length(), h = lines.size();
        if (!faces.get(side).endsWith("_" + w + "x" + h)) throw new IllegalArgumentException(box + side);
        var map = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        paint(map, lines, 0, 0);
        String key = board.id + "_" + box + "_" + side;
        faces.put(side, key);
        ImageIO.write(map, "png", ASSETS.resolve("textures/parts/" + key + ".png").toFile());
    }

    @Override public void create() {
        sheet(OPTIONS, "comparison.png");
        sheet(BLENDS, "blends.png");
        sheet(STUDS, "studs.png");
        diodeSheet();
        Gdx.app.exit();
    }

    private static void diodeSheet() {
        var loader = new ModelLoader();
        var page = new BufferedImage(1600, 660, BufferedImage.TYPE_INT_RGB);
        var g = page.createGraphics();
        g.setColor(BG);
        g.fillRect(0, 0, page.getWidth(), page.getHeight());
        g.setColor(new Color(232, 238, 248));
        g.setFont(new Font("SansSerif", Font.BOLD, 30));
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        try {
            for (int i = 0; i < 2; i++) {
                var model = loader.model(i == 0 ? "diode" : "diode_BC3b");
                var angle = Artwork.capture(model, 20, BG, 29, 104, 100);
                var top = Artwork.capture(model, 20, BG, 0, 150, 0);
                int cx = 400 + 800 * i;
                g.drawImage(angle, cx-angle.getWidth()/2, 195-angle.getHeight()/2, null);
                g.drawImage(top, cx-top.getWidth()/2, 485-top.getHeight()/2, null);
                String title = i == 0 ? "Original" : "BC3b";
                g.drawString(title, cx-g.getFontMetrics().stringWidth(title)/2, 625);
            }
            ImageIO.write(page, "png", ART.resolve("diode-comparison.png").toFile());
            ImageIO.write(page.getSubimage(800, 0, 800, 390), "png", ART.resolve("diode-BC3b.png").toFile());
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } finally {
            g.dispose();
        }
    }

    private static void sheet(List<String> options, String output) {
        var loader = new ModelLoader();
        var sheet = new BufferedImage(1640, 360 * options.size(), BufferedImage.TYPE_INT_RGB);
        var g = sheet.createGraphics();
        g.setColor(BG);
        g.fillRect(0, 0, sheet.getWidth(), sheet.getHeight());
        g.setColor(new Color(232, 238, 248));
        g.setFont(new Font("SansSerif", Font.BOLD, 38));
        if (options.stream().anyMatch(id -> id.length() > 3)) g.setFont(g.getFont().deriveFont(32f));
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        try {
            for (int i = 0; i < options.size(); i++) {
                String id = options.get(i);
                var model = loader.model("blank_" + id);
                var angle = Artwork.capture(model, 21, BG, 29, 104, 100);
                var top = Artwork.capture(model, 21, BG, 0, 150, 0);
                int y = 180 + 360*i;
                g.drawString(id, id.length() == 1 ? 40 : 12, y+14);
                g.drawImage(angle, 485-angle.getWidth()/2, y-angle.getHeight()/2, null);
                g.drawImage(top, 1240-top.getWidth()/2, y-top.getHeight()/2, null);
                var single = new BufferedImage(840, 432, BufferedImage.TYPE_INT_RGB);
                var frame = single.createGraphics();
                frame.setColor(BG);
                frame.fillRect(0, 0, single.getWidth(), single.getHeight());
                frame.drawImage(angle, (single.getWidth()-angle.getWidth())/2, (single.getHeight()-angle.getHeight())/2, null);
                frame.dispose();
                ImageIO.write(single, "png", ART.resolve(id + ".png").toFile());
            }
            ImageIO.write(sheet, "png", ART.resolve(output).toFile());
        } catch (IOException ex) {
            throw new UncheckedIOException(ex);
        } finally {
            g.dispose();
        }
    }
}
