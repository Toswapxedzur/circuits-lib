package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import java.util.LinkedHashMap;
import java.util.ArrayList;
import javax.imageio.ImageIO;

/** A fixed camera, shared scale within a row, and neutral type outside the model artwork. */
public class Catalog extends ApplicationAdapter {
    static final Path WORK = Path.of("display/build/6688"), DIR = Path.of("docs/renders/6688");
    static final Color BG = new Color(0x283548), LIGHT = new Color(0xF1F6FC),
        RULE = new Color(0x445268), ACCENT = new Color(0x79E6CB), SOFT = new Color(0xB6C9DC);
    static final int W=1800, H=1530;
    final ModelLoader loader = new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var c = new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Catalog(),c);
    }

    static void label(Graphics2D g,String text,int x,int y,int size,Color color,boolean center) {
        g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,size));
        g.setColor(color);
        if(center) x-=g.getFontMetrics().stringWidth(text)/2;
        g.drawString(text,x,y);
    }

    void page(ArrayList<String[]> parts) throws IOException {
        var sheet = new BufferedImage(W,H,BufferedImage.TYPE_INT_RGB);
        var g = sheet.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(BG);
        g.fillRect(0,0,W,H);
        String[] first=parts.getFirst();
        boolean mixed=first[1].equals("cases");
        int cols=4;
        int dx=(W-64)/cols;
        label(g,first[2],52,82,53,LIGHT,false);
        label(g,"CIRCUITSLIB    /    6688",1350,75,24,ACCENT,true);
        label(g,String.format("%02d   /   10",Integer.parseInt(first[0])),1681,75,24,SOFT,true);
        for(int i=0;i<cols;i++)
            label(g,""+"ABCD".charAt(i),32+dx*i+dx/2,156,36,ACCENT,true);
        for(int i=0;i<parts.size();i++) {
            String[] row=parts.get(i);
            boolean singles=mixed && i>0;
            int y=singles?650+(i-1)/4*426:180+i*335;
            if(mixed && i==1) {
                g.setColor(RULE);
                g.drawLine(52,522,W-52,522);
                label(g,"One design per function or rating",52,606,38,LIGHT,false);
            }
            g.setColor(RULE);
            g.drawLine(52,y,W-52,y);
            if(!singles) label(g,row[4],52,y+43,31,SOFT,false);
            for(int v=0;v<(singles?1:4);v++) {
                String id=row[3]+"_"+"ABCD".charAt(v);
                var model=loader.model(id);
                var im=Artwork.capture(model,Integer.parseInt(row[5]),BG,28,100,100,new ComponentEntity(),true);
                int x=32+dx*(singles?(i-1)%cols:v)+dx/2;
                if(im.getWidth()>dx-12 || im.getHeight()>(singles?340:271))
                    throw new IllegalArgumentException("Oversized "+id+" "+im.getWidth()+" x "+im.getHeight());
                if(singles) label(g,row[4],x,y+354,30,SOFT,true);
                g.drawImage(im,x-im.getWidth()/2,y+ (singles?171:190)-im.getHeight()/2,null);
            }
        }
        g.dispose();
        ImageIO.write(sheet,"png",DIR.resolve(first[1]+".png").toFile());
        System.out.println("Sheet "+first[0]+" · "+first[2]);
    }

    @Override public void create() {
        try {
            var pages=new LinkedHashMap<String,ArrayList<String[]>>();
            for(String row:Files.readAllLines(WORK.resolve("index.tsv"))) {
                var data=row.split("\t");
                pages.computeIfAbsent(data[1],k->new ArrayList<>()).add(data);
            }
            for(var parts:pages.values()) page(parts);
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
