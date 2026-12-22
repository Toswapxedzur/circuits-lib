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

public final class Kart extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/kart"), OUT=Path.of("docs/renders/motion/kart");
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
        new Lwjgl3Application(new Kart(),c);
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

    final Steering steering=new Steering();
    static final int SEAT=1, BUMPER=0, CARRIER=4;

    BufferedImage mount(int i){
        try(var s=steering.new Scene()){
            s.fixed("strip_0",-12,16,0,90);
            s.fixed("carrier_"+i,0,0,0,0);
            s.fixed("stub",0,0,0,0);
            s.stage.setup(10,new Vector3(0,19,0),124,155,100);
            return PartsStudy.trim(s.stage.capture());
        }
    }

    void comparisons() throws IOException {
        var picks=new int[]{SEAT,BUMPER,CARRIER};
        var titles=new String[]{"Driver seat","Front bumper","Rear wheel mount"};
        var notes=new String[]{"Five sockets","80 px wide","4 × 4 axle"};
        var selected=new Sensors.Sheet(2000,548);
        int group=0;
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            var f=line.split("\t");
            int height=new int[]{480,322,464}[group];
            int cols=group==1?2:4, width=2000/cols;
            var page=new Sensors.Sheet(2000,120+height*(8/cols));
            page.label(f[1],44,71,48,LIGHT);
            center(page,notes[group],1740,68,32,ORANGE);
            for(int i=0;i<8;i++){
                int x=width*(i%cols)+width/2, y=104+height*(i/cols);
                if(i%cols==0)page.rule(y);
                var img=switch(group){
                    case 0 -> pic("seat_"+i,7,52,68,100);
                    case 1 -> pic("bumper_"+i,9,20,54,100);
                    default -> mount(i);
                };
                if(img.getWidth()>width-22 || img.getHeight()>height-58)
                    throw new IllegalStateException(f[0]+i+" "+img.getWidth()+" x "+img.getHeight());
                page.place(img,x,y+(height-56)/2,width-22,height-58);
                if(i==picks[group]){
                    int cx=250+group*750;
                    center(selected,titles[group],cx,56,36,LIGHT);
                    selected.place(img,cx,272,width-22,424);
                    center(selected,(char)('A'+i)+"   /   "+f[2+i],cx,510,33,ORANGE);
                }
                page.label(""+(char)('A'+i),x-190,y+height-23,36,ORANGE);
                page.label(f[2+i],x-135,y+height-24,32,LIGHT);
            }
            save(page,f[0]);
            group++;
        }
        save(selected,"selected");
    }

    void demo() throws IOException {
        var poses=Files.readAllLines(SRC.resolve("poses.tsv"));
        var frames=new BufferedImage[poses.size()];
        int peak=frames.length/4;
        try(var rig=steering.new Rig("chassis",36)){
            rig.fixed("seat_"+SEAT,0,16,54,180);
            rig.fixed("bumper_"+BUMPER,0,16,-36,180);
            for(int s:new int[]{-1,1}){
                rig.fixed("strip_0",36*s,16,96,90);
                rig.fixed("carrier_"+CARRIER,48*s,0,96,s<0?180:0);
                rig.fixed("stub",48*s,0,96,s<0?180:0);
                rig.moving("road_B").pose.idt().translate(66*s,16,96)
                    .rotate(Vector3.Y,90*s).translate(0,-20,0);
            }
            rig.stage.setup(4.6f,new Vector3(6,22,38),100,100,-125);
            for(int i=0;i<frames.length;i++){
                if(!animate && i!=peak)continue;
                rig.turn(poses.get(i));
                frames[i]=rig.stage.capture();
                PartsStudy.trim(frames[i]);
            }
        }
        ImageIO.write(frames[peak],"png",OUT.resolve("assembly.png").toFile());
        if(animate)PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {comparisons(); demo();}
        catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
