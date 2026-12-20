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

public class Instruments extends ApplicationAdapter {
    static final Path DIR = Path.of("docs/renders/instruments"), WORK = Path.of("display/build/instruments");
    static final Color INK=Sensors.INK, MUTE=Sensors.MUTE, ACCENT=new Color(0xFFD46B);
    final ModelLoader loader = new ModelLoader();
    static final class Sheet extends Sensors.Sheet {
        Sheet(int w,int h) {super(w,h);}
        @Override void write(String id) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(id+".png").toFile());
        }
    }
    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Instruments(),c);
    }

    BufferedImage part(String id,int scale,int x,int y) {
        return Artwork.capture(loader.model(id),scale,Sensors.BG,x,y,100,new ComponentEntity(),true);
    }

    void selection() throws IOException {
        var s=new Sheet(1480,1220);
        s.label("Sensor selections",48,65,43,INK);
        s.label("CIRCUITSLIB    /    SENSORS",1110,61,21,MUTE);
        String[] ids={"photo_A","reed_B","touch_B"};
        String[] labels={"Photoresistor   A   /   two leads","Reed switch   B","Touch sensor   B"};
        for(int i=0;i<3;i++) {
            int y=96+i*370;
            s.rule(y);
            s.label(labels[i],49,y+46,28,ACCENT);
            s.place(part(ids[i],18,18,123),370,y+200,670,310);
            s.place(part(ids[i],18,32,21),1110,y+200,670,310);
        }
        s.write("sensors");
    }

    void meters(String[] labels) throws IOException {
        int row=338;
        var s=new Sheet(1570,98+row*8);
        s.label("Analog meters",45,61,38,INK);
        s.label("VOLTMETER",512,61,24,new Color(0xFFA08E));
        s.label("AMMETER",1155,61,24,new Color(0x92CCFF));
        for(int i=0;i<8;i++) {
            int y=90+i*row;
            s.rule(y);
            s.label(""+(char)('A'+i),50,y+151,34,ACCENT);
            s.label(labels[i+1],50,y+192,26,INK);
            for(int k=0;k<2;k++) {
                var img=part("meters"+(char)('A'+i)+(k==0?"_V":"_A"),16,16,170);
                s.place(img,593+k*633,y+row/2,617,row-12);
            }
        }
        s.write("meters");
    }

    // Only pixels that light up between the two identical poses contribute to the glow.
    static void bloom(BufferedImage on, BufferedImage off,int scale) {
        int w=on.getWidth(), h=on.getHeight(), r=scale;
        if(w!=off.getWidth() || h!=off.getHeight()) throw new IllegalStateException("Different silhouettes");
        float[] kernel=new float[2*r+1];
        float sum=0;
        for(int x=-r;x<=r;x++) sum+=(kernel[x+r]=(float)Math.exp(-2.2*x*x/(r*r)));
        for(int x=0;x<kernel.length;x++) kernel[x]/=sum;
        int[] a=on.getRGB(0,0,w,h,null,0,w), z=off.getRGB(0,0,w,h,null,0,w);
        float[] tmp=new float[w*h], glow=new float[w*h];
        for(int c=0;c<24;c+=8) {
            java.util.Arrays.fill(tmp,0);
            java.util.Arrays.fill(glow,0);
            for(int i=0;i<w*h;i++) {
                int diff=((a[i]>>c)&255)-((z[i]>>c)&255);
                if(diff<=0) continue;
                for(int j=Math.max(-r,-(i%w));j<=Math.min(r,w-1-i%w);j++)
                    tmp[i+j]+=kernel[j+r]*diff;
            }
            for(int i=0;i<w*h;i++) {
                if(tmp[i]==0) continue;
                for(int j=Math.max(-r,-(i/w));j<=Math.min(r,h-1-i/w);j++)
                    glow[i+j*w]+=.51f*kernel[j+r]*tmp[i];
            }
            for(int i=0;i<w*h;i++) {
                int orig=(a[i]>>c)&255;
                a[i]=(a[i]&~(255<<c))|(Math.min(255,orig+Math.round(glow[i]))<<c);
            }
        }
        on.setRGB(0,0,w,h,a,0,w);
    }

    void displays(String[] labels) throws IOException {
        String id=labels[0];
        boolean digit=id.equals("digit");
        String title=digit?"Seven-segment displays":"LED bar graphs";
        int step=digit?413:369;
        for(boolean lit:new boolean[]{true,false}) {
            var s=new Sheet(1460,108+step*4);
            s.label(title,50,67,43,INK);
            s.label(lit?(digit?"DIGIT    2":"LEVEL    8 / 10"):"UNLIT",1190,63,24,lit?ACCENT:MUTE);
            for(int i=0;i<8;i++) {
                String key=id+(char)('A'+i);
                int x=(i%2)*730, y=100+(i/2)*step;
                if(i%2==0)s.rule(y);
                s.label(""+(char)('A'+i),x+48,y+48,31,ACCENT);
                s.label(labels[i+1],x+98,y+47,29,INK);
                int tilt=digit?171:114;
                var img=part(key+(lit?"_on":"_off"),18,18,tilt);
                if(lit) bloom(img,part(key+"_off",18,18,tilt),18);
                s.place(img,x+365,y+step/2+25,671,step-63);
            }
            s.write(id+(lit?"":"-off"));
        }
    }

    BufferedImage numeral(String style,int value,int scale,int x,int y,int z) {
        var img=Artwork.capture(loader.model(style+"_"+value),scale,Sensors.BG,
                x,y,z,new ComponentEntity(),true);
        if(value!=10) bloom(img,numeral(style,10,scale,x,y,z),scale);
        return img;
    }

    void compactDigit() throws IOException {
        var s=new Sheet(1720,1176);
        for(int i=0;i<2;i++) {
            String style=i==0?"flat":"slope";
            int cx=430+860*i;
            s.label(i==0?"D1":"D2",cx-376,66,37,ACCENT);
            s.label(i==0?"Flat leads":"Sloping leads",cx-300,66,34,INK);
            s.place(numeral(style,2,22,18,171,100),cx,290,820,370);
            s.place(numeral(style,2,22,0,120,0),cx,620,820,228);
            s.place(numeral(style,10,22,12,42,100),cx,889,820,257);
        }
        s.rule(95);
        s.rule(490);
        s.rule(750);
        s.rule(1025);
        for(int i=0;i<10;i++) {
            int scale=16;
            var part=numeral("flat",i,scale,0,120,0);
            var face=part.getSubimage((part.getWidth()-5*scale)/2,(part.getHeight()-7*scale)/2,5*scale,7*scale);
            s.place(face,131+162*i,1100,100,125);
        }
        s.write("small-digit");
    }

    void largeDigit() throws IOException {
        var s=new Sheet(1540,1030);
        s.label("Seven-segment display",51,67,40,INK);
        s.label("3 × 3     /     7 TERMINALS",1168,64,24,ACCENT);
        s.rule(99);
        s.place(numeral("large",2,18,20,155,100),393,464,738,704);
        s.place(numeral("large",10,20,0,120,0),1155,464,708,704);
        s.rule(829);
        for(int i=0;i<10;i++) {
            int scale=6;
            var board=numeral("large",i,scale,0,120,0);
            var lens=board.getSubimage(9*scale,9*scale,15*scale,23*scale);
            s.place(lens,95+150*i,929,100,148);
        }
        s.write("large-digit");
    }

    @Override public void create() {
        try {
            selection();
            for(String row:Files.readAllLines(WORK.resolve("index.tsv"))) {
                String[] fields=row.split("\t");
                if(fields[0].equals("meters")) meters(fields);
                else displays(fields);
                if(fields[0].equals("digit")) {
                    compactDigit();
                    largeDigit();
                }
            }
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
