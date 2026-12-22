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

public final class Octagon extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/octagon"), OUT=Path.of("docs/renders/motion/octagon");
    static final Color LIGHT=new Color(0xF2F6FF), MUTED=new Color(0xC3D2E4), CLASS=new Color(0xFFAC59);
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
        new Lwjgl3Application(new Octagon(),c);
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

    void compare() throws IOException {
        var rows=Files.readAllLines(SRC.resolve("index.tsv"));
        int[] steps={452,486,392,454,398};
        int[][] view={{12,39,24,100},{12,39,24,100},{10,127,54,-105},{11,46,44,100},{21,50,37,100}};
        String[] measures={"24 px across flats","24 px tread   /   28 px flange","48 px long   /   4 × 4 section","6 × 6 opening","6 × 6 seat   /   4 × 4 bore"};
        for(int i=0;i<rows.size();i++){
            var r=rows.get(i).split("\t");
            var s=new Sensors.Sheet(1840,105+2*steps[i]);
            s.label((i+1)+"    "+r[1],44,67,43,LIGHT);
            center(s,measures[i],1543,65,29,MUTED);
            int[] v=view[i];
            for(int j=0;j<8;j++){
                int top=97+(j/4)*steps[i];
                if(j%4==0)s.rule(top);
                String id=r[0]+"_"+j;
                var art=pic(id,v[0],v[1],v[2],v[3]);
                int x=(j%4)*451+244;
                if(i==2){
                    s.place(art,x,top+114,450,203);
                    s.place(pic(id,11,0,0,-100),x,top+263,144,132);
                } else {
                    s.place(art,x,top+steps[i]/2-25,449,steps[i]-68);
                }
                String text=r[j+2];
                s.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,31));
                int left=x-(s.g.getFontMetrics().stringWidth(text)+45)/2;
                s.label(""+(char)('A'+j),left,top+steps[i]-30,33,CLASS);
                s.label(text,left+45,top+steps[i]-30,31,LIGHT);
            }
            save(s,r[0]);
        }
    }

    void faces() throws IOException {
        var s=new Sensors.Sheet(1680,1856);
        for(int i=0;i<2;i++){
            int y=i*920;
            if(i==1)s.rule(y);
            s.label(i==0?"Road wheels":"Train wheels",44,y+61,39,LIGHT);
            for(int j=0;j<8;j++){
                var art=pic((i==0?"road_":"rail_")+j,11,0,0,100);
                int x=225+(j%4)*410, top=y+410*(j/4);
                s.place(art,x,top+265,352,352);
                center(s,""+(char)('A'+j),x,top+472,34,CLASS);
            }
        }
        save(s,"faces");
    }

    // A whole DynamicEntity carries both the angled panels and axis-aligned boxes.
    final class Stage implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final EngineRenderer.DynamicEntity rotor;
        final com.badlogic.gdx.graphics.OrthographicCamera camera;
        Stage(String id,int scale,int x,int y,int z,Vector3 centre) {
            var base=new ComponentInstance(loader.model(id),new com.badlogic.gdx.math.Matrix4());
            rotor=new EngineRenderer.DynamicEntity(loader.model(id.replace("_fit","_rotor")));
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

        BufferedImage frame(float angle){
            rotor.pose.idt().translate(0,20,0).rotate(Vector3.Z,angle).translate(0,-20,0);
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

    void assemblies() throws IOException {
        var s=new Sensors.Sheet(1860,1130);
        s.label("How the parts fit",46,71,46,LIGHT);
        s.label("Wheel   /   Shaft   /   Bearing   /   Hub",1200,68,30,MUTED);
        center(s,"Separated",518,141,31,CLASS);
        center(s,"Assembled",1440,141,31,CLASS);
        for(int i=0;i<2;i++){
            String id=i==0?"road":"rail";
            int y=171+i*478;
            s.rule(y);
            s.label(i==0?"Road    B / A / C / H":"Rail    A / A / C / H",48,y+48,32,LIGHT);
            s.place(pic(id+"_open",9,172,69,80),507,y+257,928,420);
            try(var stage=new Stage(id+"_fit",11,101,51,109,new Vector3(0,17,0))) {
                s.place(PartsStudy.trim(stage.frame(0)),1432,y+257,832,422);
            }
        }
        save(s,"fit");
    }

    void motion() throws IOException {
        var frames=new BufferedImage[48];
        try(var road=new Stage("road_fit",9,103,54,105,new Vector3(0,17,0));
            var rail=new Stage("rail_fit",9,103,54,105,new Vector3(0,17,0))) {
            for(int i=0;i<frames.length;i++) {
                var p=new Sensors.Sheet(1280,486);
                center(p,"Road wheel    /    B",320,57,29,LIGHT);
                center(p,"Rail wheel    /    A",960,57,29,LIGHT);
                for(int k=0;k<2;k++) {
                    var stage=k==0?road:rail;
                    var image=stage.frame(-360f*i/frames.length).getSubimage(162,164,636,392);
                    PartsStudy.trim(image);
                    p.g.drawImage(image,2+k*640,74,null);
                }
                p.g.dispose();
                frames[i]=p.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("turn.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {compare(); faces(); assemblies(); if(animate)motion();}
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
