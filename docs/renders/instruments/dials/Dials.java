package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Same field of view, physical scale and indicated position on both instruments of each pair. */
public final class Dials extends ApplicationAdapter {
    static final Path DIR=Path.of("docs/renders/instruments/dials"), WORK=Path.of("display/build/dials");
    static final Color INK=Sensors.INK, GOLD=new Color(0xFFD46B);
    static final Color[] TINT={new Color(0xFFACA1),new Color(0x91CAFF)};
    final ModelLoader loader=new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Dials(),c);
    }

    static final class Sheet extends Sensors.Sheet {
        Sheet(int w,int h) {super(w,h);}
        @Override void write(String id) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(id+".png").toFile());
        }
    }

    void drawSheets() throws IOException {
        var names=Files.readAllLines(WORK.resolve("labels.txt"));
        int step=362;
        var pairs=new Sheet(1550,110+8*step);
        var top=new Sheet(1490,90+8*273);
        for(var s:new Sheet[]{pairs,top}) {
            s.label(s==pairs?"Meters":"Plan view",46,62,36,INK);
            s.label("VOLTMETER",500,61,24,TINT[0]);
            s.label("AMMETER",s==pairs?1135:1110,61,24,TINT[1]);
        }
        for(int i=0;i<8;i++) {
            int y=88+i*step, ty=86+i*273;
            char letter=(char)('A'+i);
            pairs.rule(y);
            pairs.label(""+letter,45,y+step/2-6,35,GOLD);
            pairs.label(names.get(i),45,y+step/2+34,26,INK);
            top.rule(ty);
            top.label(""+letter,45,ty+130,34,GOLD);
            top.label(names.get(i),45,ty+168,26,INK);
            for(int j=0;j<2;j++) {
                var model=loader.model("dial"+letter+"_"+"VA".charAt(j));
                var art=Artwork.capture(model,16,Sensors.BG,19,168,100,new ComponentEntity(),true);
                pairs.place(art,580+j*629,y+step/2,610,step-12);
                var plan=Artwork.capture(model,14,Sensors.BG,0,120,0,new ComponentEntity(),true);
                top.place(plan,580+j*590,ty+133,560,255);
            }
        }
        pairs.write("pairs");
        top.write("top");
    }

    @Override public void create() {
        try { drawSheets(); }
        catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
