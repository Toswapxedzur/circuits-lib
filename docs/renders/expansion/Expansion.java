package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import javax.imageio.ImageIO;

/** Compare the actual meshes in the display engine, with a fixed camera for each pair. */
public final class Expansion extends Catalog {
    static final Path SRC=Path.of("display/build/expansion"), OUT=Path.of("docs/renders/expansion");
    static final int CELL=474, W=CELL*4+72;
    static final Color PEACH=new Color(0xFFBD7E);
    static final String LETTERS="ABCDEFGH";

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Expansion(),config);
    }

    record Pair(BufferedImage a, BufferedImage b,int x,int y,int w,int h) {
        static int left(BufferedImage im){return -im.getRaster().getSampleModelTranslateX();}
        static int top(BufferedImage im){return -im.getRaster().getSampleModelTranslateY();}
        static Pair of(BufferedImage a,BufferedImage b) {
            int x=Math.min(left(a),left(b)), y=Math.min(top(a),top(b));
            int w=Math.max(left(a)+a.getWidth(),left(b)+b.getWidth())-x;
            int h=Math.max(top(a)+a.getHeight(),top(b)+b.getHeight())-y;
            if(w>CELL-32 || h>380) throw new IllegalArgumentException("Cell overflow "+w+" × "+h);
            return new Pair(a,b,x,y,w,h);
        }
        void place(Graphics2D g,int cx,int cy,int state) {
            BufferedImage frame=state==0?a:b;
            g.drawImage(frame,cx-w/2+left(frame)-x,cy-h/2+top(frame)-y,null);
        }
    }

    class Family {
        String[] row;
        Pair[] cells;
        int height=0;
        boolean paired;
        Family(String[] fields) {
            row=fields;
            paired=!row[5].equals("-");
            cells=new Pair[row.length-7];
            for(int i=0;i<cells.length;i++) {
                var a=shot(i,0);
                var b=paired?shot(i,1):a;
                cells[i]=Pair.of(a,b);
                height=Math.max(height,cells[i].h);
            }
        }
        BufferedImage shot(int i,int state) {
            String id=row[2]+"_"+LETTERS.charAt(i)+state;
            return Artwork.capture(loader.model(id),11,BG,row[2].equals("nine")?55:24,Integer.parseInt(row[4]),100,new ComponentEntity(),true);
        }
        String name() {return String.format("%02d",Integer.parseInt(row[1]))+"    "+row[3];}
        int size() {return 81+(height+86)*Math.ceilDiv(cells.length,4);}
        int paint(Graphics2D g,int y,int state,boolean states) {
            rule(g,y);
            label(g,name(),56,y+50,35,LIGHT,false);
            if(states) label(g,row[5+state],W-208,y+48,28,state==0?ACCENT:PEACH,true);
            int shift=cells.length==2?CELL:0;
            for(int i=0;i<cells.length;i++) {
                int x=36+shift+CELL*(i%4);
                int by=y+64+i/4*(height+86);
                cells[i].place(g,x+CELL/2,by+height/2,state);
                label(g,LETTERS.substring(i,i+1),x+50,by+height+44,28,ACCENT,false);
                label(g,row[7+i],x+95,by+height+44,26,SOFT,false);
                if(g.getFontMetrics().stringWidth(row[7+i])>CELL-105) throw new IllegalArgumentException(row[7+i]);
            }
            return y+size();
        }
    }

    static void rule(Graphics2D g,int y) {
        g.setColor(RULE);
        g.drawLine(54,y,W-54,y);
    }

    static Graphics2D header(BufferedImage page,String title,String right) {
        var g=page.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(BG);
        g.fillRect(0,0,W,page.getHeight());
        label(g,title,54,82,54,LIGHT,false);
        label(g,right,W-286,76,26,ACCENT,true);
        return g;
    }

    BufferedImage page(List<Family> parts,String title,boolean states,int state) {
        int h=123+parts.stream().mapToInt(Family::size).sum();
        var sheet=new BufferedImage(W,h,BufferedImage.TYPE_INT_RGB);
        var g=header(sheet,title,states?"CIRCUITSLIB    /    STATES":"CIRCUITSLIB    /    STUDIES");
        int y=117;
        for(var item:parts) y=item.paint(g,y,state,states);
        g.dispose();
        return sheet;
    }

    void compare(String name,List<Family> parts) throws IOException {
        String key=name.toLowerCase(java.util.Locale.ROOT);
        ImageIO.write(page(parts,name,false,0),"png",OUT.resolve(key+".png").toFile());
        var pairs=parts.stream().filter(f->f.paired).toList();
        if(pairs.isEmpty())return;
        var frames=new BufferedImage[2];
        for(int s=0;s<2;s++) {
            frames[s]=page(pairs,name,true,s);
            ImageIO.write(frames[s],"png",OUT.resolve(key+(s==0?"-start":"-end")+".png").toFile());
        }
        PartsStudy.writeLoop(frames,OUT.resolve(key+".gif").toAbsolutePath().toString(),135);
    }

    void overview(List<Family> parts) throws IOException {
        // Mix letters so the overview does not imply a default choice.
        String samples="AFBD"+"BAAB"+"ACCA"+"GECA"+"BEEG"+"CGBB";
        int step=396;
        var sheet=new BufferedImage(W,125+step*6,BufferedImage.TYPE_INT_RGB);
        var g=header(sheet,"CircuitsLib    /    24 new parts","SAMPLE VARIANTS");
        for(int i=0;i<parts.size();i++) {
            var p=parts.get(i);
            int x=36+CELL*(i%4),y=116+step*(i/4);
            char c=samples.charAt(i);
            if(i%4==0)rule(g,y);
            p.cells[c-'A'].place(g,x+CELL/2,y+167,0);
            label(g,p.name(),x+CELL/2-16,y+353,27,LIGHT,true);
            int offset=g.getFontMetrics().stringWidth(p.name())/2;
            label(g,""+c,x+CELL/2+offset+11,y+353,27,ACCENT,true);
        }
        g.dispose();
        ImageIO.write(sheet,"png",OUT.resolve("overview.png").toFile());
    }

    void picks(List<String> rows) throws IOException {
        var frames=new BufferedImage[2];
        int step=374;
        for(int state=0;state<2;state++) {
            var sheet=frames[state]=new BufferedImage(W,128+step*6,BufferedImage.TYPE_INT_RGB);
            var g=header(sheet,"Expansion    /    Artwork choices","CIRCUITSLIB");
            for(int i=0;i<rows.size();i++) {
                String[] a=rows.get(i).split("\t");
                int x=36+CELL*(i%4)+(i>=20?CELL:0), y=115+step*(i/4);
                if(i%4==0)rule(g,y);
                var first=Artwork.capture(loader.model(a[3]+"0"),11,BG,24,Integer.parseInt(a[4]),100,new ComponentEntity(),true);
                var second=a[5].equals("0")?first:Artwork.capture(loader.model(a[3]+"1"),11,BG,24,Integer.parseInt(a[4]),100,new ComponentEntity(),true);
                var pair=Pair.of(first,second);
                if(pair.h()>321)throw new IllegalStateException(a[1]);
                pair.place(g,x+CELL/2,y+161,state);
                label(g,a[1],x+22,y+348,25,LIGHT,false);
                label(g,a[2],x+CELL-65,y+348,25,ACCENT,true);
            }
            g.dispose();
        }
        ImageIO.write(frames[0],"png",OUT.resolve("selected.png").toFile());
        PartsStudy.writeLoop(frames,OUT.resolve("selected.gif").toAbsolutePath().toString(),145);
    }

    @Override public void create() {
        try {
            var groups=new LinkedHashMap<String,List<Family>>();
            var rows=Files.readAllLines(SRC.resolve("index.tsv"));
            if(rows.getFirst().startsWith("picks\t")) {
                picks(rows);
                Gdx.app.exit();
                return;
            }
            for(String line:rows) {
                String[] row=line.split("\t");
                System.out.println("Render "+row[2]);
                groups.computeIfAbsent(row[0],k->new ArrayList<>()).add(new Family(row));
            }
            var regions=new ArrayList<String>();
            for(var group:groups.entrySet()) {
                compare(group.getKey(),group.getValue());
                int y=117, alt=117;
                for(var item:group.getValue()) {
                    regions.add(String.join("\t",item.row[1],item.row[2],Integer.toString(y),
                                 Integer.toString(item.size()),Integer.toString(item.paired?alt:0)));
                    y+=item.size();
                    if(item.paired) alt+=item.size();
                }
            }
            Files.write(SRC.resolve("regions.tsv"),regions);
            if(groups.size()==6)overview(groups.values().stream().flatMap(List::stream).toList());
        } catch(IOException ex) { throw new IllegalStateException(ex); }
        Gdx.app.exit();
    }
}
