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

public final class Shaft extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/shaft"), OUT=Path.of("docs/renders/motion/shaft");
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
        new Lwjgl3Application(new Shaft(),c);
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

    // Indices refer to the original comparison sheets in db532b4.
    static final int[] PICKS={2,2,0};
    static final String[] labels=new String[PICKS.length];

    void sheets() throws IOException {
        var chosen=new Sensors.Sheet(1536,564);
        int family=0;
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            var fields=line.split("\t");
            var s=new Sensors.Sheet(1936,1044);
            s.label(fields[1],40,70,48,LIGHT);
            String note=switch(family){
                case 0 -> "4 × 4 square bore";
                case 1 -> "32 px across flats";
                default -> "2 snaps   /   18 px disc";
            };
            center(s,note,1650,66,31,ORANGE);
            for(int i=0;i<8;i++){
                int x=242+(i%4)*484, y=102+464*(i/4);
                if(i%4==0)s.rule(y);
                String id=fields[0]+"_"+i;
                var art=switch(family){
                    case 0 -> pic(id,16,125,60,100);
                    case 1 -> pic(id,10,44,25,100);
                    default -> pic(id,12,44,46,100);
                };
                s.place(art,x,y+201,476,398);
                int left=x-195;
                s.label(""+(char)('A'+i),left,y+437,36,ORANGE);
                s.label(fields[2+i],left+57,y+436,32,LIGHT);
            }
            save(s,fields[0]);
            int pick=PICKS[family], x=256+512*family;
            labels[family]=(char)('A'+pick)+"   /   "+fields[pick+2];
            center(chosen,new String[]{"Shaft coupling","Flywheel","Disc brake"}[family],x,58,36,LIGHT);
            var selected=pic(fields[0]+"_"+pick, new int[]{18,11,13}[family],
                             new int[]{125,44,44}[family],new int[]{60,25,46}[family],100);
            chosen.place(selected,x,290,502,408);
            center(chosen,labels[family],x,535,31,ORANGE);
            family++;
        }
        save(chosen,"selected");
    }

    // Three detail cameras share one angular position and a single braking phase.
    final Transmission renderer=new Transmission();
    final class Detail implements AutoCloseable {
        final Transmission.Stage stage=renderer.new Stage();
        final EngineRenderer.DynamicEntity body,bar;
        EngineRenderer.DynamicEntity front,rear;
        final boolean brake;
        EngineRenderer.DynamicEntity move(String key){
            var e=new EngineRenderer.DynamicEntity(loader.model(key));
            stage.engine.addEntity(e);
            return e;
        }
        Detail(int i){
            brake=i==2;
            body=move(new String[]{"coupling_","flywheel_","rotor_"}[i]+PICKS[i]);
            bar=move(new String[]{"joint","mass","stop"}[i]);
            if(brake){
                stage.engine.add(new ComponentInstance(loader.model("holder_"+PICKS[i]),new com.badlogic.gdx.math.Matrix4()));
                front=move("pad_"+PICKS[i]+"_1");
                rear=move("pad_"+PICKS[i]+"_-1");
                stage.setup(12,new Vector3(0,12,0),107,42,100);
            }else if(i==0)stage.setup(13,new Vector3(0,20,0),152,58,100);
            else stage.setup(11,new Vector3(0,20,0),45,26,100);
        }
        BufferedImage pose(float angle,float stroke){
            if(brake){
                front.pose.idt().translate(0,0,-stroke);
                rear.pose.idt().translate(0,0,stroke);
            }
            body.pose.idt().translate(0,brake?16:20,0).rotate(Vector3.Z,angle).translate(0,-20,0);
            bar.pose.set(body.pose);
            var art=stage.capture().getSubimage(210,144,540,432);
            PartsStudy.trim(art);
            return art;
        }
        public void close(){stage.close();}
    }

    void motion() throws IOException {
        var frames=new BufferedImage[60];
        try(var coupling=new Detail(0);var wheel=new Detail(1);var brake=new Detail(2)){
            for(int i=0;i<frames.length;i++){
                var s=new Sensors.Sheet(1620,562);
                for(int j=0;j<labels.length;j++)center(s,labels[j],270+540*j,51,30,LIGHT);
                float t=i;
                // Integrate a trapezoidal speed curve over one full turn.
                float distance=i<8?t*t/16:i<24?t-4:i<40?28-(40-t)*(40-t)/32:28;
                float stroke=Math.max(0,Math.min(1,Math.min((t-20)/4,(56-t)/4)));
                float angle=360*distance/28;
                s.g.drawImage(coupling.pose(angle,stroke),0,66,null);
                s.g.drawImage(wheel.pose(angle,stroke),540,66,null);
                s.g.drawImage(brake.pose(angle,stroke),1080,66,null);
                String state=i<8?"Spin up":i<20?"Coast":i<24?"Close pads":i<40?"Brake":i<52?"Hold":"Release";
                center(s,state,810,539,32,ORANGE);
                s.g.dispose();
                frames[i]=s.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {sheets(); if(animate)motion();}
        catch(IOException e){throw new IllegalStateException(e);}
        Gdx.app.exit();
    }
}
