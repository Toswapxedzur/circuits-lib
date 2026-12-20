package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Arrays;
import javax.imageio.ImageIO;

public class Selected extends ApplicationAdapter {
    static final Path DIR = Path.of("docs/renders/selection");
    static final Color BG = new Color(0x364357), INK = new Color(0xF3F6FF), SOFT = new Color(0xAFD6E9);
    static final Color RULE = new Color(0x526178);
    static final String[] LIGHTS = {"A_led","A_lamp","B_lamp","C_lamp","D_lamp"};
    static final String[] LABELS = {"LED   A","Lamp   A","Lamp   B","Lamp   C","Lamp   D"};
    static final String[][] ROWS = {
        {"C_solar_panel","D_speaker","B_battery","B_battery_cell"},
        {"B_motor","D_fan","B_ic","B_base_yellow"},
        {"C_resistor","A_diode","B_transistor_npn","B_transistor_pnp"},
        {"A_switch","A_press","A_varres_bar","D_varres_clock"},
        {"A_varres_tee","D_capacitor_big","B_capacitor_medium","A_capacitor_small"}
    };
    static final String[][] TAGS = {
        {"Solar panel   C","Speaker   D","Battery holder   B","Loose cell   B"},
        {"Motor   B   +   rotor   D","Rotor   D","IC   B","Studs   B   /   sockets   A"},
        {"Resistor   C","Diode   A","NPN   B","PNP   B"},
        {"Slide switch   A","Push button   A","Slide resistor   A","Rotary resistor   D"},
        {"Tee   B base   +   A slider","Large capacitor   D","Medium capacitor   B","Small capacitor   A"}
    };
    final ModelLoader loader = new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(Path.of("display/build/selection"));
        var config = new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Selected(),config);
    }

    static class Plate {
        final BufferedImage page;
        final Graphics2D g;
        Plate(int width,int height) {
            page = new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB);
            g=page.createGraphics();
            g.setColor(BG);
            g.fillRect(0,0,width,height);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        }
        void label(String text, int x, int y, int size, Color colour) {
            g.setFont(new Font("SansSerif",Font.BOLD,size));
            g.setColor(colour);
            g.drawString(text,x-g.getFontMetrics().stringWidth(text)/2,y);
        }
        void line(int y) {
            g.setColor(RULE);
            g.drawLine(32,y,page.getWidth()-32,y);
        }
        void place(BufferedImage picture,int cx,int cy,int w,int h) {
            if (picture.getWidth()>w || picture.getHeight()>h)
                throw new IllegalStateException("Overflow "+picture.getWidth()+"x"+picture.getHeight()+" in "+w+"x"+h);
            g.drawImage(picture,cx-picture.getWidth()/2,cy-picture.getHeight()/2,null);
        }
        // Small lens bloom, centred on the visible emitting surface. Keep the texel edges intact.
        void light(BufferedImage picture,int x,int y,int px,boolean led,boolean on) {
            place(picture,x,y,px*38,px*19);
            if (!on) return;
            double center = y-picture.getHeight()/2.0 + px*(led ? 4.8 : 3.55);
            int radius=px*7;
            for(int j=(int)center-radius;j<=center+radius;j++) {
                if(j<0 || j>=page.getHeight()) continue;
                for(int i=x-radius;i<=x+radius;i++) {
                    double d = (Math.pow(i-x,2)+Math.pow(j-center,2))/(px*px);
                    if (d>=32) continue;
                    double fade = Math.min(1.0, (32-d)/22.0);
                    double k = (Math.exp(-d/11.5)*0.42 + Math.exp(-d/23)*0.19)*fade*fade*(3-2*fade);
                    int col=page.getRGB(i,j);
                    int r=(col>>16)&255, g=(col>>8)&255, b=col&255;
                    r+=(255-r)*k;
                    g+=(255-g)*k*(led ? 0.20 : 0.72);
                    b+=(255-b)*k*(led ? 0.08 : 0.28);
                    page.setRGB(i,j,(r<<16)|(g<<8)|b);
                }
            }
        }
        void write(String name) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(name+".png").toFile());
        }
    }

    BufferedImage capture(String id, int px, int y, boolean on) {
        var state = new ComponentEntity();
        if (on) {
            boolean led = id.endsWith("led");
            state.emit(led ? new com.badlogic.gdx.graphics.Color(.95f,.105f,.06f,1f)
                           : new com.badlogic.gdx.graphics.Color(.96f,.69f,.19f,1f), 13f);
            id="lit_"+id;
        }
        return Artwork.capture(loader.model(id),px,BG,23,y,100,state,true);
    }

    void lineup() throws IOException {
        int width=1880, cell=width/4, y=0;
        int[] heights={486,356,320,270,320};
        int lightsY=Arrays.stream(heights).sum();
        var sheet = new Plate(width,lightsY+504);
        for(int r=0;r<ROWS.length;r++) {
            int h=heights[r];
            for(int c=0;c<4;c++) {
                String id=ROWS[r][c];
                int x=cell*c+cell/2;
                if (id.endsWith("base_yellow")) {
                    sheet.place(capture(id,10,85,false),x,y+83,cell-22,158);
                    sheet.place(capture(id,10,-105,false),x,y+238,cell-22,158);
                } else {
                    int tilt=id.endsWith("speaker") ? 52 : id.endsWith("solar_panel") ? 138 : 106;
                    int px=id.endsWith("solar_panel") ? 9 : 11;
                    var part=capture(id,px,tilt,false);
                    sheet.place(part,x,y+(h-42)/2,cell-22,h-55);
                }
                sheet.label(TAGS[r][c],x,y+h-22,22,INK);
            }
            y+=h;
            sheet.line(y);
        }
        for (int j=0;j<5;j++) {
            int x=100+j*352+176;
            sheet.label(LABELS[j],x,y+54,24,INK);
            for (int k=0;k<2;k++) {
                int cy=y+173+k*211;
                if(j==0) sheet.label(k==0?"OFF":"ON",62,cy+7,21,k==0?SOFT:new Color(0xFFDC97));
                sheet.light(capture(LIGHTS[j],9,120,k==1),x,cy,9,j==0,k==1);
            }
        }
        sheet.write("lineup");
    }

    void lights() throws IOException {
        var sheet = new Plate(1740,2190);
        sheet.label("UNLIT",555,60,29,SOFT);
        sheet.label("LIT",1335,60,29,new Color(0xFFDC97));
        for (int r=0;r<5;r++) {
            int cy=300+420*r;
            sheet.line(cy-210);
            sheet.label(LABELS[r],98,cy+9,28,INK);
            for(int c=0;c<2;c++)
                sheet.light(capture(LIGHTS[r],20,120,c==1),555+c*780,cy,20,r==0,c==1);
        }
        sheet.write("lights");
    }

    @Override public void create() {
        try {
            lights();
            lineup();
        } catch(IOException e) {
            throw new IllegalStateException(e);
        }
        Gdx.app.exit();
    }
}
