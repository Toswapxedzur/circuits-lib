package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.math.Matrix4;
import java.awt.Color;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Platform extends ApplicationAdapter {
    static final Path WORK=Path.of("display/build/platform"), OUT=Path.of("docs/renders/motion/platform");
    static final Color FG=Sensors.INK, ORANGE=new Color(0xffb35c), BLUE=new Color(0x83d6ff), DIM=new Color(0xcad8ea);
    final ModelLoader loader=new ModelLoader();
    static boolean animate;

    public static void main(String[] args)throws IOException{
        CollectionPreview.writeSprites(WORK);
        animate=args.length==0;
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Platform(),config);
    }

    static void save(Sensors.Sheet p,String name)throws IOException{
        p.g.dispose();
        ImageIO.write(p.page,"png",OUT.resolve(name+".png").toFile());
    }
    static void center(Sensors.Sheet p,String t,int x,int y,int size,Color color){
        Transmission.center(p,t,x,y,size,color);
    }
    BufferedImage pic(String key,int scale,int x,int y,int z){
        return Artwork.capture(loader.model(key),scale,Sensors.BG,x,y,z,new ComponentEntity(),true);
    }
    void sheet()throws IOException{
        var p=new Sensors.Sheet(2048,1328);
        var names=Files.readAllLines(WORK.resolve("index.tsv"));
        p.label("Rotating platform",42,68,50,FG);
        p.label("3 × 3 grid    /    Four 6 × 6 posts    /    4 × 4 square drive",44,119,31,DIM);
        center(p,"Fixed frame",1485,88,34,BLUE);
        center(p,"Rotating deck",1835,88,34,ORANGE);
        for(int v=0;v<8;v++){
            int x=268+504*(v%4),top=150+v/4*580;
            if(v%4==0)p.rule(top);
            var img=pic("option_"+v,9,39,74,100);
            p.place(img,x,top+257,486,510);
            center(p,(char)(65+v)+"     "+names.get(v),x,top+550,36,FG);
        }
        save(p,"options");
    }
    void fit()throws IOException{
        var p=new Sensors.Sheet(1812,960);
        p.label("Square shaft connection",42,67,48,FG);
        p.label("E     /     Compact",1452,67,33,ORANGE);
        p.rule(101);
        String[] captions={"Underside","Exploded view","Seated shaft  ·  Cutaway"};
        String[] notes={"Posts removed  ·  4 × 4 opening","Insert from below","8 px inside the socket"};
        for(int i=0;i<3;i++){
            int x=302+604*i;
            center(p,captions[i],x,163,37,FG);
            var art=switch(i){
                case 0->pic("bottom",14,22,-234,75);
                case 1->pic("stack",6,15,25,100);
                default->pic("cut",10,12,22,100);
            };
            p.place(art,x,532,586,716);
            if(i==1){
                // Show the axis between the shaft end and the empty bearing.
                p.g.setColor(ORANGE);
                p.g.fillRect(x-3,467,6,38);
                p.g.fillPolygon(new int[]{x-12,x,x+12},new int[]{473,455,473},3);
            }
            center(p,notes[i],x,919,32,DIM);
        }
        save(p,"connection");
    }
    static double ease(double t){
        return .5-.5*Math.cos(Math.PI*Math.max(0,Math.min(1,t)));
    }
    EngineRenderer.DynamicEntity add(Transmission.Stage s,String key){
        var object=new EngineRenderer.DynamicEntity(loader.model(key));
        s.engine.addEntity(object);
        return object;
    }
    void loop()throws IOException{
        var rig=new Transmission();
        var frames=new BufferedImage[104];
        try(var outside=rig.new Stage();var inside=rig.new Stage()){
            outside.engine.add(new ComponentInstance(loader.model("frame"),new Matrix4()));
            var top=add(outside,"top_4");
            var board=add(outside,"load");
            var drive=add(outside,"drive");
            outside.setup(7,new Vector3(0,2,0),24,46,100);
            inside.engine.add(new ComponentInstance(loader.model("section"),new Matrix4()));
            var input=add(inside,"drive");
            inside.setup(15,new Vector3(0,16,0),0,0,100);
            for(int i=0;i<frames.length;i++){
                var p=new Sensors.Sheet(1080,716);
                double seated=ease((i-4)/18.)-ease((i-80)/18.);
                float depth=(float)(16*(seated-1));
                float angle=(float)(90*(ease((i-26)/23.)-ease((i-52)/23.)));
                if(angle!=0 && depth!=0)throw new IllegalStateException("Unseated");
                drive.pose.idt().translate(0,depth,0).rotate(Vector3.Y,angle);
                top.pose.idt().rotate(Vector3.Y,angle);
                board.pose.set(top.pose);
                input.pose.idt().translate(0,depth,0);
                var scene=outside.capture().getSubimage(220,36,520,648);
                PartsStudy.trim(scene);
                var section=inside.capture().getSubimage(210,93,540,534);
                p.g.drawImage(section,0,110,null);
                p.g.drawImage(scene,550,61,null);
                center(p,"Socket section",270,48,33,ORANGE);
                center(p,"Upper board",810,48,33,FG);
                p.g.setColor(ORANGE);
                p.g.fillRect(340,257,3,121);
                p.g.fillRect(334,257,15,3);
                p.g.fillRect(334,375,15,3);
                center(p,"8 px",368,361,21,ORANGE);
                center(p,seated==1?"Seated":i<80?"Insert from below":"Withdraw",270,688,28,DIM);
                p.g.setColor(Sensors.RULE);p.g.drawLine(540,24,540,692);
                p.g.dispose();
                if(i==0||i==22||i==39||i==51)
                    ImageIO.write(p.page,"png",WORK.resolve("step"+i+".png").toFile());
                frames[i]=p.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("drive.gif").toAbsolutePath().toString(),5);
    }
    @Override public void create(){
        try{sheet();fit();if(animate)loop();}
        catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
