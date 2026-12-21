package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Framing is held constant for each pair of states, even if a plunger changes the silhouette. */
public final class Magnetics extends Catalog {
    static final String SERIES=System.getProperty("preview.series","magnetics");
    static final Path SRC=Path.of("display/build",SERIES), OUT=Path.of("docs/renders",SERIES);
    static final Color WARM=new Color(0xFFBD7E);
    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Magnetics(),config);
    }

    record Frame(BufferedImage image,int x,int y) {
        int right() {return x+image.getWidth();}
        int bottom() {return y+image.getHeight();}
        void place(Graphics2D g,int cx,int cy,Frame other) {
            int midX=(Math.min(x,other.x)+Math.max(right(),other.right()))/2;
            int midY=(Math.min(y,other.y)+Math.max(bottom(),other.bottom()))/2;
            g.drawImage(image,cx+x-midX,cy+y-midY,null);
        }
    }

    Frame render(String id,int px,int eyeX,int eyeY) {
        var image=Artwork.capture(loader.model(id),px,BG,eyeX,eyeY,100,new ComponentEntity(),true);
        var raster=image.getRaster();
        return new Frame(image,-raster.getSampleModelTranslateX(),-raster.getSampleModelTranslateY());
    }

    void proof(String[] row,boolean profile) throws IOException {
        String key=row[0];
        boolean relay=key.equals("relay"), moving=!key.equals("magnet") && !key.equals("transformer");
        boolean power=SERIES.equals("power");
        int cols=profile?4:2, cell=profile?440:776, width=cell*cols+60;
        int scale=profile?10:18;
        int eyeY=profile?(relay?43:32):(relay?89:82);
        if(power && profile) eyeY=key.equals("transformer")?40:56;
        int eyeX=profile?15:(key.equals("transformer")?20:28);
        Frame[][] shots=new Frame[8][2];
        int tall=0;
        for(int i=0;i<8;i++) {
            String model=key+"_"+"ABCDEFGH".charAt(i)+"_";
            Frame a=render(model+"rest",scale,eyeX,eyeY);
            Frame b=moving && profile?render(model+"active",scale,eyeX,eyeY):a;
            if(Math.max(a.right(),b.right())-Math.min(a.x(),b.x())>cell-35)
                throw new IllegalStateException(model+" is wider than the cell");
            tall=Math.max(tall,Math.max(a.bottom(),b.bottom())-Math.min(a.y(),b.y()));
            shots[i][0]=a;
            shots[i][1]=b;
        }
        int head=profile?100:124, step=tall+(profile?94:117);
        int count=moving && profile?2:1;
        var pages=new BufferedImage[count];
        for(int state=0;state<count;state++) {
            int height=head+step*(8/cols)+12;
            var page=pages[state]=new BufferedImage(width,height,BufferedImage.TYPE_INT_RGB);
            var g=page.createGraphics();
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setColor(BG);
            g.fillRect(0,0,width,height);
            label(g,row[1],53,profile?67:81,profile?43:53,LIGHT,false);
            String mode=profile ? (moving?(state==0?"AT REST":"ENERGIZED"):"LOW VIEW") : "CIRCUITSLIB";
            if(power && profile && moving) mode=row[12+state];
            label(g,mode,width-496,profile?63:77,25,state==0?ACCENT:WARM,true);
            label(g,row[2]+"     /     "+row[3],width-196,profile?63:77,26,SOFT,true);
            for(int i=0;i<8;i++) {
                int x=30+cell*(i%cols), y=head+step*(i/cols);
                if(i%cols==0) {
                    g.setColor(RULE);
                    g.drawLine(52,y,width-52,y);
                }
                int by=y+(profile?41:55);
                label(g,""+"ABCDEFGH".charAt(i),x+26,by,profile?28:37,ACCENT,false);
                label(g,row[4+i],x+(profile?73:87),by,profile?25:32,LIGHT,false);
                if(g.getFontMetrics().stringWidth(row[4+i])>cell-90)
                    throw new IllegalStateException("Label too wide: "+row[4+i]);
                shots[i][state].place(g,x+cell/2,y+(profile?60:77)+tall/2,shots[i][1-state]);
            }
            g.dispose();
            String suffix=profile?(state==0?"-side":"-active"):"";
            if(power && profile && moving) suffix="-"+mode.toLowerCase(java.util.Locale.ROOT);
            ImageIO.write(page,"png",OUT.resolve(key+suffix+".png").toFile());
        }
        if(count==2) PartsStudy.writeLoop(pages,OUT.resolve(key+".gif").toAbsolutePath().toString(),130);
    }

    static float pitch(int frame,int count) {
        double t=Math.sin(2*Math.PI*frame/count);
        return (float)(32.5*t+7.5*t*t);
    }

    void selected(PartsStudy rig) throws IOException {
        var page=new Sensors.Sheet(2250,660);
        String[] titles={"Relay   A","Electromagnet   C","Solenoid   H"};
        String[] ids={"relay_A","pivot_C","solenoid_H"};
        page.rule(102);
        for(int i=0;i<ids.length;i++) {
            int x=375+750*i;
            label(page.g,titles[i],x,70,39,LIGHT,true);
            try(var stage=rig.new Stage(ids[i],17,32,85,100,new Vector3(0,10,0))) {
                page.place(PartsStudy.trim(stage.frame(0)),x,375,700,530);
            }
        }
        page.g.dispose();
        ImageIO.write(page.page,"png",OUT.resolve("trio.png").toFile());

        var motion=new BufferedImage[64];
        try(var stage=rig.new Stage("pivot_C",21,97,64,100,new Vector3(0,7,0))) {
            for(int j=0;j<motion.length;j++) {
                var frame=stage.frame(pitch(j,motion.length));
                var crop=PartsStudy.trim(frame);
                int left=-crop.getRaster().getSampleModelTranslateX();
                int top=-crop.getRaster().getSampleModelTranslateY();
                if(left<=52||top<=30||left+crop.getWidth()>=908||top+crop.getHeight()>=690)
                    throw new IllegalStateException("Cropped electromagnet at frame "+j);
                motion[j]=new BufferedImage(856,660,BufferedImage.TYPE_INT_RGB);
                var g=motion[j].createGraphics();
                g.drawImage(frame,-52,-30,null);
                g.dispose();
            }
        }
        PartsStudy.writeLoop(motion,OUT.resolve("pivot-C.gif").toAbsolutePath().toString(),6);
    }

    void pivot(String[] names) throws IOException {
        var rig=new PartsStudy();
        selected(rig);
        var picks=new Sensors.Sheet(1500,660);
        picks.label("Relay   A",52,70,37,LIGHT);
        picks.label("Solenoid   H",802,70,37,LIGHT);
        picks.rule(102);
        for(int i=0;i<2;i++) {
            try(var stage=rig.new Stage(i==0?"relay_A":"solenoid_H",17,28,89,100,new Vector3(0,10,0))) {
                picks.place(PartsStudy.trim(stage.frame(0)),375+750*i,375,700,530);
            }
        }
        picks.g.dispose();
        ImageIO.write(picks.page,"png",OUT.resolve("selected.png").toFile());

        var proof=new Sensors.Sheet(1500,2620);
        proof.label("Adjustable electromagnets",52,73,48,LIGHT);
        proof.label("1 × 3     /     2 snaps",1195,69,26,ACCENT);
        for(int i=0;i<8;i++) {
            int x=i%2*750, y=118+i/2*620;
            if(i%2==0) proof.rule(y);
            char letter=(char)('A'+i);
            proof.label(""+letter,x+52,y+53,34,ACCENT);
            proof.label(names[i+1],x+104,y+53,32,LIGHT);
            try(var stage=rig.new Stage("pivot_"+letter,17,52,85,100,new Vector3(0,10,0))) {
                proof.place(PartsStudy.trim(stage.frame(0)),x+375,y+340,700,536);
            }
        }
        proof.g.dispose();
        ImageIO.write(proof.page,"png",OUT.resolve("pivot.png").toFile());

        // Every head uses the same pitch as the selected laser. Fixed lens and board.
        var frames=new BufferedImage[48];
        for(int j=0;j<frames.length;j++) {
            var page=new Sensors.Sheet(1344,760);
            page.label("Electromagnets",38,55,33,LIGHT);
            page.label("DOWN 25°     /     LEVEL     /     UP 40°",875,52,22,ACCENT);
            for(int i=0;i<8;i++) {
                int x=i%4*336,y=80+i/4*338;
                if(i%4==0) page.rule(y);
                page.label(""+(char)('A'+i),x+39,y+42,26,ACCENT);
                page.label(names[i+1],x+77,y+42,22,LIGHT);
            }
            page.g.dispose();
            frames[j]=page.page;
        }
        for(int i=0;i<8;i++) {
            try(var stage=rig.new Stage("pivot_"+(char)('A'+i),9,126,57,100,new Vector3(0,10,0))) {
                for(int j=0;j<frames.length;j++) {
                    float pitch=pitch(j,frames.length);
                    var img=PartsStudy.trim(stage.frame(pitch));
                    int left=-(img.getRaster().getSampleModelTranslateX()+PartsStudy.W/2);
                    int top=-(img.getRaster().getSampleModelTranslateY()+PartsStudy.H/2);
                    if(left<=-166||left+img.getWidth()>=166||top<=-140||top+img.getHeight()>=140)
                        throw new IllegalStateException("Cropped "+i+" at "+pitch+" "+left+" "+top+" "+img.getHeight());
                    var g=frames[j].createGraphics();
                    g.drawImage(img,168+i%4*336+left,273+i/4*338+top,null);
                    g.dispose();
                }
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("pivot.gif").toAbsolutePath().toString(),8);
    }

    void powerPicks() throws IOException {
        var sheet=new Sensors.Sheet(2250,660);
        String[] titles={"Transformer   E + B","Fuse   A","Circuit breaker   A"};
        String[] ids={"transformer_pick","fuse_pick_rest","breaker_pick_rest"};
        sheet.rule(102);
        for(int i=0;i<3;i++) {
            int x=375+750*i;
            label(sheet.g,titles[i],x,70,38,LIGHT,true);
            var image=Artwork.capture(loader.model(ids[i]),17,Sensors.BG,23,82,100,new ComponentEntity(),true);
            sheet.place(image,x,375,700,525);
        }
        sheet.g.dispose();
        ImageIO.write(sheet.page,"png",OUT.resolve("selected.png").toFile());

        // Read the wire and contact gap from just above the board.
        var detail=new Sensors.Sheet(1660,866);
        String[] views={"Intact","Blown","Closed","Tripped"};
        for(int i=0;i<4;i++) {
            String id=(i<2?"fuse_pick_":"breaker_pick_")+(i%2==0?"rest":"active");
            int x=415+830*(i%2), y=i<2?0:350;
            if(i==2) detail.rule(y);
            label(detail.g,views[i],x,y+55,33,i%2==0?ACCENT:WARM,true);
            var image=Artwork.capture(loader.model(id),19,Sensors.BG,11,26,100,new ComponentEntity(),true);
            detail.place(image,x,y+(i<2?197:284),787,i<2?270:446);
        }
        detail.g.dispose();
        ImageIO.write(detail.page,"png",OUT.resolve("selected-states.png").toFile());
    }

    @Override public void create() {
        try {
            for(String line:Files.readAllLines(SRC.resolve("index.tsv"))) {
                String[] row=line.split("\t");
                if(row[0].equals("power-picks")) {powerPicks(); continue;}
                if(row[0].equals("pivot")) {pivot(row); continue;}
                proof(row,false);
                proof(row,true);
            }
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
