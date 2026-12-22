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

public final class Linkage extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/linkage"), OUT=Path.of("docs/renders/motion/linkage");
    static final Color LIGHT=new Color(0xF2F6FF), ORANGE=new Color(0xFFB55C);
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
        new Lwjgl3Application(new Linkage(),c);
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

    void comparisons() throws IOException {
        int group=0;
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            var f=line.split("\t");
            int cols=group==1?2:4;
            int width=2000/cols, height=new int[]{451,321,472}[group];
            var page=new Sensors.Sheet(2000,120+height*8/cols);
            page.label(f[1],44,71,48,LIGHT);
            String note=new String[]{"8 px throw","36 px between pins","16 px travel"}[group];
            center(page,note,1720,68,32,ORANGE);
            for(int i=0;i<8;i++){
                int x=width*(i%cols)+width/2, y=104+height*(i/cols);
                if(i%cols==0)page.rule(y);
                String id=f[0]+"_"+i;
                var img=switch(group){
                    case 0 -> pic(id,14,-56,42,100);
                    case 1 -> pic(id,17,9,46,100);
                    default -> pic(id,11,-44,41,100);
                };
                page.place(img,x,y+(height-56)/2,width-22,height-58);
                int left=x-(group==1?389:195);
                page.label(""+(char)('A'+i),left,y+height-23,36,ORANGE);
                page.label(f[2+i],left+55,y+height-24,32,LIGHT);
            }
            save(page,f[0]);
            group++;
        }
    }

    static final int ARM=4, ROD=0, SLIDE=5;
    final Transmission view=new Transmission();
    class Rig implements AutoCloseable {
        final Transmission.Stage stage=view.new Stage();
        final EngineRenderer.DynamicEntity arm,bar,rod,car;
        EngineRenderer.DynamicEntity moving(String key){
            var part=new EngineRenderer.DynamicEntity(loader.model(key));
            stage.engine.addEntity(part);
            return part;
        }
        void fixed(String key,int x,int z){
            stage.engine.add(new ComponentInstance(loader.model(key),
                new com.badlogic.gdx.math.Matrix4().translate(x,0,z)));
        }
        Rig(){
            arm=moving("crank_"+ARM);
            bar=moving("bar");
            rod=moving("rod_"+ROD);
            car=moving("car_"+SLIDE);
            fixed("bearing_C",0,-12);
            fixed("track_"+SLIDE,36,0);
            stage.setup(11,new Vector3(18,13,-3),-33,37,100);
        }
        BufferedImage pose(double theta){
            double x=8*Math.cos(theta), y=8*Math.sin(theta);
            double dx=Math.sqrt(36*36-y*y);
            arm.pose.idt().translate(0,16,0).rotate(Vector3.Z,(float)Math.toDegrees(theta))
                .translate(0,-20,0);
            bar.pose.set(arm.pose);
            rod.pose.idt().translate((float)x,16+(float)y,6)
                .rotate(Vector3.Z,(float)Math.toDegrees(Math.atan2(-y,dx))).translate(0,-20,0);
            car.pose.idt().translate((float)(x+dx),0,0);
            var image=stage.capture().getSubimage(0,110,960,500);
            PartsStudy.trim(image);
            // The GIF writer needs a packed raster independent of the parent frame.
            var frame=new BufferedImage(960,500,BufferedImage.TYPE_INT_RGB);
            var graphics=frame.createGraphics();
            graphics.drawImage(image,0,0,null);
            graphics.dispose();
            return frame;
        }
        public void close(){stage.close();}
    }

    void demo() throws IOException {
        var frames=new BufferedImage[48];
        try(var rig=new Rig()){
            for(int i=0;i<frames.length;i++){
                frames[i]=rig.pose(2*Math.PI*i/frames.length);
                if(!animate && i==12)break;
            }
        }
        ImageIO.write(frames[12],"png",OUT.resolve("assembly.png").toFile());
        if(animate)PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),6);
    }

    @Override public void create(){
        try {comparisons(); demo();}
        catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
