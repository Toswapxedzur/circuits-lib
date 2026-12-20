package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import com.badlogic.gdx.graphics.GL20;
import com.badlogic.gdx.graphics.OrthographicCamera;
import com.badlogic.gdx.math.Matrix4;
import com.badlogic.gdx.utils.ScreenUtils;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import java.util.HashSet;
import java.util.Set;
import javax.imageio.ImageIO;

/** Contact sheets of the shipped art. Run from the checkout root as described in README.md. */
public final class Artwork extends ApplicationAdapter {
    private static final Path RES = Path.of("display/src/main/resources");
    private static final Color BACK = new Color(29, 32, 39);
    private static final Color SLATE = new Color(71, 81, 98);
    private final ModelLoader models = new ModelLoader();
    private final Set<String> seen = new HashSet<>();

    public static void main(String[] args) {
        var config = new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960, 720);
        config.setBackBufferConfig(8, 8, 8, 8, 24, 0, 4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30, 3, 2);
        new Lwjgl3Application(new Artwork(), config);
    }

    @Override public void create() {
        try {
            sheet("components", 4, 440, 255, 9,
                "speaker:Speaker", "solar_panel:Solar panel", "motor:Motor", "battery:Battery holder",
                "switch:Slide switch", "press:Push button", "lamp:Lamp", "led:LED",
                "resistor:Resistor", "diode:Diode", "transistor_npn:NPN transistor", "transistor_pnp:PNP transistor",
                "varres_bar:Slide resistor", "varres_tee:Tee resistor", "varres_clock:Rotary resistor", "ic:Integrated circuit",
                "capacitor_big:Large capacitor", "capacitor_medium:Medium capacitor", "capacitor_small:Small capacitor",
                "battery_cell:Battery cell");
            sheet("wires", 2, 880, 228, 9, "wire_2:2 snaps", "wire_3:3 snaps", "wire_4:4 snaps",
                "wire_5:5 snaps", "wire_6:6 snaps", "wire_7:7 snaps");
            String[] colors = {"red", "orange", "yellow", "lime", "green", "teal", "cyan", "azure", "blue",
                "violet", "purple", "pink", "white", "lgray", "dgray"};
            String[] boards = new String[30];
            for (int i = 0; i < colors.length; i++) {
                String c = colors[i];
                String label = switch (c) {
                    case "lgray" -> "Light grey";
                    case "dgray" -> "Dark grey";
                    default -> Character.toUpperCase(c.charAt(0)) + c.substring(1);
                };
                boards[i] = "base_" + c + ":" + label;
                boards[i+15] = "tee_" + c + ":" + label;
            }
            sheet("boards", 5, 352, 200, 8, boards);
            sheet("details", 4, 440, 253, 15, "cap_body_0:Large can", "cap_body_1:Medium can",
                "cap_body_2:Small can", "fan:Fan", "slider:Slider knob", "button:Button",
                "pointer:Pointer", "slab:Unit slab");
            try (var files = Files.newDirectoryStream(RES.resolve("models/parts"), "*.json")) {
                for (Path p : files)
                    if (!seen.contains(p.getFileName().toString())) throw new IOException("Missing " + p);
            }
            sheet("symbols", 4, 440, 340, 0, "battery:Battery", "capacitor:Capacitor", "resistor:Resistor",
                "diode:Diode", "bj_transistor:Bipolar transistor", "junction:Junction", "wire:Wire");
            System.out.println("Rendered " + seen.size() + " models.");
        } catch (IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }

    private void sheet(String name, int cols, int width, int height, int scale, String... entries) throws IOException {
        Color backdrop = name.equals("components") || name.equals("details") ? SLATE : BACK;
        int[] rows = new int[Math.ceilDiv(entries.length, cols)];
        var pictures = new BufferedImage[entries.length];
        for (int i = 0; i < entries.length; i++) {
            String id = entries[i].split(":")[0];
            pictures[i] = scale == 0 ? ImageIO.read(RES.resolve("texture/" + id + ".png").toFile()) : capture(id, scale, backdrop);
            int required = scale == 0 ? 0 : pictures[i].getHeight() + 106;
            rows[i / cols] = Math.max(rows[i / cols], Math.max(height, required));
        }
        int total = java.util.Arrays.stream(rows).sum();
        var page = new BufferedImage(cols * width, total, BufferedImage.TYPE_INT_RGB);
        var g = page.createGraphics();
        g.setColor(backdrop);
        g.fillRect(0, 0, page.getWidth(), page.getHeight());
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font("SansSerif", Font.BOLD, 23));
        g.setColor(new Color(230, 235, 243));
        for (int i = 0; i < entries.length; i++) {
            String label = entries[i].split(":")[1];
            var art = pictures[i];
            int rowHeight = rows[i / cols];
            int w = scale == 0 ? 252 : art.getWidth(), h = scale == 0 ? 252 : art.getHeight();
            if (w > width - 16 || h > rowHeight - 55) throw new IOException(entries[i] + " oversized " + w + "x" + h);
            int x = i % cols * width + width / 2, y = java.util.Arrays.stream(rows, 0, i / cols).sum();
            g.drawImage(art, x - w / 2, y + (rowHeight - 44 - h) / 2, w, h, null);
            g.drawString(label, x - g.getFontMetrics().stringWidth(label) / 2, y + rowHeight - 29);
        }
        g.dispose();
        ImageIO.write(page, "png", Path.of("docs/renders/" + name + ".png").toFile());
    }

    private BufferedImage capture(String id, int scale, Color backdrop) {
        if (!seen.add(id + ".json")) throw new IllegalStateException("Duplicate " + id);
        return capture(models.model(id), scale, backdrop, 29, id.equals("speaker") ? 51 : 104, 100);
    }

    static BufferedImage capture(ComponentModel model, int scale, Color backdrop, int xEye, int yEye, int zEye) {
        return capture(model,scale,backdrop,xEye,yEye,zEye,new ComponentEntity(),false);
    }

    static BufferedImage capture(ComponentModel model, int scale, Color backdrop, int xEye, int yEye, int zEye,
                                 ComponentEntity state, boolean upperLeft) {
        var engine = new EngineRenderer();
        int w = Gdx.graphics.getBackBufferWidth(), h = Gdx.graphics.getBackBufferHeight();
        try {
            engine.add(new ComponentInstance(model, new Matrix4(),state));
            engine.build();
            // Keep the hand-drawn atlas and aim only the cast shadow pass.
            if (upperLeft) engine.setLightDir(-0.63f, 1.1f, -0.38f);
            var cam = new OrthographicCamera((float) w / scale, (float) h / scale);
            var bounds = model.visual;
            if (xEye == 0 && zEye == 0) cam.up.set(0, 0, -1);
            cam.position.set(xEye, yEye, zEye).add(bounds.cx(), bounds.cy(), bounds.cz());
            cam.lookAt(bounds.cx(), bounds.cy(), bounds.cz());
            cam.far = 300;
            cam.update();
            Gdx.gl.glClearColor(backdrop.getRed()/255f, backdrop.getGreen()/255f, backdrop.getBlue()/255f, 1);
            Gdx.gl.glClear(GL20.GL_COLOR_BUFFER_BIT | GL20.GL_DEPTH_BUFFER_BIT);
            engine.render(cam);
            byte[] pixels = ScreenUtils.getFrameBufferPixels(0, 0, w, h, true);
            var image = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
            int left = w, top = h, right = -1, bottom = -1;
            for (int y = 0, k = 0; y < h; y++) for (int x = 0; x < w; x++, k += 4) {
                int rgb = (pixels[k]&255)<<16 | (pixels[k+1]&255)<<8 | (pixels[k+2]&255);
                image.setRGB(x, y, rgb);
                if (rgb != (backdrop.getRGB() & 0xffffff)) {
                    left = Math.min(left, x); right = Math.max(right, x);
                    top = Math.min(top, y); bottom = Math.max(bottom, y);
                }
            }
            if (right < left || left == 0 || top == 0 || right == w-1 || bottom == h-1)
                throw new IllegalStateException("Empty or clipped render of " + model.id);
            return image.getSubimage(left, top, right-left+1, bottom-top+1);
        } finally {
            engine.dispose();
        }
    }
}
