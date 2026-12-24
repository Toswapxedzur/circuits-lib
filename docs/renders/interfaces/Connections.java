package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Isolated studio for the painted models. No changes to the runtime atlas. */
public final class Connections extends ApplicationAdapter {
    static final Path DIR=Path.of("display/build/interfaces");
    final PartsStudy studio=new PartsStudy();
    static boolean clear;

    public static void main(String[] args) throws IOException {
        clear=args.length>0;
        if(!clear) CollectionPreview.writeSprites(DIR);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Connections(),c);
    }
    void draw(String[] row) throws IOException {
        String key=row[0],name="view_"+key;
        if(clear!=(key.startsWith("fit_")||key.startsWith("fibre")||key.startsWith("free")))return;
        int scale=Integer.parseInt(row[1]),x=Integer.parseInt(row[2]),
            y=Integer.parseInt(row[3]),z=Integer.parseInt(row[4]);
        var model=studio.loader.model(name);
        if(model.connectors.size()!=Integer.parseInt(row[5]))throw new IllegalStateException(key);
        if(row[6].equals("check"))return;
        var b=model.visual;
        var dst=DIR.resolve(key+".png").toFile();
        if(row.length==7){
            var state=new ComponentEntity();
            if(key.equals("s17"))state.emit(new com.badlogic.gdx.graphics.Color(.96f,.69f,.19f,1f),13f);
            if(key.equals("s19"))state.emit(new com.badlogic.gdx.graphics.Color(.95f,.105f,.06f,1f),13f);
            ImageIO.write(Artwork.capture(model,scale,Sensors.BG,x,y,z,state,true),"png",dst);
        }else try(var stage=studio.new Stage(name,scale,x,y,z,clear?
                new Vector3(0,key.startsWith("fit_")?16:12,0):new Vector3(b.cx(),b.cy(),b.cz()))){
            for(int i=7;i<row.length;i+=6){
                float[] p=new float[6];
                for(int j=0;j<6;j++)p[j]=Float.parseFloat(row[i+j]);
                stage.instance.movables.get((i-7)/6).local.idt().translate(p[0],p[1],p[2])
                    .rotate(Vector3.Y,p[3]).rotate(Vector3.X,p[4]).translate(0,-p[5],0);
            }
            ImageIO.write(PartsStudy.trim(stage.frame(0)),"png",dst);
        }
    }
    @Override public void create(){
        try{
            for(String line:Files.readAllLines(DIR.resolve("views.tsv"))){
                try{draw(line.split("\\t"));}
                catch(Exception e){throw new IllegalStateException(line,e);}
            }
        }catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
