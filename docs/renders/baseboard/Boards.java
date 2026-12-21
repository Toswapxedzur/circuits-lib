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

/** A shared orthographic camera for both finishes and the full-size plan views. */
public final class Boards extends ApplicationAdapter {
    static final Path WORK=Path.of("display/build/baseboard"), OUT=Path.of("docs/renders/baseboard");
    static final Color BG=new Color(0x222C3B), INK=new Color(0xF2F6FF),
        MUTED=new Color(0xBDCBDB), MINT=new Color(0x80E8D5), LINE=new Color(0x405063);
    final ModelLoader loader=new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Boards(),config);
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
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        }
        void label(String s,int x,int y,int size,Color c,boolean centred) {
            g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,size));
            g.setColor(c);
            g.drawString(s,x-(centred?g.getFontMetrics().stringWidth(s)/2:0),y);
        }
        void rule(int x,int y,int u,int v){
            g.setColor(LINE);
            g.drawLine(x,y,u,v);
        }
        void place(BufferedImage art,int x,int y,int w,int h) {
            if(art.getWidth()>w || art.getHeight()>h) throw new IllegalArgumentException(
                    "Image "+art.getWidth()+"x"+art.getHeight()+" in "+w+"x"+h);
            g.drawImage(art,x-art.getWidth()/2,y-art.getHeight()/2,null);
        }
        void save(String stem) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",OUT.resolve(stem+".png").toFile());
        }
    }

    BufferedImage capture(String letter,boolean clear,boolean top,Color bg) {
        String key="grid_"+(clear?"clear_":"colour_")+letter;
        return Artwork.capture(loader.model(key),5,bg,top?0:24,top?140:99,top?0:100,new ComponentEntity(),true);
    }

    void pair(Sheet s,String letter,int y) {
        s.place(capture(letter,false,false,BG),502,y,880,493);
        var resin=capture(letter,true,false,BG);
        s.place(resin,1413,y,880,493);
        // Compare the same translucent geometry over two backing colours.
        // The strip extends beyond the part so it can be tracked through it.
        Color backing=new Color(0x637791);
        var over=capture(letter,true,false,backing);
        if(over.getWidth()!=resin.getWidth() || over.getHeight()!=resin.getHeight())
            throw new IllegalStateException("Backing changed crop");
        var stripe=new Polygon(new int[]{1510,1668,1438,1280},
                new int[]{y-259,y-259,y+259,y+259},4);
        s.g.setClip(stripe);
        s.g.setColor(backing);
        s.g.fillRect(980,y-259,878,518);
        s.place(over,1413,y,880,493);
        s.g.setClip(null);
    }

    void mounted(java.util.List<String> info) throws IOException {
        var s=new Sheet(1240,1920);
        s.label("Diode and resistor",42,59,38,INK,false);
        s.label("Colour",373,118,30,MINT,true);
        s.label("Translucent",936,118,30,MINT,true);
        for(int i=0;i<8;i++) {
            int y=145+i*220;
            s.rule(36,y,1204,y);
            String letter=info.get(i).substring(0,1);
            s.label(letter,45,y+121,35,MINT,false);
            for(int j=0;j<2;j++) {
                String key="mounted_grid_"+(j==1?"clear_":"colour_")+letter;
                var art=Artwork.capture(loader.model(key),6,BG,0,96,100,new ComponentEntity(),true);
                var detail=art.getSubimage(art.getWidth()/2-260,art.getHeight()/2-94,520,188);
                s.place(detail,373+563*j,y+110,520,188);
            }
        }
        s.save("mounted");
    }

    void compare() throws IOException {
        var info=Files.readAllLines(WORK.resolve("index.tsv"));
        mounted(info);
        for(int k=0;k<2;k++){
            var s=new Sheet(1900,2632);
            s.label("Snap baseboards",54,79,51,INK,false);
            s.label("10 × 7     /     12 px spacing",1630,75,29,MUTED,true);
            s.label("Colour",518,155,34,MINT,true);
            s.label("Translucent",1420,155,34,MINT,true);
            for(int i=0;i<4;i++){
                var row=info.get(k*4+i).split("\t");
                int y=192+i*605;
                s.rule(46,y,1854,y);
                s.label(row[0],54,y+57,40,MINT,false);
                s.label(row[1],115,y+56,33,INK,false);
                pair(s,row[0],y+330);
            }
            s.save(k==0?"A-D":"E-H");
        }
        for(int j=0;j<2;j++){
            var s=new Sheet(1620,2632);
            s.label(j==0?"Colour":"Translucent",47,72,46,INK,false);
            s.label("Top view",1440,69,31,MUTED,true);
            for(int n=0;n<8;n++){
                var row=info.get(n).split("\t");
                int x=405+n%2*810, y=108+n/2*628;
                if(n%2==0)s.rule(41,y,1579,y);
                s.label(row[0]+"    "+row[1],x,y+48,31,INK,true);
                s.place(capture(row[0],j==1,true,BG),x,y+341,790,558);
            }
            s.save(j==0?"colour":"translucent");
        }
    }

    @Override public void create() {
        try { compare(); }
        catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
