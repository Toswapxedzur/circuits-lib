package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.graphics.*;
import com.badlogic.gdx.math.Vector3;
import com.minecart.display.render.engine.EngineRenderer.DynamicEntity;
import java.awt.image.*;
import java.io.*;
import java.nio.file.*;
import java.util.*;
import javax.imageio.ImageIO;

public class Loop extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/loop"), OUT=Path.of("docs/renders/motion/loop");
    static final int W=1600,H=1000;
    static final float R=(float)(672/Math.PI);
    static String encoder;
    final ModelLoader loader=new ModelLoader();
    EngineRenderer engine;
    final ArrayList<float[]> frames=new ArrayList<>();
    final ArrayList<DynamicEntity[]> vehicles=new ArrayList<>();

    public static void main(String[] args) throws Exception {
        launch(args,new Loop());
    }
    static void launch(String[] args,Loop studio) throws Exception {
        CollectionPreview.writeSprites(SRC);
        encoder=args.length==0?null:args[0];
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(W,H);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(studio,c);
    }
    DynamicEntity entity(String name){
        var e=new DynamicEntity(loader.model(name));
        engine.addEntity(e);
        return e;
    }
    void loadScene(String world,String motion) throws IOException {
        engine=new EngineRenderer();
        for(String line:Files.readAllLines(SRC.resolve(world))){
            var s=line.split("\t");
            var v=new float[6];
            for(int i=0;i<6;i++) v[i]=Float.parseFloat(s[i+1]);
            entity(s[0]).pose.idt().translate(v[0],v[1],v[2]).rotate(Vector3.Y,v[3])
                .rotate(Vector3.Z,v[4]).translate(0,-v[5],0);
        }
        for(String line:Files.readAllLines(SRC.resolve(motion))){
            var s=line.split("\t");
            var f=new float[s.length];
            for(int i=0;i<s.length;i++)f[i]=Float.parseFloat(s[i]);
            frames.add(f);
        }
    }
    void setup() throws IOException {
        loadScene("world.tsv","motion.tsv");
        for(int i=0;i<5;i++){
            vehicles.add(new DynamicEntity[]{entity("view_bogie"),entity("view_frame0"),
                entity("view_frame1"),entity("floor"),entity(i==0||i==4?"cab":"coach"),
                entity("view_roller0"),entity("view_roller1"),entity("view_roller2"),
                entity("view_roller3"),i==0?null:entity("link")});
        }
        engine.build();
        engine.setLightDir(-.63f,1.1f,-.38f);
    }
    void pose(int n){
        var f=frames.get(n);
        int k=0;
        for(int i=0;i<vehicles.size();i++){
            var a=vehicles.get(i);
            var root=a[0].pose.idt().translate(f[k++],6,f[k++]).rotateRad(Vector3.Y,-f[k++]);
            a[1].pose.set(root).translate(0,20,0);
            a[2].pose.set(root).translate(0,58,0).rotate(Vector3.Z,180);
            a[3].pose.set(root).translate(0,55,0);
            a[4].pose.set(root).rotate(Vector3.Y,i==4?180:0);
            for(int j=0;j<4;j++)a[j+5].pose.set(root).translate(j<2?-18:18,20,j%2==0?-19.5f:19.5f)
                .rotateRad(Vector3.Z,-f[k++]).translate(0,-20,0);
            if(i>0)a[9].pose.idt().translate(f[k++],6,f[k++]).rotateRad(Vector3.Y,-f[k++]);
        }
        if(k!=f.length)throw new IllegalArgumentException();
        engine.update(0);
    }
    OrthographicCamera camera(float w,float x,float y,float z,float dx,float dy,float dz){
        var c=new OrthographicCamera(w,w*H/W);
        var centre=new Vector3(x,y,z);
        c.position.set(dx,dy,dz).nor().scl(1500).add(centre);
        c.lookAt(centre);
        c.far=3000;
        c.update();
        return c;
    }
    byte[] renderFrame(int frame,OrthographicCamera camera){
        pose(frame);
        Gdx.gl.glClearColor(.188f,.235f,.31f,1);
        Gdx.gl.glClear(GL20.GL_COLOR_BUFFER_BIT|GL20.GL_DEPTH_BUFFER_BIT);
        engine.render(camera);
        return com.badlogic.gdx.utils.ScreenUtils.getFrameBufferPixels(0,0,W,H,true);
    }
    void save(String name,int frame,OrthographicCamera c)throws IOException{
        var pixels=renderFrame(frame,c);
        var image=new BufferedImage(W,H,BufferedImage.TYPE_INT_RGB);
        int[] dst=((DataBufferInt)image.getRaster().getDataBuffer()).getData();
        for(int i=0,k=0;i<dst.length;i++,k+=4)
            dst[i]=((pixels[k]&255)<<16)|((pixels[k+1]&255)<<8)|(pixels[k+2]&255);
        ImageIO.write(image,"png",OUT.resolve(name+".png").toFile());
    }
    void movie(String name,java.util.function.IntFunction<OrthographicCamera> view)throws Exception{
        var proc=new ProcessBuilder(encoder,"-v","error","-y","-f","rawvideo","-pix_fmt","rgba",
            "-s",W+"x"+H,"-r","30","-i","-","-an","-c:v","libx264","-crf","15",
            "-preset","veryfast","-pix_fmt","yuv420p","-movflags","+faststart",
            OUT.resolve(name+".mp4").toString()).redirectError(ProcessBuilder.Redirect.INHERIT).start();
        try(var stream=proc.getOutputStream()){
            for(int i=0;i<frames.size()-1;i++)stream.write(renderFrame(i,view.apply(i)));
        }
        if(proc.waitFor()!=0)throw new IOException("Encoder failed");
    }
    @Override public void create(){
        try{
            setup();
            var wide=camera(966,0,35,-16,.10f,1.27f,1);
            save("oval",239,wide);
            save("passage",56,camera(474,0,54,-R,.55f,.50f,1));
            save("tower",255,camera(453,0,55,-R,1,.48f,.55f));
            save("turn",122,camera(485,298,40,-108,1,.93f,-.13f));
            save("clearance",40,camera(410,0,61,-R,1,.18f,.25f));
            if(encoder!=null)movie("lap",i->wide);
        }catch(Exception ex){throw new RuntimeException(ex);}
        finally{engine.dispose();Gdx.app.exit();}
    }
}
