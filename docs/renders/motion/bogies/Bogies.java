package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import java.awt.Color;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Bogies extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/bogies");
    final ModelLoader loader=new ModelLoader();
    public static void main(String[] args) throws Exception {
        CollectionPreview.writeSprites(SRC);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(1640,1100);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Bogies(),c);
    }
    @Override public void create(){
        try{
            for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
                var r=line.split("\t");
                int scale=Integer.parseInt(r[1]);
                var image=Artwork.capture(loader.model(r[0]),scale,new Color(0x202d40),
                    Integer.parseInt(r[2]),Integer.parseInt(r[3]),Integer.parseInt(r[4]),
                    new ComponentEntity(),true);
                ImageIO.write(image,"png",SRC.resolve(r[0]+"_"+scale+".png").toFile());
            }
        }catch(Exception ex){throw new RuntimeException(ex);}
        finally{Gdx.app.exit();}
    }
}
