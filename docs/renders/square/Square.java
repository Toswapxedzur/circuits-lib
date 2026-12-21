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
    final int[] widths=new int[7];
    final java.util.Map<Integer,float[]> heights=new java.util.HashMap<>();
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

    BufferedImage pose(PartsStudy.Stage s,String id,float yaw,float pitch) {
        if(id.startsWith("pan_")) pitch=0;
        if(id.startsWith("tilt_")) yaw=0;
        int width=Integer.parseInt(id.substring(id.lastIndexOf('_')+1));
        float axis=heights.get(width)[id.startsWith("lens_")?1:0];
        var children=s.instance.movables;
        if(!children.isEmpty()) {
            var support=children.get(0).local.idt().rotate(Vector3.Y,yaw);
            if(children.size()==2) children.get(1).local.set(support)
                .translate(0,axis,0).rotate(Vector3.X,-pitch).translate(0,-axis,0);
        }
        return s.frame(0);
    }

    BufferedImage shot(String id,int scale,int x,int y,int h,int v) {
        boolean tube=id.startsWith("power")||id.startsWith("lens_")||id.startsWith("convex")||id.startsWith("concave");
        int w=Integer.parseInt(id.substring(id.lastIndexOf('_')+1));
        float target=heights.get(w)[tube?1:0];
        try(var s=rig.new Stage(id,scale,x,y,100,new Vector3(0,target,0))) {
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

    void sizes(boolean lens) throws IOException {
        int cell=500,small=lens?438:354,large=lens?625:474;
        var p=new Sensors.Sheet(4*cell+48,133+small+large);
        p.label(lens?"H    Nickel rims":"F    Twin glints",44,72,45,LIGHT);
        center(p,lens?"Glass width × height    /    Tube depth":"Glass width × height    /    Stud positions",1615,69,28,ACCENT);
        for(int j=0;j<8;j++) {
            int x=24+cell/2+cell*(j%4),top=110+small*(j/4),step=j<4?small:large;
            if(j%4==0)p.rule(top);
            int idx=Math.min(j,6), w=widths[idx];
            String name=j==7?(lens?"XXL    /    Concave":"XXL    /    Mirror"):SIZES[idx];
            center(p,name,x,top+46,30,ACCENT);
            String part=lens?(j==7?"lens_concave_7_":"lens_convex_7_"):(j==7?"both_silver_5_":"both_tint_5_");
            var img=shot(part+w,9,26,53,lens?-8:-12,lens?8:9);
            int h=step-123;
            if(img.getWidth()>cell-20 || img.getHeight()>h)
                throw new IllegalStateException(part+w+" exceeds cell "+img.getWidth()+" x "+img.getHeight());
            // Align the boards by their feet so the physical size difference is visible.
            p.place(img,x,top+step-76-img.getHeight()/2,cell-20,h);
            String detail=lens?(3*w/2)+" deep":(w>12?"4 × 2":"3 × 2")+" base";
            center(p,w+" × "+w+"     /     "+detail,x,top+step-26,28,SOFT);
        }
        save(p,lens?"sizes":"panel-sizes");
    }

    void footprints() throws IOException {
        var p=new Sensors.Sheet(1560,852);
        p.label("Servo connections",46,68,44,LIGHT);
        center(p,"3 × 2     /     4 × 2",1328,65,28,ACCENT);
        String[] names={"Horizontal","Vertical","Both axes"};
        String[] modes={"pan","tilt","both"};
        for(int j=0;j<3;j++){
            int x=260+520*j;
            center(p,names[j],x,136,32,LIGHT);
            for(int k=0;k<2;k++){
                int w=k==0?12:24, y=317+330*k;
                var img=shot("base"+modes[j]+"_"+w,10,0,253,0,0);
                p.place(img,x,y,470,246);
                int dx=k==0?120:180;
                if(k==1 || j==2) {
                    if(j!=1)center(p,"H",x-dx,y-125,24,ACCENT);
                    if(j!=0)center(p,"V",x+dx,y-125,24,new Color(0xFFBC60));
                }
                center(p,"V+",x-dx,y+144,24,LIGHT);
                center(p,"GND",x+dx,y+144,24,LIGHT);
                if(k==0 && j!=2)center(p,j==0?"H":"V",x,y+144,24,j==0?ACCENT:new Color(0xFFBC60));
            }
        }
        p.rule(483);
        save(p,"bases");
    }

    void powers() throws IOException {
        int cell=292;
        var page=new Sensors.Sheet(7*cell+56,608);
        var badges=Files.readAllLines(SRC.resolve("badges.txt"));
        page.label("Lens power",48,72,48,LIGHT);
        center(page,"H     /     12 × 12 glass",1874,69,28,ACCENT);
        page.rule(101);
        String[] labels={"−3","−2","−1","0","+1","+2","+3"};
        for(int i=0;i<7;i++) {
            int x=28+cell*i+cell/2;
            var img=shot("power"+i+"_7_12",12,40,83,0,0);
            page.place(img,x,267,cell-14,320);
            String badge=badges.get(i);
            for(int j=0;j<25;j++) {
                page.g.setColor(new Color(Integer.parseInt(badge.substring(j*8,j*8+6),16)));
                page.g.fillRect(x-45+18*(j%5),448+18*(j/5),18,18);
            }
            center(page,labels[i],x,587,36,LIGHT);
        }
        save(page,"power");
    }

    void motion() throws IOException {
        int n=56;
        var frames=new BufferedImage[n];
        for(int k=0;k<n;k++) {
            var p=new Sensors.Sheet(1440,552);
            String[] label={"Horizontal","Vertical","Both axes"};
            for(int j=0;j<3;j++)center(p,label[j],240+480*j,46,28,LIGHT);
            p.g.dispose();
            frames[k]=p.page;
        }
        String[] ids={"pan_silver_5_24","tilt_tint_5_24","lens_convex_7_24"};
        for(int j=0;j<3;j++) {
            String id=ids[j];
            try(var s=rig.new Stage(id,7,18,61,100,new Vector3(0,22,0))) {
                for(int k=0;k<n;k++) {
                    double a=2*Math.PI*k/n;
                    var img=pose(s,id,(float)(54*Math.sin(a)),(float)(39*Math.cos(a)));
                    var crop=img.getSubimage(240,110,480,500);
                    PartsStudy.trim(crop);
                    var g=frames[k].createGraphics();
                    g.drawImage(crop,j*480,52,null);
                    g.dispose();
                }
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("motion.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create() {
        try {
            var rows=Files.readAllLines(SRC.resolve("index.tsv"));
            for(int j=0;j<7;j++) {
                String[] a=rows.get(rows.size()-7+j).split("\t");
                widths[j]=Integer.parseInt(a[0]);
                heights.put(widths[j],new float[]{Float.parseFloat(a[1]),Float.parseFloat(a[2])});
            }
            powers();
            compare(false,rows.get(0).split("\t"));
            compare(true,rows.get(1).split("\t"));
            settings(rows);
            sizes(false);
            sizes(true);
            footprints();
            motion();
        } catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
