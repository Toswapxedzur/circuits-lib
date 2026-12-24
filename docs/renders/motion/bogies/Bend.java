package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.graphics.GL20;
import com.badlogic.gdx.graphics.OrthographicCamera;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import com.minecart.display.render.engine.EngineRenderer.DynamicEntity;
import java.nio.file.*;
import java.util.*;

public final class Bend extends ApplicationAdapter {
    static final Path DIR=Bogies.SRC;
    static final int W=1360,H=880;
    final ModelLoader loader=new ModelLoader();
    EngineRenderer scene;
    DynamicEntity top,beam;
    final DynamicEntity[][] group=new DynamicEntity[3][3];
    static String encoder;

    public static void main(String[] args)throws Exception{
        encoder=args[0];
        var cfg=new Lwjgl3ApplicationConfiguration();
        cfg.setInitialVisible(false);
        cfg.disableAudio(true);
        cfg.setWindowedMode(W,H);
        cfg.setBackBufferConfig(8,8,8,8,24,0,4);
        cfg.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Bend(),cfg);
    }
    DynamicEntity add(String name){
        var obj=new DynamicEntity(loader.model(name));
        scene.addEntity(obj);
        return obj;
    }
    void setup()throws Exception{
        scene=new EngineRenderer();
        for(String line:Files.readAllLines(DIR.resolve("rail.tsv"))){
            var s=line.split("\t");
            add(s[0]).pose.idt().translate(Float.parseFloat(s[1]),0,Float.parseFloat(s[2]))
                    .rotateRad(Vector3.Y,-Float.parseFloat(s[3]));
        }
        top=add("test_deck");
        beam=add("test_spine");
        for(int i=0;i<3;i++){
            String key="test_pair"+i;
            group[i][0]=add(key);
            group[i][1]=add(key+"_far");
            group[i][2]=add(key+"_near");
        }
        scene.build();
        scene.setLightDir(-.63f,1.1f,-.38f);
    }
    byte[] renderAt(float[] f){
        top.pose.idt().translate(f[0],10,f[1]).rotateRad(Vector3.Y,-f[3]);
        beam.pose.idt().translate(f[0],10,f[1]).rotateRad(Vector3.Y,-f[2]);
        for(int i=0;i<3;i++){
            int k=4+5*i;
            int x=(i-1)*44;
            var pair=group[i][0].pose.idt().translate(f[k],10,f[k+1])
                    .rotateRad(Vector3.Y,-f[k+2]).translate(-x,0,0);
            for(int j=1;j<=2;j++)group[i][j].pose.set(pair).translate(x,20,0)
                    .rotateRad(Vector3.Z,-f[k+2+j]).translate(-x,-20,0);
        }
        var cam=new OrthographicCamera(176,176f*H/W);
        float a=f[2]-.38f;
        cam.position.set(-(float)Math.sin(a),1.12f,(float)Math.cos(a)).nor().scl(350).add(f[0],25,f[1]);
        cam.lookAt(f[0],25,f[1]);
        cam.far=700;
        cam.update();
        scene.update(0);
        Gdx.gl.glClearColor(32/255f,45/255f,64/255f,1);
        Gdx.gl.glClear(GL20.GL_COLOR_BUFFER_BIT|GL20.GL_DEPTH_BUFFER_BIT);
        scene.render(cam);
        return com.badlogic.gdx.utils.ScreenUtils.getFrameBufferPixels(0,0,W,H,true);
    }
    @Override public void create(){
        try{
            setup();
            var proc=new ProcessBuilder(encoder,"-v","error","-y","-f","rawvideo","-pix_fmt","rgba",
                "-s",W+"x"+H,"-r","24","-i","-","-an","-c:v","libx264","-crf","16",
                "-preset","veryfast","-pix_fmt","yuv420p","-movflags","+faststart",
                DIR.resolve("bend.mp4").toString()).redirectError(ProcessBuilder.Redirect.INHERIT).start();
            try(var stream=proc.getOutputStream()){
                for(String row:Files.readAllLines(DIR.resolve("bend.tsv"))){
                    String[] cols=row.split("\t");
                    float[] f=new float[cols.length];
                    for(int j=0;j<f.length;j++)f[j]=Float.parseFloat(cols[j]);
                    stream.write(renderAt(f));
                }
            }
            if(proc.waitFor()!=0)throw new IllegalStateException("Encoder failed");
        }catch(Exception ex){throw new IllegalStateException(ex);}
        finally{scene.dispose();Gdx.app.exit();}
    }
}
