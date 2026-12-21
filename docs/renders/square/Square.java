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
public final class Square extends Catalog {
    static final Path SRC=Path.of("display/build/square"), OUT=Path.of("docs/renders/square");
    static final String LETTERS="ABCDEFGH";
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
        new Lwjgl3Application(new Square(),config);
    }

    static BufferedImage pose(PartsStudy.Stage s,String id,float yaw,float pitch) {
        if(id.startsWith("pan_")) pitch=0;
        if(id.startsWith("tilt_")) yaw=0;
        float axis=id.startsWith("lens_")?17.5f:11.5f;
        var children=s.instance.movables;
        if(!children.isEmpty()) {
            var support=children.get(0).local.idt().rotate(Vector3.Y,yaw);
            if(children.size()==2) children.get(1).local.set(support)
                .translate(0,axis,0).rotate(Vector3.X,-pitch).translate(0,-axis,0);
        }
        return s.frame(0);
    }

    BufferedImage shot(String id,int scale,int x,int y,int h,int v) {
        try(var s=rig.new Stage(id,scale,x,y,x==270?0:100,new Vector3(0,id.startsWith("convex")||id.startsWith("concave")?17.5f:11.5f,0))) {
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

    void compare(boolean tubes,String[] names) throws IOException {
        int cell=508, step=tubes?348:310;
        var p=new Sensors.Sheet(4*cell+64,137+step*2);
        p.label(tubes?"Square lens tubes":"Square glass panels",46,77,49,LIGHT);
        center(p,tubes?"Convex  +      /      Concave  −":"Tinted glass      /      Mirror",1745,73,31,ACCENT);
        for(int i=0;i<8;i++) {
            int x=32+(i%4)*cell, y=114+i/4*step;
            if(i%4==0) p.rule(y);
            for(int j=0;j<2;j++) {
                String part=tubes?(j==0?"convex":"concave"):(j==0?"tint":"silver");
                var img=shot(part+"_"+i+"_12",tubes?10:18,tubes?71:33,tubes?70:37,0,0);
                p.place(img,x+cell/4+j*cell/2,y+(step-48)/2,cell/2-4,step-62);
            }
            int offset=p.label(LETTERS.substring(i,i+1),x+59,y+step-26,33,ACCENT);
            p.label(names[i],x+offset+84,y+step-26,31,LIGHT);
        }
        save(p,tubes?"tubes":"glass");
    }

    void settings(java.util.List<String> rows) throws IOException {
        var p=new Sensors.Sheet(1620,976);
        p.label("One panel, six settings",47,71,46,LIGHT);
        center(p,"O   Opacity       R   Reflectivity",1307,67,27,ACCENT);
        for(int i=0;i<6;i++) {
            var data=rows.get(i+2).split("\t");
            int x=i%3*540+270,y=108+i/3*422;
            if(i%3==0) p.rule(y);
            p.place(shot("both_"+data[0]+"_5_12",13,28,59,-14,9),x,y+176,526,347);
            center(p,data[1]+"     O  "+data[2]+"     R  "+data[3],x,y+385,27,SOFT);
        }
        save(p,"settings");
    }

    void sizes() throws IOException {
        var p=new Sensors.Sheet(1680,1100);
        p.label("Glass width and tube depth",48,72,44,LIGHT);
        center(p,"Model pixels",1490,70,26,ACCENT);
        for(int j=0;j<8;j++) {
            int x=210+420*(j%4),top=108+490*(j/4);
            if(j%4==0)p.rule(top);
            if(j==7) {
                center(p,"XXL   /   Side view",x,top+56,30,ACCENT);
                p.place(shot("convex_7_12",16,270,0,0,0),x,top+237,394,316);
                center(p,"14 × 18 outer case",x,top+446,27,SOFT);
                continue;
            }
            int w=6+j;
            center(p,SIZES[j],x,top+56,30,ACCENT);
            p.place(shot("lens_convex_7_"+w,10,34,55,-10,10),x,top+237,405,361);
            center(p,w+" × "+w+"     /     "+((w*3+1)/2)+" deep",x,top+446,27,SOFT);
        }
        save(p,"sizes");
    }

    void motion() throws IOException {
        int n=56;
        var frames=new BufferedImage[n];
        for(int k=0;k<n;k++) {
            var p=new Sensors.Sheet(1380,455);
            String[] label={"Horizontal","Vertical","Both axes"};
            for(int j=0;j<3;j++)center(p,label[j],230+460*j,46,28,LIGHT);
            p.g.dispose();
            frames[k]=p.page;
        }
        String[] ids={"pan_silver_5_12","tilt_tint_5_12","lens_convex_7_12"};
        for(int j=0;j<3;j++) {
            String id=ids[j];
            try(var s=rig.new Stage(id,11,18,61,100,new Vector3(0,12,0))) {
                for(int k=0;k<n;k++) {
                    double a=2*Math.PI*k/n;
                    var img=pose(s,id,(float)(54*Math.sin(a)),(float)(39*Math.cos(a)));
                    var crop=img.getSubimage(250,160,460,400);
                    PartsStudy.trim(crop);
                    var g=frames[k].createGraphics();
                    g.drawImage(crop,j*460,52,null);
                    g.dispose();
                }
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create() {
        try {
            var rows=Files.readAllLines(SRC.resolve("index.tsv"));
            compare(false,rows.get(0).split("\t"));
            compare(true,rows.get(1).split("\t"));
            settings(rows);
            sizes();
            motion();
        } catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
