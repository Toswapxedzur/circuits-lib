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
import java.util.Arrays;
import java.util.List;

/** Maps authored pixel grids to copies of the diode. No writes to display/src. */
public final class DiodePreview extends ApplicationAdapter {
    private static final Path ART = Path.of("docs/renders/diode");
    private static final Path ASSETS = Path.of("display/build/diode/assets");
    private static final Path MODEL = Path.of("models/parts/diode.json");
    private static final Color BG = new Color(42, 48, 60);
    private static final String[] LABELS = {"Original", "A", "B", "C", "D", "E"};
    private static final int[] WHITE = {0xb2b6c7, 0xced2df, 0xe0e4ed, 0xf4f6fa, 0xffffff};
    private static final int TRACE = 0xd42524;

    public static void main(String[] args) throws IOException {
        Files.createDirectories(ASSETS.resolve("models/parts"));
        Files.createDirectories(ASSETS.resolve("textures/parts"));
        for (int i = 1; i < LABELS.length; i++) export(LABELS[i]);
        var config = new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960, 540);
        config.setBackBufferConfig(8, 8, 8, 8, 24, 0, 4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30, 3, 2);
        new Lwjgl3Application(new DiodePreview(), config);
    }

    private static int[] palette(String line) {
        if (!line.matches("(?i)[a-f0-9]{6}( [a-f0-9]{6}){4}")) throw new IllegalArgumentException(line);
        return Arrays.stream(line.split(" ")).mapToInt(c -> Integer.parseInt(c, 16)).toArray();
    }

    private static void export(String label) throws IOException {
        var gson = new Gson();
        var model = gson.fromJson(Files.readString(Path.of("display/src/main/resources").resolve(MODEL)), ModelJson.class);
        model.id = "diode_" + label;
        var rows = Files.readAllLines(ART.resolve(label + ".txt"));
        if (rows.size() != 19) throw new IllegalArgumentException(label);
        int[] yellow = palette(rows.get(0)), black = palette(rows.get(12));
        face(model, 1, "up", yellow, rows.subList(1, 10));
        face(model, 1, "south", yellow, List.of(rows.get(10)));
        face(model, 0, "south", yellow, List.of(rows.get(11)));
        face(model, 1, "east", yellow, List.of("1","1","1","1","1","1","1","1","1"));
        face(model, 0, "east", yellow, List.of("0","0","0","0","0","0","0","0","0"));
        face(model, 2, "south", WHITE, List.of("2".repeat(33), "1".repeat(33)));
        face(model, 2, "east", WHITE, java.util.Collections.nCopies(9, "01"));
        face(model, 15, "up", black, rows.subList(13, 16));
        face(model, 15, "south", black, rows.subList(16, 19));
        face(model, 16, "up", WHITE, List.of("333", "443", "332"));
        face(model, 16, "south", WHITE, List.of("322", "222", "111"));
        face(model, 16, "east", WHITE, List.of("012", "012", "011"));
        Files.writeString(ASSETS.resolve("models/parts/" + model.id + ".json"), gson.toJson(model));
    }

    // The engine stores +Y and +Z rows in reverse order relative to the drawings.
    private static void face(ModelJson model, int box, String side, int[] palette, List<String> rows) throws IOException {
        var faces = model.elements.get(box).faces;
        int w = rows.getFirst().length(), h = rows.size();
        if (!faces.get(side).endsWith("_" + w + "x" + h)) throw new IllegalArgumentException("Size of " + box + side);
        var map = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        for (int y = 0; y < h; y++) {
            String row = rows.get(y);
            if (row.length() != w || !row.matches("[0-4]+")) throw new IllegalArgumentException(row);
            for (int x = 0; x < w; x++) {
                boolean trace = box == 1 && side.equals("up") && y == 4 && x >= 6 && x <= 26;
                map.setRGB(x, side.equals("east") ? y : h-1-y, trace ? TRACE : palette[row.charAt(x)-'0']);
            }
        }
        String key = model.id + "_" + box + "_" + side;
        faces.put(side, key);
        ImageIO.write(map, "png", ASSETS.resolve("textures/parts/" + key + ".png").toFile());
    }

    @Override public void create() {
        var loader = new ModelLoader();
        var close = new BufferedImage(1600, 1200, BufferedImage.TYPE_INT_RGB);
        var checks = new BufferedImage(1280, 1260, BufferedImage.TYPE_INT_RGB);
        var g = canvas(close);
        var q = canvas(checks);
        for (int i = 0; i < LABELS.length; i++) {
            String label = LABELS[i];
            var model = loader.model(i == 0 ? "diode" : "diode_" + label);
            int x = 400 + i % 2 * 800, y = i / 2 * 400;
            place(g, Artwork.capture(model, 20, BG, 29, 104, 100), x, y+186);
            g.drawString(label, x - g.getFontMetrics().stringWidth(label)/2, y+368);
            int cy = 105 + 210*i;
            q.drawString(label, 84 - q.getFontMetrics().stringWidth(label)/2, cy+9);
            place(q, Artwork.capture(model, 20, BG, 0, 150, 0), 525, cy);
            place(q, Artwork.capture(model, 9, BG, 29, 104, 100), 1062, cy);
        }
        g.dispose();
        q.dispose();
        try {
            ImageIO.write(close, "png", ART.resolve("comparison.png").toFile());
            ImageIO.write(checks, "png", ART.resolve("top-and-scale.png").toFile());
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        Gdx.app.exit();
    }

    private static Graphics2D canvas(BufferedImage page) {
        var g = page.createGraphics();
        g.setColor(BG);
        g.fillRect(0, 0, page.getWidth(), page.getHeight());
        g.setColor(new Color(225,230,240));
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font("SansSerif", Font.BOLD, 29));
        return g;
    }

    private static void place(Graphics2D g, BufferedImage picture, int x, int y) {
        g.drawImage(picture, x - picture.getWidth()/2, y - picture.getHeight()/2, null);
    }
}
