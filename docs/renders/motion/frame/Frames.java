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

public final class Frames extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/frame"), OUT=Path.of("docs/renders/motion/frame");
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
        new Lwjgl3Application(new Frames(),c);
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
        int[] steps={435,438,498,526,526};
        int[][] view={{13,38,40,-100},{11,41,77,100},{17,69,70,100},{15,68,60,100},{15,68,60,100}};
        String[] measures={"24 px   /   6 × 6 ends","Two snaps   /   6 × 6 socket","Two sockets   /   90°","Three sockets   /   Rigid","Three sockets   /   One axis"};
        for(int i=0;i<rows.size();i++){
            var r=rows.get(i).split("\t");
            var s=new Sensors.Sheet(1840,105+2*steps[i]);
            s.label((i+1)+"    "+r[1],44,67,43,LIGHT);
            center(s,measures[i],1543,65,29,MUTED);
            int[] v=view[i];
            for(int j=0;j<8;j++){
                int top=97+(j/4)*steps[i];
                if(j%4==0)s.rule(top);
                var art=pic(r[0]+"_"+j,v[0],v[1],v[2],v[3]);
                int x=(j%4)*451+244;
                if(art.getWidth()>449||art.getHeight()>steps[i]-68)
                    throw new IllegalStateException(r[0]+j+" size "+art.getWidth()+" x "+art.getHeight());
                s.place(art,i>=3?x-22:x,top+steps[i]/2-25,449,steps[i]-68);
                if(i>=3){
                    var inset=pic(r[0]+"_"+j,6,17,-100,36);
                    s.place(inset,x+155,top+75,148,136);
                    center(s,"Below",x+155,top+159,21,MUTED);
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

    void selected() throws IOException {
        var s=new Sensors.Sheet(1750,475);
        String[] names={"Pillar","Board foot","Elbow","Fixed tee","Swivel"};
        var rows=Files.readAllLines(SRC.resolve("picks.tsv"));
        int[] centres={145,535,936,1250,1570};
        for(int i=0;i<rows.size();i++){
            var fields=rows.get(i).split("\t");
            int j=fields[1].charAt(0)-'A';
            var part=pic(fields[0]+"_"+j,13,54,65,i==0?-100:100);
            s.place(part,centres[i],199,i==1?460:315,375);
            center(s,names[i]+"   /   "+fields[1],centres[i],433,31,LIGHT);
        }
        save(s,"selected");
    }

    void span() throws IOException {
        var s=new Sensors.Sheet(1080,836);
        center(s,"Rigid frame",540,64,40,LIGHT);
        s.place(pic("gantry",9,41,40,100),540,430,958,670);
        center(s,"Foot F    /    Pillars and beam A    /    Elbows B",540,798,28,MUTED);
        save(s,"span");
    }

    void pivots() throws IOException {
        var rig=new PartsStudy();
        var frames=new BufferedImage[36];
        var names=Files.readAllLines(SRC.resolve("index.tsv")).get(4).split("\t");
        for(int i=0;i<frames.length;i++) frames[i]=new BufferedImage(1280,730,BufferedImage.TYPE_INT_RGB);
        for(int j=0;j<8;j++) {
            try(var stage=rig.new Stage("joint_"+j,10,53,62,100,new Vector3(0,16,0))){
                for(int i=0;i<frames.length;i++) {
                    var angle=(float)(-15-55*Math.sin(2*Math.PI*i/frames.length));
                    var tile=stage.frame(angle).getSubimage(320,200,320,320);
                    PartsStudy.trim(tile);
                    var g=frames[i].createGraphics();
                    int left=320*(j%4),top=365*(j/4);
                    g.setColor(Sensors.BG);
                    g.fillRect(left,top,320,365);
                    g.drawImage(tile,left,top,null);
                    g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
                    g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,23));
                    g.setColor(LIGHT);
                    var label=(char)('A'+j)+"   "+names[j+2];
                    g.drawString(label,left+160-g.getFontMetrics().stringWidth(label)/2,top+335);
                    g.dispose();
                }
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("pivots.gif").toAbsolutePath().toString(),9);
    }

    void motion() throws IOException {
        var rig=new PartsStudy();
        var frames=new BufferedImage[48];
        try(var fixed=rig.new Stage("fixed",7,46,47,100,new Vector3(0,38,0));
            var free=rig.new Stage("swivel",7,46,47,100,new Vector3(0,38,0))) {
            var still=fixed.frame(0).getSubimage(200,38,560,640);
            PartsStudy.trim(still);
            for(int i=0;i<frames.length;i++){
                var page=new Sensors.Sheet(1120,726);
                center(page,"Fixed tee   /   D",280,58,32,LIGHT);
                center(page,"Swivel   /   E",840,58,32,LIGHT);
                var angle=(float)(-15-65*Math.sin(2*Math.PI*i/frames.length));
                var image=free.frame(angle).getSubimage(200,38,560,640);
                PartsStudy.trim(image);
                page.g.drawImage(still,0,77,null);
                page.g.drawImage(image,560,77,null);
                page.g.dispose();
                frames[i]=page.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("swing.gif").toAbsolutePath().toString(),8);
    }

    @Override public void create(){
        try {compare(); selected(); span(); if(animate){motion(); pivots();}}
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
