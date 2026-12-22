package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.math.Matrix4;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Steering extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/steering"), OUT=Path.of("docs/renders/motion/steering");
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
        new Lwjgl3Application(new Steering(),c);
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

    static final int WHEEL=1, ARM=6, KNUCKLE=5;
    final Transmission view=new Transmission();

    class Scene implements AutoCloseable {
        final Transmission.Stage stage=view.new Stage();
        void fixed(String name,float x,float y,float z,float turn){
            // Static boxes in ComponentInstance only inherit translation.
            // Keep rotated supports in a constant entity pose instead.
            if(turn!=0) moving(name).pose.idt().translate(x,y,z).rotate(Vector3.Y,turn);
            else stage.engine.add(new ComponentInstance(loader.model(name),new Matrix4().translate(x,y,z)));
        }
        EngineRenderer.DynamicEntity moving(String name){
            var e=new EngineRenderer.DynamicEntity(loader.model(name));
            stage.engine.addEntity(e);
            return e;
        }
        void bracket(int v,int side,float x){
            fixed("strip_0",x-12*side,16,0,90);
            fixed("crown_"+v,x,0,0,side<0?180:0);
        }
        public void close(){stage.close();}
    }

    BufferedImage knuckle(int v){
        try(var s=new Scene()){
            s.bracket(v,1,0);
            s.fixed("knuckle_"+v,0,0,0,0);
            s.fixed("stub",0,0,0,0);
            s.stage.setup(10,new Vector3(0,21,0),124,186,100);
            return PartsStudy.trim(s.stage.capture());
        }
    }

    void comparisons() throws IOException {
        int group=0;
        int[] picks={WHEEL,ARM,KNUCKLE};
        String[] titles={"Steering wheel","Steering arm","Steering knuckle"};
        var selected=new Sensors.Sheet(1500,570);
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            var f=line.split("\t");
            int height=new int[]{478,450,510}[group];
            var page=new Sensors.Sheet(2000,120+height*2);
            page.label(f[1],44,71,48,LIGHT);
            String note=new String[]{"28 px across flats","Two tie rods","4 × 4 stub axle"}[group];
            center(page,note,1720,68,32,ORANGE);
            for(int i=0;i<8;i++){
                int x=500*(i%4)+250, y=104+height*(i/4);
                if(i%4==0)page.rule(y);
                var img=switch(group){
                    case 0 -> pic(f[0]+"_"+i,13,34,25,100);
                    case 1 -> pic(f[0]+"_"+i,14,44,-33,100);
                    default -> knuckle(i);
                };
                if(img.getWidth()>478 || img.getHeight()>height-58)
                    throw new IllegalStateException(f[0]+i+" "+img.getWidth()+" x "+img.getHeight());
                page.place(img,x,y+(height-56)/2,478,height-58);
                if(i==picks[group]){
                    int cx=250+group*500;
                    center(selected,titles[group],cx,58,36,LIGHT);
                    selected.place(img,cx,290,478,438);
                    center(selected,(char)('A'+i)+"   /   "+f[2+i],cx,540,31,ORANGE);
                }
                page.label(""+(char)('A'+i),x-195,y+height-23,36,ORANGE);
                page.label(f[2+i],x-140,y+height-24,32,LIGHT);
            }
            save(page,f[0]);
            group++;
        }
        save(selected,"selected");
    }

    class Rig extends Scene {
        final EngineRenderer.DynamicEntity wheel=moving("handwheel_"+WHEEL),
            column=moving("column"),arm=moving("lever_"+ARM);
        final EngineRenderer.DynamicEntity[] joints=new EngineRenderer.DynamicEntity[2],
            stubs=joints.clone(), tyres=joints.clone(), links=joints.clone();
        Rig(){
            this("deck",0);
            stage.setup(6,new Vector3(0,23,1),0,132,100);
        }
        Rig(String board,float deckZ){
            fixed(board,0,9,deckZ,0);
            fixed("strip_0",0,16,0,90);
            fixed("tower",0,0,0,0);
            for(int i=0;i<2;i++){
                int s=2*i-1;
                bracket(KNUCKLE,s,48*s);
                joints[i]=moving("knuckle_"+KNUCKLE);
                stubs[i]=moving("stub");
                tyres[i]=moving("road_B");
                links[i]=moving("tie_A");
            }
        }
        void turn(String row){
            var f=row.split("\t");
            float angle=Float.parseFloat(f[0]);
            column.pose.idt().rotate(Vector3.Y,angle);
            wheel.pose.set(column.pose).translate(0,44,0).rotate(Vector3.X,-90).translate(0,-20,0);
            arm.pose.set(column.pose).translate(0,26,0).rotate(Vector3.X,-90).translate(0,-20,0);
            for(int i=0;i<2;i++){
                int s=2*i-1, k=1+4*i;
                float turn=Float.parseFloat(f[k]);
                joints[i].pose.idt().translate(48*s,0,0).rotate(Vector3.Y,turn);
                stubs[i].pose.set(joints[i].pose).rotate(Vector3.Y,s<0?180:0);
                tyres[i].pose.set(joints[i].pose).translate(18*s,16,0)
                    .rotate(Vector3.Y,90*s).translate(0,-20,0);
                links[i].pose.idt().translate(Float.parseFloat(f[k+1]),31,Float.parseFloat(f[k+2]))
                    .rotate(Vector3.Y,Float.parseFloat(f[k+3])).rotate(Vector3.X,-90).translate(0,-20,0);
            }
        }
        BufferedImage pose(String row){
            turn(row);
            var frame=new BufferedImage(960,464,BufferedImage.TYPE_INT_RGB);
            var g=frame.createGraphics();
            g.drawImage(stage.capture(),0,-128,null);
            g.dispose();
            PartsStudy.trim(frame);
            return frame;
        }
    }

    void demo() throws IOException {
        var poses=Files.readAllLines(SRC.resolve("poses.tsv"));
        var frames=new BufferedImage[poses.size()];
        try(var rig=new Rig()){
            for(int i=0;i<frames.length;i++){
                frames[i]=rig.pose(poses.get(i));
                if(!animate && i==12)break;
            }
        }
        ImageIO.write(frames[12],"png",OUT.resolve("assembly.png").toFile());
        if(animate)PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {comparisons(); demo();}
        catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
