package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Draw A-H at the same projection and scale, plus a second view for reading the contact surfaces. */
public class Sensors extends ApplicationAdapter {
    static final boolean SIMPLE = "simple".equals(System.getenv("SENSOR_REVISION"));
    static final String SUFFIX = SIMPLE ? "/simple" : "";
    static final Path DIR = Path.of("docs/renders/sensors"+SUFFIX), WORK = Path.of("display/build/sensors"+SUFFIX);
    static final Color BG = new Color(0x303C50), INK = new Color(0xF1F5FF), RULE = new Color(0x4A5971);
    static final Color MUTE = new Color(0xAEC1D9);
    static final int SCALE = 18, CELL = 730;
    final ModelLoader loader = new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var c = new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Sensors(),c);
    }

    static class Sheet {
        final BufferedImage page;
        final Graphics2D g;
        Sheet(int w,int h) {
            page=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
            g=page.createGraphics();
            g.setColor(BG);
            g.fillRect(0,0,w,h);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        }
        int label(String text,int x,int y,int size,Color col) {
            g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,size));
            g.setColor(col);
            g.drawString(text,x,y);
            return g.getFontMetrics().stringWidth(text);
        }
        void place(BufferedImage img,int x,int y,int w,int h) {
            if(img.getWidth()>w || img.getHeight()>h)
                throw new IllegalStateException("Clipped part");
            g.drawImage(img,x-img.getWidth()/2,y-img.getHeight()/2,null);
        }
        void rule(int y) {
            g.setColor(RULE);
            g.drawLine(38,y,page.getWidth()-38,y);
        }
        void write(String id) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(id+".png").toFile());
        }
    }

    void group(String[] line,Sheet top,int col) throws IOException {
        String key=line[0];
        Color colour=col<2?new Color(0xFFD455):new Color(0xBEE967);
        int tilt=switch(key) {case "touch" -> 145; case "thermo" -> 82; default -> 107;};
        if(SIMPLE && key.equals("reed")) tilt=82;
        var pics=new BufferedImage[8];
        int high=0;
        top.label(line[1],col*450+52,60,28,colour);
        for(int i=0;i<8;i++) {
            char letter=(char)('A'+i);
            var model=loader.model(key+"_"+letter);
            pics[i]=Artwork.capture(model,SCALE,BG,23,tilt,100,new ComponentEntity(),true);
            high=Math.max(high,pics[i].getHeight());
            var plan=Artwork.capture(model,11,BG,0,120,0,new ComponentEntity(),true);
            int y=199+i*213;
            top.place(plan,450*col+245,y,380,202);
            top.label(""+letter,col*450+19,y+9,26,MUTE);
            if(col==0)top.rule(y-107);
        }
        int step=high+98, width=CELL*2;
        var page=new Sheet(width,110+step*4);
        page.label(line[1],50,67,45,INK);
        if(SIMPLE) page.label("CIRCUITSLIB    /    SERIES  02",width-362,62,21,colour);
        else page.label("CIRCUITSLIB    /    SENSORS     0"+(col+1),width-399,62,21,colour);
        for(int i=0;i<8;i++) {
            int x=CELL*(i%2), y=99+(i/2)*step;
            if(i%2==0)page.rule(y);
            page.label(""+(char)('A'+i),x+52,y+50,32,colour);
            page.label(line[i+2],x+100,y+49,29,INK);
            page.place(pics[i],x+CELL/2,y+62+high/2,CELL-62,high);
        }
        page.write(key);
    }

    void profiles() throws IOException {
        String[] ids={"photo_C","photo_H","thermo_G","thermo_H","reed_E","reed_H","touch_D","touch_G"};
        String[] labels={"Photoresistor C","Photoresistor H","Thermistor G","Thermistor H",
                         "Reed switch E","Reed switch H","Touch sensor D","Touch sensor G"};
        var page=new Sheet(CELL*2,1800);
        page.label("Low-angle views",50,67,43,INK);
        page.label("CIRCUITSLIB    /    SERIES  02",CELL*2-362,62,21,MUTE);
        for(int i=0;i<ids.length;i++) {
            int x=CELL*(i%2),y=98+424*(i/2);
            if(i%2==0) page.rule(y);
            page.label(labels[i],x+50,y+45,28,i<4?new Color(0xFFD455):new Color(0xBEE967));
            var img=Artwork.capture(loader.model(ids[i]),16,BG,41,29,100,new ComponentEntity(),true);
            page.place(img,x+CELL/2,y+232,CELL-62,364);
        }
        page.write("profiles");
    }

    @Override public void create() {
        try {
            var lines=Files.readAllLines(WORK.resolve("index.tsv"));
            var top=new Sheet(1800,1800);
            for(String row:lines) {
                String[] data=row.split("\t");
                int col=java.util.List.of("photo","thermo","reed","touch").indexOf(data[0]);
                group(data,top,col);
            }
            if(lines.size()==4) {
                top.write("top");
                if(SIMPLE) profiles();
            }
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
