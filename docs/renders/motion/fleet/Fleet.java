package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Fleet extends ApplicationAdapter {
    static final Path SRC=Path.of(System.getProperty("circuitslib.preview", "display/build/fleet"));
    final ModelLoader loader=new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Fleet(),c);
    }


    void render(String[] row) throws IOException {
        String key=row[1];
        int x=Integer.parseInt(row[3]),y=Integer.parseInt(row[4]),z=Integer.parseInt(row[5]);
        int scale=Integer.parseInt(row[6]);
        boolean assembly=row[0].equals("fit");
        for(int i=0;i<(assembly?1:8);i++){
            var name=key+"_"+i;
            var img=Artwork.capture(loader.model(name),scale,Sensors.BG,x,y,z,new ComponentEntity(),true);
            if(!assembly && (img.getWidth()>480 || img.getHeight()>384))
                throw new IllegalStateException("Projection mismatch for "+name);
            ImageIO.write(img,"png",SRC.resolve(name+".png").toFile());
        }
        System.out.println(key+" at "+scale+"x");
    }

    @Override public void create(){
        try {
            for(String line:Files.readAllLines(SRC.resolve("index.tsv")))render(line.split("\\t"));
        } catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
