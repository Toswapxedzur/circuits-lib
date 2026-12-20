package com.minecart.display.render.engine;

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

public class Picks extends Catalog {
    static final Path SOURCE = WORK.resolve("picks"), OUTPUT = DIR.resolve("picks");

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SOURCE);
        var c = new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Picks(),c);
    }

    void view(Graphics2D g,String id,int scale,int x,int y,int w,int h,boolean overhead) {
        var image = Artwork.capture(loader.model(id),scale,BG,overhead?0:28,100,overhead?0:100,new ComponentEntity(),true);
        if(image.getWidth()>w || image.getHeight()>h)
            throw new IllegalArgumentException(id+" at "+scale+" measures "+image.getWidth()+" by "+image.getHeight());
        g.drawImage(image,x-image.getWidth()/2,y-image.getHeight()/2,null);
    }

    @Override void page(ArrayList<String[]> parts) throws IOException {
        var first=parts.getFirst();
        boolean vibration=first[0].equals("vibration");
        int cols=Integer.parseInt(first[2]), step=(W-60)/cols;
        int dy=switch(first[0]) { case "vibration" -> 715; case "selected" -> 365; default -> 458; };
        int height=122+dy*(parts.size()/cols);
        var sheet=new BufferedImage(W,height,BufferedImage.TYPE_INT_RGB);
        var g=sheet.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(BG);
        g.fillRect(0,0,W,height);
        label(g,first[1],52,80,51,LIGHT,false);
        label(g,"CIRCUITSLIB    /    6688      •      "+(vibration?"ROUND  03":"SELECTION"),1480,73,24,ACCENT,true);
        for(int i=0;i<parts.size();i++) {
            var part=parts.get(i);
            int x=30+(i%cols)*step+step/2, y=118+(i/cols)*dy, scale=Integer.parseInt(part[5]);
            if(i%cols==0) {
                g.setColor(RULE);
                g.drawLine(52,y,W-52,y);
            }
            String id=part[3];
            if(vibration) {
                label(g,id.substring(id.length()-1),x-step/2+43,y+66,45,ACCENT,false);
                label(g,part[4],x-step/2+109,y+64,35,LIGHT,false);
                view(g,id,scale,x,y+282,step-40,360,false);
                view(g,id,scale,x,y+569,step-40,215,true);
            } else {
                label(g,part[4],x,y+dy-38,30,SOFT,true);
                if(id.equals("chosen_snap")) {
                    view(g,id,scale,x-161,y+dy/2-31,163,260,false);
                    view(g,"A_wire_2",scale,x+82,y+dy/2-31,325,260,false);
                } else view(g,id,scale,x,y+dy/2-31,step-22,dy-87,false);
            }
        }
        g.dispose();
        ImageIO.write(sheet,"png",OUTPUT.resolve(first[0]+".png").toFile());
        System.out.println(first[1]);
    }

    void changes() throws IOException {
        var sheet=new BufferedImage(W,790,BufferedImage.TYPE_INT_RGB);
        var g=sheet.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(BG);
        g.fillRect(0,0,W,790);
        String[] ids={"chosen_mic","chosen_fan","chosen_tilt"};
        String[] labels={"Microphone","Fan","Tilt switch"};
        for(int i=0;i<3;i++) {
            int x=320+580*i;
            label(g,labels[i],x,62,35,LIGHT,true);
            view(g,ids[i],15,x,282,552,390,false);
            var low=Artwork.capture(loader.model(ids[i]),11,BG,18,17,100,new ComponentEntity(),true);
            if(low.getWidth()>552 || low.getHeight()>260) throw new IllegalArgumentException(ids[i]);
            g.drawImage(low,x-low.getWidth()/2,745-low.getHeight(),null);
        }
        g.dispose();
        ImageIO.write(sheet,"png",OUTPUT.resolve("changes.png").toFile());
    }

    void profiles() throws IOException {
        var sheet=new BufferedImage(W,610,BufferedImage.TYPE_INT_RGB);
        var g=sheet.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(BG);
        g.fillRect(0,0,W,610);
        label(g,"Head profiles",52,80,51,LIGHT,false);
        label(g,"CIRCUITSLIB    /    6688      •      SAME SCALE",1480,73,24,ACCENT,true);
        g.setColor(RULE);
        g.drawLine(52,118,W-52,118);
        String[] keys={"reference_laser","chosen_spotlight","chosen_mic"};
        String[] labels={"Laser  ·  7 × 7","Spotlight  ·  11 × 11","Microphone  ·  Upright"};
        for(int i=0;i<3;i++) {
            var im=Artwork.capture(loader.model(keys[i]),15,BG,i==2?118:42,24,100,new ComponentEntity(),true);
            int x=320+580*i;
            if(im.getWidth()>560 || im.getHeight()>415) throw new IllegalArgumentException(keys[i]);
            g.drawImage(im,x-im.getWidth()/2,523-im.getHeight(),null);
            label(g,labels[i],x,574,31,SOFT,true);
        }
        g.dispose();
        ImageIO.write(sheet,"png",OUTPUT.resolve("profiles.png").toFile());
    }

    /** Render the selection alone. Keep all alternative letters off the plate except switch B. */
    void lineup(String name, boolean series) throws IOException {
        var rows=Files.readAllLines(SOURCE.resolve(name+".tsv"));
        int width=series?3584:1920, dy=340, height=136+rows.size()*dy;
        var plate=new Selected.Plate(width,height);
        var g=plate.g;
        g.setColor(BG);
        g.fillRect(0,0,width,height);
        label(g,series?"CircuitsLib":"6688   /   Selected parts",54,86,55,LIGHT,false);
        label(g,series?"SELECTED ARTWORK     /     FULL SERIES":"CIRCUITSLIB     /     33 PARTS",
                width-(series?322:259),80,26,ACCENT,true);
        for(int r=0;r<rows.size();r++) {
            String[] cells=rows.get(r).split("\t");
            int step=(width-64)/cells.length, y=132+r*dy;
            g.setColor(RULE);
            g.drawLine(52,y,width-52,y);
            for(int c=0;c<cells.length;c++) {
                String[] cell=cells[c].split("[|]");
                String key=cell[0],id=cell[1],caption=cell[2];
                int x=32+step*c+step/2;
                boolean chosen=key.equals("vibration");
                label(g,caption,x,y+dy-34,32,chosen?ACCENT:SOFT,true);
                if(g.getFontMetrics().stringWidth(caption)>step-14)
                    throw new IllegalStateException("Label too wide: "+caption);
                if(key.equals("B_base_yellow")) {
                    for(int side:new int[]{-1,1}) {
                        var im=Artwork.capture(loader.model(id),7,BG,23,side*90,100,new ComponentEntity(),true);
                        g.drawImage(im,x-im.getWidth()/2,y+135-side*63-im.getHeight()/2,null);
                    }
                    continue;
                }
                boolean lit=key.startsWith("lit_"), led=key.endsWith("_led");
                var state=new ComponentEntity();
                if(lit) state.emit(led?new com.badlogic.gdx.graphics.Color(.95f,.105f,.06f,1f)
                                      :new com.badlogic.gdx.graphics.Color(.96f,.69f,.19f,1f),13f);
                int pitch=switch(key) { case "D_speaker" -> 54; case "C_solar_panel","large_8" -> 144; default -> 100; };
                int px=switch(key) {
                    case "tree","C_solar_panel","dynamo_D" -> 6;
                    case "snap","magnet" -> 15;
                    case "holder","hooks" -> 12;
                    case "large_8","cover","adapters" -> 9;
                    default -> 11;
                };
                BufferedImage im;
                do {
                    im=Artwork.capture(loader.model(id),px,BG,28,pitch,100,state,true);
                    if(im.getWidth()<=step-44 && im.getHeight()<=dy-92) break;
                    if(--px<4) throw new IllegalStateException("Part too large: "+id);
                } while(true);
                if(lit) plate.light(im,x,y+137,px,led,true);
                else g.drawImage(im,x-im.getWidth()/2,y+137-im.getHeight()/2,null);
            }
        }
        g.dispose();
        ImageIO.write(plate.page,"png",OUTPUT.resolve(name+".png").toFile());
    }

    @Override public void create() {
        try {
            var pages=new LinkedHashMap<String,ArrayList<String[]>>();
            for(String row:Files.readAllLines(SOURCE.resolve("index.tsv"))) {
                var data=row.split("\t");
                pages.computeIfAbsent(data[0],k->new ArrayList<>()).add(data);
            }
            for(var parts:pages.values()) page(parts);
            profiles();
            changes();
            lineup("lineup",false);
            lineup("series",true);
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
