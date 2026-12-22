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

public final class Motion extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/motion"), OUT=Path.of("docs/renders/motion");
    static final Color LIGHT=new Color(0xF2F6FF), MUTED=new Color(0xC3D2E4), CLASS=new Color(0xFFAC59);
    final ModelLoader loader=new ModelLoader();
    final PartsStudy rig=new PartsStudy();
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
        new Lwjgl3Application(new Motion(),c);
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
        int[] steps={459,502,393,444,396};
        int[][] view={{12,34,22,100},{12,34,22,100},{10,127,54,-105},{11,46,44,100},{21,55,41,100}};
        String[] measures={"24 px diameter","24 px tread   /   28 px flange","48 px long   /   3 × 3 shaft","5 × 5 opening","6 × 6 wheel fitting"};
        var s=new Sensors.Sheet(1840,124+java.util.Arrays.stream(steps).sum());
        s.label("Wheels and axles",44,70,47,LIGHT);
        s.g.setColor(new Color(0xFA8C1B));
        s.g.fillRect(1404,42,29,29);
        s.label("Mechanical mounts",1454,68,31,CLASS);
        int top=108;
        for(int i=0;i<rows.size();i++){
            var r=rows.get(i).split("\t");
            s.rule(top);
            s.label((i+1)+"    "+r[1],44,top+46,34,LIGHT);
            center(s,measures[i],1543,top+44,25,MUTED);
            int[] v=view[i];
            for(int j=0;j<4;j++){
                var art=pic(r[0]+"_"+j,v[0],v[1],v[2],v[3]);
                int x=j*451+244;
                if(i==2){
                    s.place(art,x,top+149,450,180);
                    s.place(pic("axle_"+j,11,0,0,-100),x,top+280,118,105);
                } else {
                    s.place(art,x,top+steps[i]/2+4,450,steps[i]-82);
                }
                String text=r[j+2];
                s.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,28));
                int left=x-(s.g.getFontMetrics().stringWidth(text)+43)/2;
                s.label(""+(char)('A'+j),left,top+steps[i]-23,29,CLASS);
                s.label(text,left+43,top+steps[i]-23,28,MUTED);
            }
            top+=steps[i];
        }
        save(s,"options");
    }

    void faces() throws IOException {
        var s=new Sensors.Sheet(1520,980);
        for(int i=0;i<2;i++){
            int y=490*i;
            if(i==1)s.rule(y);
            s.label(i==0?"Rubber wheels":"Train wheels",44,y+61,37,LIGHT);
            for(int j=0;j<4;j++){
                var art=pic((i==0?"road_":"rail_")+j,12,0,0,100);
                int x=205+j*370;
                s.place(art,x,y+255,360,360);
                center(s,""+(char)('A'+j),x,y+464,31,CLASS);
            }
        }
        save(s,"faces");
    }

    void key() throws IOException {
        var s=new Sensors.Sheet(1470,520);
        s.label("Mount colours",42,63,40,LIGHT);
        var rows=Files.readAllLines(SRC.resolve("key.tsv"));
        for(int i=0;i<rows.size();i++){
            String[] item=rows.get(i).split("\t");
            int x=155+290*(i%5), y=170+212*(i/5);
            s.place(pic("key_"+item[0],7,34,73,100),x,y,278,160);
            center(s,item[1],x,y+97,29,LIGHT);
        }
        save(s,"mounts");
    }

    void assemblies() throws IOException {
        var s=new Sensors.Sheet(1860,1130);
        s.label("How the parts fit",46,71,46,LIGHT);
        center(s,"Separated",518,141,31,CLASS);
        center(s,"Assembled",1440,141,31,CLASS);
        for(int i=0;i<2;i++){
            String id=i==0?"road":"rail";
            int y=171+i*478;
            s.rule(y);
            s.label(i==0?"B    Road assembly":"D    Rail assembly",48,y+48,32,LIGHT);
            s.place(pic(id+"_open",9,172,69,80),507,y+257,928,420);
            try(var stage=rig.new Stage(id+"_fit",11,101,51,109,new Vector3(0,17,0))) {
                s.place(PartsStudy.trim(stage.frame(0)),1432,y+257,832,422);
            }
        }
        save(s,"fit");
    }

    void motion() throws IOException {
        var frames=new BufferedImage[48];
        try(var road=rig.new Stage("road_fit",9,103,54,105,new Vector3(0,17,0));
            var rail=rig.new Stage("rail_fit",9,103,54,105,new Vector3(0,17,0))) {
            for(int i=0;i<frames.length;i++) {
                var p=new Sensors.Sheet(1280,486);
                center(p,"Road wheel    /    B",320,57,29,LIGHT);
                center(p,"Rail wheel    /    D",960,57,29,LIGHT);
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
        try {compare(); faces(); key(); assemblies(); if(animate)motion();}
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
