package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import com.badlogic.gdx.math.Vector3;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Offline art proof. Only the movable children receive the two angle targets. */
public final class Stands extends Catalog {
    static final Path SRC=Path.of("display/build/stands"), OUT=Path.of("docs/renders/stands");
    static final String[] MODE={"pan","tilt","both"};
    static final String[] TITLE={"Horizontal","Vertical","Both axes"};
    static final String[] SIZES={"XXS","XS","S","M","L","XL","XXL"};
    final PartsStudy rig=new PartsStudy();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Stands(),config);
    }

    static BufferedImage pose(PartsStudy.Stage s,String id,float yaw,float pitch) {
        if(id.startsWith("pan_")) pitch=0;
        if(id.startsWith("tilt_")) yaw=0;
        var children=s.instance.movables;
        if(!children.isEmpty()) {
            var support=children.get(0).local.idt().rotate(Vector3.Y,yaw);
            if(children.size()==2) children.get(1).local.set(support)
                .translate(0,11.5f,0).rotate(Vector3.X,-pitch).translate(0,-11.5f,0);
        }
        return s.frame(0);
    }

    BufferedImage shot(String id,int scale,int x,int y,int h,int v) {
        try(var s=rig.new Stage(id,scale,x,y,100,new Vector3(0,9,0))) {
            return PartsStudy.trim(pose(s,id,h,v));
        }
    }

    static void save(Sensors.Sheet page,String name) throws IOException {
        page.g.dispose();
        ImageIO.write(page.page,"png",OUT.resolve(name+".png").toFile());
    }

    static void center(Sensors.Sheet p,String text,int x,int y,int size,Color ink) {
        label(p.g,text,x,y,size,ink,true);
    }

    void panels() throws IOException {
        var p=new Sensors.Sheet(1800,1050);
        p.label("Servo stands",48,69,46,LIGHT);
        p.label("CIRCUITSLIB    /    OPTICS",1434,66,24,ACCENT);
        p.rule(102);
        String[] desc={"3 pins    /    V+    H    GND","3 pins    /    V+    V    GND","4 pins    /    V+    GND    H    V"};
        for(int i=0;i<3;i++){
            int x=300+600*i;
            center(p,TITLE[i],x,161,35,LIGHT);
            center(p,desc[i],x,209,26,ACCENT);
            var image=shot(MODE[i]+"_12_ice",15,25,62,i==1?0:-24,i==0?0:26);
            p.place(image,x,440,590,448);
        }
        p.rule(679);
        p.label("Removable panels",48,742,36,LIGHT);
        p.label("12 px glass width    /    1 stud pitch",1230,740,28,SOFT);
        int x=180;
        for(String row:Files.readAllLines(SRC.resolve("index.tsv"))) {
            String[] r=row.split("\t");
            p.place(shot(r[0]+"_12",21,32,46,0,0),x,864,344,223);
            center(p,r[1]+"    "+r[2],x,1008,27,SOFT);
            x+=360;
        }
        p.place(shot("mirror_12",21,32,46,0,0),x,864,344,223);
        center(p,"Mirror",x,1008,27,SOFT);
        save(p,"panels");
    }

    void lenses() throws IOException {
        var p=new Sensors.Sheet(1536,1950);
        p.label("Lens tubes",46,72,48,LIGHT);
        p.label("Dual-axis stands    /    4 pins",1047,68,29,ACCENT);
        p.rule(106);
        int[] pos={124,390,715,1040,1350};
        String[] titles={"Glass width","Convex  +","Concave  −","Empty stand","Fitted"};
        for(int i=0;i<5;i++) center(p,titles[i],pos[i],163,28,SOFT);
        for(int w=6;w<=12;w++) {
            int y=307+246*(w-6);
            p.rule(y-123);
            center(p,SIZES[w-6],pos[0],y-5,35,LIGHT);
            center(p,w+" px",pos[0],y+38,27,ACCENT);
            for(int i=0;i<2;i++) {
                String kind=i==0?"convex":"concave";
                p.place(shot(kind+"_"+w,16,43,72,0,0),pos[1+i],y,310,241);
            }
            p.place(shot("lens_"+w+"_empty",8,16,73,0,0),pos[3],y,305,237);
            p.place(shot("lens_"+w+(w%2==0?"_convex":"_concave"),8,16,73,-12,7),pos[4],y,305,237);
        }
        save(p,"lenses");
    }

    void swaps() throws IOException {
        var p=new Sensors.Sheet(1680,1230);
        p.label("Swapping inserts",48,69,46,LIGHT);
        p.label("XXL    /    12 px",1420,66,27,ACCENT);
        String[][] parts={{"both","empty","mirror","rose"},{"lens","empty","convex","concave"}};
        String[][] names={{"Empty panel stand","Mirror","Tinted glass"},{"Empty tube stand","Convex  +","Concave  −"}};
        for(int j=0;j<2;j++) {
            int top=102+j*391;
            p.rule(top);
            for(int i=0;i<3;i++){
                int x=280+560*i;
                center(p,names[j][i],x,top+47,30,SOFT);
                p.place(shot(parts[j][0]+"_12_"+parts[j][i+1],13,22,60,-13,8),x,top+220,533,342);
            }
        }
        p.rule(884);
        p.label("Position inputs",48,953,36,LIGHT);
        p.label("H turns left or right.   V tilts up or down.",48,1012,26,SOFT);
        p.label("Power and ground stay on the front row.",48,1058,26,SOFT);
        p.label("The insert needs no pins.",48,1104,26,SOFT);
        for(int i=0;i<3;i++) {
            int x=823+332*i;
            center(p,TITLE[i],x,946,26,ACCENT);
            p.place(shot(MODE[i]+"_12_empty",8,0,250,0,0),x,1078,289,193);
            center(p,"V+",x-96,1201,24,LIGHT);
            center(p,"GND",x+96,1201,24,LIGHT);
            if(i<2) center(p,i==0?"H":"V",x,1201,24,LIGHT);
            else {
                center(p,"H",x-96,983,24,LIGHT);
                center(p,"V",x+96,983,24,LIGHT);
            }
        }
        save(p,"swaps");
    }

    void motion() throws IOException {
        int n=48;
        var frames=new BufferedImage[n];
        for(int k=0;k<n;k++) {
            var p=new Sensors.Sheet(1350,390);
            for(int i=0;i<3;i++) center(p,TITLE[i],225+450*i,48,29,LIGHT);
            p.g.dispose();
            frames[k]=p.page;
        }
        for(int i=0;i<3;i++) {
            String id=new String[]{"pan_12_mirror","tilt_12_jade","lens_12_convex"}[i];
            try(var s=rig.new Stage(id,11,19,60,100,new Vector3(0,8,0))) {
                for(int k=0;k<n;k++) {
                    double a=2*Math.PI*k/n;
                    var img=pose(s,id,(float)(54*Math.sin(a)),(float)(36*Math.cos(a)));
                    var crop=img.getSubimage(255,195,450,330);
                    PartsStudy.trim(crop);
                    var g=frames[k].createGraphics();
                    g.drawImage(crop,i*450,55,null);
                    g.dispose();
                }
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),8);
    }

    @Override public void create() {
        try {
            panels();
            lenses();
            swaps();
            motion();
        } catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
