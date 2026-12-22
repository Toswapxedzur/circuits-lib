package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Railway extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/railway"), OUT=Path.of("docs/renders/motion/railway");
    static final Color LIGHT=new Color(0xF2F6FF), MUTED=new Color(0xC3D2E4), CLASS=new Color(0x7ACDFF);
    final ModelLoader loader=new ModelLoader();

    static boolean animate;

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        animate=args.length==0;
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Railway(),c);
    }

    static void save(Sensors.Sheet s,String id) throws IOException {
        s.g.dispose();
        ImageIO.write(s.page,"png",OUT.resolve(id+".png").toFile());
    }

    static void center(Sensors.Sheet s,String value,int x,int y,int size,Color ink) {
        s.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,size));
        s.label(value,x-s.g.getFontMetrics().stringWidth(value)/2,y,size,ink);
    }

    BufferedImage pic(String id,int scale,int x,int y,int z) {
        return Artwork.capture(loader.model(id),scale,Sensors.BG,x,y,z,new ComponentEntity(),true);
    }


    void compare(boolean track) throws IOException {
        String[] names=Files.readAllLines(SRC.resolve("index.tsv")).get(track?0:1).split("\t");
        int row=track?588:626;
        var s=new Sensors.Sheet(1650,114+row*4);
        s.label(track?"Train tracks":"Track stands",42,70,47,LIGHT);
        String note=track?"36 px gauge    /    72 px section":"A–G elevated    /    H low";
        center(s,note,1305,66,27,MUTED);
        for(int i=0;i<8;i++){
            int x=420+810*(i%2),y=101+row*(i/2);
            if(i%2==0)s.rule(y);
            BufferedImage art=track?pic("track_"+i,8,54,104,100):pic("stand_"+i,9,100,41,53);
            if(art.getWidth()>782||art.getHeight()>row-70)
                throw new IllegalStateException(names[i]+" "+art.getWidth()+" x "+art.getHeight());
            s.place(art,x,y+row/2-25,782,row-70);
            s.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,35));
            int start=x-(s.g.getFontMetrics().stringWidth(names[i])+50)/2;
            s.label(""+(char)('A'+i),start,y+row-26,36,CLASS);
            s.label(names[i],start+50,y+row-26,35,LIGHT);
        }
        save(s,track?"tracks":"stands");
    }

    // A whole DynamicEntity carries both the angled panels and axis-aligned boxes.
    final class Stage implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final EngineRenderer.DynamicEntity rotor;
        final com.badlogic.gdx.graphics.OrthographicCamera camera;
        Stage(String id,int scale,int x,int y,int z,Vector3 centre) {
            var base=new ComponentInstance(loader.model(id),new com.badlogic.gdx.math.Matrix4());
            rotor=new EngineRenderer.DynamicEntity(loader.model("wheelset"));
            engine.add(base);
            engine.addEntity(rotor);
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            camera=new com.badlogic.gdx.graphics.OrthographicCamera(960f/scale,720f/scale);
            camera.position.set(x,y,z).add(centre);
            camera.lookAt(centre);
            camera.far=300;
            camera.update();
        }

        BufferedImage frame(float displacement){
            // Constant-height track constraint. Each wheel and hub is rigid on the shaft.
            float roll=(float)Math.toDegrees(-displacement/12.0);
            rotor.pose.idt().translate(displacement,73,0).rotate(Vector3.Z,roll).translate(0,-20,0);
            engine.update(0);
            var bg=Sensors.BG;
            Gdx.gl.glClearColor(bg.getRed()/255f,bg.getGreen()/255f,bg.getBlue()/255f,1);
            Gdx.gl.glClear(com.badlogic.gdx.graphics.GL20.GL_COLOR_BUFFER_BIT |
                           com.badlogic.gdx.graphics.GL20.GL_DEPTH_BUFFER_BIT);
            engine.render(camera);
            var bytes=com.badlogic.gdx.utils.ScreenUtils.getFrameBufferPixels(0,0,960,720,true);
            var image=new BufferedImage(960,720,BufferedImage.TYPE_INT_RGB);
            int[] pixels=((java.awt.image.DataBufferInt)image.getRaster().getDataBuffer()).getData();
            for(int i=0,k=0;i<pixels.length;i++,k+=4)
                pixels[i]=((bytes[k]&255)<<16)|((bytes[k+1]&255)<<8)|(bytes[k+2]&255);
            return image;
        }
        public void close(){engine.dispose();}
    }


    void pairs() throws IOException {
        var index=Files.readAllLines(SRC.resolve("index.tsv"));
        var track=index.get(0).split("\t");
        var stand=index.get(1).split("\t");
        var s=new Sensors.Sheet(4140,3670);
        s.label("Tracks and stands",50,86,56,LIGHT);
        s.label("Track columns    /    Stand rows",671,85,35,MUTED);
        for(int i=0;i<8;i++){
            int x=529+i*476;
            center(s,"Track "+(char)('A'+i),x,171,33,CLASS);
            center(s,track[i],x,216,32,LIGHT);
        }
        for(int j=0;j<8;j++){
            int y=252+j*424;
            s.rule(y);
            s.label("Stand "+(char)('A'+j),44,y+200,32,CLASS);
            s.label(stand[j],44,y+244,31,LIGHT);
            for(int i=0;i<8;i++){
                var art=pic("pair_"+i+"_"+j,5,100,57,76);
                s.place(art,529+i*476,y+208,470,408);
            }
        }
        save(s,"pairs");
    }

    void selected() throws IOException {
        var s=new Sensors.Sheet(1780,890);
        s.label("Rectangular concrete ties",46,70,45,LIGHT);
        center(s,"Track A shape    /    B material    /    Stand A",1330,66,29,MUTED);
        s.rule(105);
        s.place(pic("selected_track",9,54,104,100),454,486,876,714);
        s.place(pic("detail",8,78,67,100),1330,486,863,720);
        save(s,"selected");
    }

    void fit() throws IOException {
        var s=new Sensors.Sheet(1840,886);
        s.label("Wheelset and track",46,72,47,LIGHT);
        center(s,"Concrete ties    /    Stand A",1520,66,30,MUTED);
        s.rule(106);
        try(var along=new Stage("detail",8,100,0,0,new Vector3(0,46,0));
            var side=new Stage("detail",8,69,42,100,new Vector3(0,46,0))) {
            s.place(PartsStudy.trim(along.frame(0)),428,476,813,707);
            s.place(PartsStudy.trim(side.frame(0)),1310,476,899,707);
        }
        save(s,"fit");
    }

    void motion() throws IOException {
        var frames=new BufferedImage[72];
        try(var deck=new Stage("line",5,42,38,100,new Vector3(0,42,0))) {
            for(int i=0;i<frames.length;i++) {
                var s=new Sensors.Sheet(960,778);
                center(s,"Concrete ties   /   Single posts",480,50,28,LIGHT);
                float x=(float)(52*Math.sin(i*Math.PI*2/frames.length));
                var art=deck.frame(x).getSubimage(0,10,960,700);
                PartsStudy.trim(art);
                s.g.drawImage(art,0,65,null);
                if(i==0)ImageIO.write(s.page,"png",OUT.resolve("crossing.png").toFile());
                s.g.dispose();
                frames[i]=s.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("crossing.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {selected(); compare(true); compare(false); fit(); pairs(); if(animate)motion();}
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
