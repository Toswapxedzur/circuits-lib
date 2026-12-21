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
public final class Fibre extends Catalog {
    static final Path SRC=Path.of("display/build/fibre"), OUT=Path.of("docs/renders/fibre");
    final java.util.Map<String,java.util.List<float[]>> poses=new java.util.HashMap<>();
    static boolean clear;
    final PartsStudy rig=new PartsStudy();

    public static void main(String[] args) throws IOException {
        clear=args.length>0 && args[0].equals("--clear");
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Fibre(),config);
    }

    void position(PartsStudy.Stage s,String id) {
        var children=s.instance.movables;
        var rows=poses.get(id);
        if(rows.size()!=children.size()) throw new IllegalStateException(id);
        for(int i=0;i<rows.size();i++) {
            var r=rows.get(i);
            children.get(i).local.idt().translate(r[0],r[1],r[2])
                .rotate(Vector3.Y,r[3]).rotate(Vector3.X,r[4]).translate(0,-r[5],0);
        }
    }

    BufferedImage shot(String id,int scale,int x,int y,int z,int height) {
        try(var s=rig.new Stage(id,scale,x,y,z,new Vector3(0,height,0))) {
            position(s,id);
            return PartsStudy.trim(s.frame(0));
        }
    }

    static void save(Sensors.Sheet page,String name) throws IOException {
        page.g.dispose();
        ImageIO.write(page.page,"png",OUT.resolve(name+".png").toFile());
    }

    static void center(Sensors.Sheet p,String text,int x,int y,int size,Color ink) {
        label(p.g,text,x,y,size,ink,true);
    }

    void leads() throws IOException {
        var p=new Sensors.Sheet(1800,1188);
        p.label("Segmented optical fibre",46,73,47,LIGHT);
        center(p,"Jacket width in model pixels",1505,69,28,ACCENT);
        for(int i=0;i<4;i++){
            int x=450+900*(i%2), y=110+337*(i/2);
            if(i%2==0)p.rule(y);
            var img=shot("lead0_"+(i+1),12,0,114,100,12);
            p.place(img,x,y+143,865,276);
            center(p,(i+1)+" px",x,y+311,31,ACCENT);
        }
        p.rule(789);
        p.label("Plug and jacket options",46,852,37,LIGHT);
        center(p,"Common 5 × 5 tip",1550,847,27,SOFT);
        String[] names={"A    Ice collar","B    Black boot","C    Frosted sleeve","D    Ivory grip"};
        for(int i=0;i<4;i++){
            int x=225+i*450;
            p.place(shot("end"+i,19,84,57,85,12),x,996,413,246);
            center(p,names[i],x,1152,28,SOFT);
        }
        save(p,"leads");
    }

    void colourless() throws IOException {
        var names=Files.readAllLines(SRC.resolve("names.txt"));
        var p=new Sensors.Sheet(1980,1368);
        p.label("Clear optical fibre",50,70,47,Color.WHITE);
        var soft=new Color(0xD4D4D4);
        center(p,"3 px jacket     /     5 × 5 tip",1705,67,28,soft);
        for(int i=0;i<8;i++){
            int left=(i%2)*990, top=108+(i/2)*314;
            if(i%2==0) {
                p.g.setColor(new Color(0x505050));
                p.g.drawLine(42,top,1938,top);
            }
            p.label(""+(char)('A'+i),left+50,top+55,37,Color.WHITE);
            p.label(names.get(i),left+105,top+54,31,soft);
            p.place(shot("lead"+i+"_3",10,0,114,100,12),left+349,top+182,664,246);
            p.place(shot("end"+i,17,84,57,85,12),left+814,top+166,330,261);
        }
        save(p,"clear");

        p=new Sensors.Sheet(1800,1152);
        int pick=Integer.parseInt(Files.readString(SRC.resolve("example.txt")));
        p.label(names.get(pick),46,70,45,Color.WHITE);
        center(p,(char)('A'+pick)+"    /    Jacket widths",1550,65,28,soft);
        for(int i=0;i<4;i++){
            int x=450+i%2*900, top=106+i/2*328;
            if(i%2==0)p.rule(top);
            p.place(shot("lead"+pick+"_"+(i+1),12,0,114,100,12),x,top+144,849,273);
            center(p,(i+1)+" px",x,top+302,30,soft);
        }
        p.rule(762);
        p.label("Removable collimator",46,820,36,Color.WHITE);
        for(int i=0;i<2;i++){
            int x=450+i*900;
            p.place(shot(i==0?"free6":"free0",19,-113,50,63,12),x,964,840,272);
            center(p,i==0?"Separated":"Seated",x,1120,29,soft);
        }
        save(p,"clear-widths");
    }

    void devices(boolean open) throws IOException {
        var p=new Sensors.Sheet(1800,1280);
        p.label(open?"How the adapters fit":"Device adapters",48,72,46,LIGHT);
        center(p,open?"Separated parts":"Connected",1577,67,29,clear?Color.LIGHT_GRAY:ACCENT);
        String[] keys={"laser","led","spot","lamp","eye","tube"};
        String[] names={"Laser","LED","Spotlight","Lamp","Photodiode","Lens H"};
        String[] roles={"Input","Input","Input","Input","Output","Output"};
        for(int j=0;j<6;j++){
            int x=j%3*600+300,top=110+j/3*580;
            if(j%3==0)p.rule(top);
            center(p,names[j],x,top+52,34,LIGHT);
            center(p,roles[j],x,top+94,25,clear?Color.LIGHT_GRAY:ACCENT);
            boolean up=j==1||j==3||j==4;
            int scale=open?10:11;
            var img=shot((open?"fit5_":"fit0_")+keys[j],scale,up?28:91,up?52:85,up?100:66,16);
            if(img.getHeight()>476)throw new IllegalStateException(keys[j]+" too tall "+img.getHeight());
            p.place(img,x,top+330,568,476);
        }
        save(p,clear?"clear-devices":open?"exploded":"devices");
    }

    void optics() throws IOException {
        var p=new Sensors.Sheet(1560,840);
        p.label("Fibre collimator",46,68,43,LIGHT);
        center(p,"Removable optical head",1283,64,26,ACCENT);
        p.rule(98);
        for(int j=0;j<2;j++){
            int x=390+780*j;
            center(p,j==0?"Unplugged":"Seated",x,149,31,SOFT);
            p.place(shot(j==0?"free6":"free0",21,-113,50,63,12),x,337,731,324);
        }
        p.rule(525);
        for(int j=0;j<2;j++){
            int x=390+780*j, y=697;
            boolean input=j==0;
            center(p,input?"Into the fibre":"Out of the fibre",x,583,31,LIGHT);
            var g=p.g;
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
            int s=input?-1:1;
            // Schematic ray paths, mirrored about the collimating element.
            g.setColor(new Color(0x19283B));
            g.fillRect(x+(input?-77:-208),y-78,285,156);
            int a=x-164*s, z=x+35*s;
            g.setColor(new Color(0x58AFC5));
            g.fillRect(Math.min(a,x-310*s),y-20,146,40);
            g.setColor(new Color(0xCEF8FF));
            g.fillRect(Math.min(a,x-310*s),y-8,146,16);
            g.setColor(new Color(0x79DCEA));
            g.fillOval(z-15,y-74,30,148);
            g.setStroke(new BasicStroke(4,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));
            g.setColor(new Color(0xFFA87A));
            for(int dy:new int[]{-48,0,48}){
                g.drawLine(a,y,z,y+dy);
                g.drawLine(z,y+dy,x+310*s,y+dy);
                int arrow=x+256*s;
                g.drawLine(arrow-12,y+dy-7,arrow,y+dy);
                g.drawLine(arrow-12,y+dy+7,arrow,y+dy);
            }
            center(p,"Fibre",x-245*s,815,24,SOFT);
            center(p,"Lens",z,815,24,ACCENT);
            center(p,"Beam",x+260*s,815,24,SOFT);
        }
        save(p,"collimator");
    }

    void motion() throws IOException {
        int n=48;
        var frames=new BufferedImage[n];
        for(int k=0;k<n;k++){
            var p=new Sensors.Sheet(960,652);
            p.label("Laser to lens",32,53,33,LIGHT);
            center(p,"20 segments    /    80 px",748,51,23,clear?Color.LIGHT_GRAY:ACCENT);
            String id="live_"+k;
            try(var s=rig.new Stage(id,7,-150,174,87,new Vector3(0,11,4))) {
                position(s,id);
                var img=s.frame(0);
                var crop=img.getSubimage(0,80,960,560);
                PartsStudy.trim(crop);
                p.g.drawImage(crop,0,70,null);
                // The centre ray is an overlay, projected from the actual lens normal.
                var front=s.instance.movables.get(5).world;
                var a=s.cam.project(new Vector3(0,17.5f,9).mul(front));
                var b=s.cam.project(new Vector3(0,17.5f,21).mul(front));
                p.g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
                for(int i=6;i>=1;i--){
                    p.g.setColor(i==1?new Color(0xFFE0C1):i==2?new Color(0xFF4934):new Color(255,33,21,26));
                    p.g.setStroke(new BasicStroke(i*1.8f,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));
                    p.g.drawLine((int)a.x,710-(int)a.y,(int)b.x,710-(int)b.y);
                }
            }
            frames[k]=p.page;
            p.g.dispose();
        }
        PartsStudy.writeLoop(frames,OUT.resolve(clear?"clear-bend.gif":"bend.gif").toAbsolutePath().toString(),8);
    }

    @Override public void create() {
        try {
            for(String line:Files.readAllLines(SRC.resolve("index.tsv"))) {
                var data=line.split("\t");
                float[] row=new float[6];
                for(int i=0;i<6;i++)row[i]=Float.parseFloat(data[i+1]);
                poses.computeIfAbsent(data[0],k->new java.util.ArrayList<>()).add(row);
            }
            if(clear) colourless();
            else {
                leads();
                devices(true);
                optics();
            }
            devices(false);
            motion();
        } catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
