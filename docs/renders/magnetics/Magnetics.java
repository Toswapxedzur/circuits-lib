package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Framing is held constant for each pair of states, even if a plunger changes the silhouette. */
public final class Magnetics extends Catalog {
    static final Path SRC=Path.of("display/build/magnetics"), OUT=Path.of("docs/renders/magnetics");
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
        boolean relay=key.equals("relay"), moving=!key.equals("magnet");
        int cols=profile?4:2, cell=profile?440:776, width=cell*cols+60;
        int scale=profile?10:18;
        int eyeY=profile?(relay?43:32):(relay?89:82);
        int eyeX=profile?15:28;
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
            ImageIO.write(page,"png",OUT.resolve(key+suffix+".png").toFile());
        }
        if(count==2) PartsStudy.writeLoop(pages,OUT.resolve(key+".gif").toAbsolutePath().toString(),130);
    }

    @Override public void create() {
        try {
            for(String line:Files.readAllLines(SRC.resolve("index.tsv"))) {
                String[] row=line.split("\t");
                proof(row,false);
                proof(row,true);
            }
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
