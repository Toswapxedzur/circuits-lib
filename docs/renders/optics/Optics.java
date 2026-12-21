package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import com.badlogic.gdx.math.Vector3;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import java.util.ArrayList;
import javax.imageio.ImageIO;

/** One camera and scale per comparison row. All light paths are preview overlays. */
public final class Optics extends Catalog {
    static final Path SRC=Path.of("display/build/optics"), OUT=Path.of("docs/renders/optics");
    static final int CELL=480, WIDTH=CELL*4+72, STEP=384;
    static final String LETTERS="ABCDEFGH";
    final PartsStudy rig=new PartsStudy();
    final ArrayList<String[]> items=new ArrayList<>();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Optics(),config);
    }

    BufferedImage section(String id) throws IOException {
        var img=new BufferedImage(420,162,BufferedImage.TYPE_INT_RGB);
        var g=img.createGraphics();
        g.setColor(Sensors.BG);
        g.fillRect(0,0,420,162);
        for(String line:Files.readAllLines(SRC.resolve(id+".tsv"))) {
            var r=line.split("\t");
            int x=201+Integer.parseInt(r[0])*18;
            int y=81+Math.round(Float.parseFloat(r[1])*18);
            int h=81+Math.round(Float.parseFloat(r[2])*18)-y;
            g.setColor(new Color(0x6DCCDF));
            g.fillRect(x,y,18,h);
            g.setColor(new Color(0xD2FBFF));
            g.fillRect(x,y,18,5);
            g.setColor(new Color(0x4B9FC1));
            g.fillRect(x,y+h-4,18,4);
        }
        g.dispose();
        return img;
    }

    BufferedImage shot(String key,int i,boolean profile) throws IOException {
        int x=35, y=63, z=100;
        float turn=0;
        switch(key) {
            case "mirror" -> {x=16; y=55; turn=-12;}
            case "convex","concave" -> {x=33; y=65;}
            case "mask","screen" -> {x=19; y=47;}
            case "prism" -> {x=58; y=134;}
            case "splitter" -> {if(i<2)turn=45; x=19; y=88;}
        }
        if(profile)return section(key+"_"+LETTERS.charAt(i));
        try(var stage=rig.new Stage(key+"_"+LETTERS.charAt(i),12,x,y,z,new Vector3(0,9,0))) {
            return PartsStudy.trim(stage.frame(turn));
        }
    }

    static void save(Sensors.Sheet page,String file) throws IOException {
        page.g.dispose();
        ImageIO.write(page.page,"png",OUT.resolve(file+".png").toFile());
    }

    void gallery(String file,String title,boolean profile,int... indices) throws IOException {
        int count=0;
        for(int index:indices)count+=(items.get(index).length-3)/4;
        int step=profile?253:STEP;
        var page=new Sensors.Sheet(WIDTH,126+step*count+76*indices.length);
        page.label(title,54,78,51,LIGHT);
        label(page.g,"CIRCUITSLIB    /    OPTICS",WIDTH-254,74,24,ACCENT,true);
        int y=109;
        for(int k:indices) {
            var row=items.get(k);
            page.rule(y);
            page.label(row[1]+"    "+row[2],55,y+53,35,LIGHT);
            y+=76;
            for(int i=0;i<row.length-3;i++) {
                int x=36+(i%4)*CELL;
                var img=shot(row[0],i,profile);
                page.place(img,x+CELL/2,y+(step-66)/2,CELL-25,step-58);
                page.label(LETTERS.substring(i,i+1),x+47,y+step-29,29,ACCENT);
                page.label(row[i+3],x+92,y+step-29,27,SOFT);
                if(i%4==3)y+=step;
            }
        }
        save(page,file);
    }

    @Override public void create() {
        try {
            for(String line:Files.readAllLines(SRC.resolve("index.tsv")))items.add(line.split("\\t"));
            gallery("mirrors","Reflection",false,0);
            gallery("lenses","Lens pairs",false,1,2);
            gallery("profiles","Glass sections at beam height",true,1,2);
            gallery("accessories","Light and colour",false,3,4,5,6,7);
            Rays.mirror(rig);
            Rays.lenses(rig);
        } catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
