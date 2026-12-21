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

    static String[] options;

    public static void main(String[] args) throws IOException {
        options=args;
        CollectionPreview.writeSprites(WORK);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        if(args.length==1 && args[0].equals("--cloud")) config.setWindowedMode(1800,1050);
        else config.setWindowedMode(960,720);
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
        // Compare the same translucent geometry over two backing colours.
        // The strip extends beyond the part so it can be tracked through it.
        Color backing=new Color(0x637791);
        var over=capture(letter,true,false,backing);
        backed(s,y,resin,over,backing);
    }

    void backed(Sheet s,int y,BufferedImage resin,BufferedImage over,Color backing) {
        s.place(resin,1413,y,880,512);
        if(over.getWidth()!=resin.getWidth() || over.getHeight()!=resin.getHeight())
            throw new IllegalStateException("Backing changed crop");
        var stripe=new Polygon(new int[]{1510,1668,1438,1280},
                new int[]{y-259,y-259,y+259,y+259},4);
        s.g.setClip(stripe);
        s.g.setColor(backing);
        s.g.fillRect(980,y-259,878,518);
        s.place(over,1413,y,880,512);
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

    BufferedImage shot(String id,int scale,boolean plan,Color bg) {
        return Artwork.capture(loader.model(id),scale,bg,plan?0:24,plan?140:99,plan?0:100,new ComponentEntity(),true);
    }

    void patterns() throws IOException {
        var names=Files.readAllLines(WORK.resolve("index.tsv"));
        for(String kind:new String[]{"blue","clear","joined"}) {
            var s=new Sheet(1824,2410);
            boolean join=kind.equals("joined");
            s.label("Baseboard textures",53,77,46,INK,false);
            s.label(join?"Across both joins":kind.equals("clear")?"Translucent    ·    30%":"Blue    ·    10 × 7",1550,73,30,MUTED,true);
            for(int i=0;i<8;i++){
                String[] row=names.get(i).split("\t");
                int x=456+912*(i%2),y=118+570*(i/2);
                if(i%2==0) s.rule(43,y,1781,y);
                s.label(row[0],x-393,y+54,37,MINT,false);
                s.label(row[1],x-338,y+53,32,INK,false);
                String id=row[0]+"_"+(join?"joined_blue":"plain_"+kind+"_10x7");
                s.place(shot(id,6,false,BG),x,y+312,875,505);
            }
            s.save("patterns-"+kind);
        }
    }

    void largeBoards() throws IOException {
        var s=new Sheet(1780,1984);
        s.label("A    Clouded plastic",58,77,48,INK,false);
        s.label("24 × 14 studs",1554,74,32,MUTED,true);
        for(int i=0;i<2;i++){
            boolean clear=i==1;
            int top=114+932*i,y=top+500;
            s.rule(50,top,1730,top);
            s.label(clear?"Translucent    ·    30% opacity":"Blue",59,top+61,34,MINT,false);
            String id="cloud_plain_"+(clear?"clear":"blue")+"_24x14";
            var board=shot(id,5,false,BG);
            s.place(board,890,y,1670,851);
            if(clear){
                // Render over a lighter swatch to show how much of the surface
                // beneath the plate remains visible through the plastic.
                var backing=new Color(0x637791);
                var over=shot(id,5,false,backing);
                if(over.getWidth()!=board.getWidth() || over.getHeight()!=board.getHeight())
                    throw new IllegalStateException("Backing changed crop");
                s.g.setClip(new Polygon(new int[]{1198,1476,1083,805},
                    new int[]{y-442,y-442,y+421,y+421},4));
                s.g.setColor(backing);
                s.g.fillRect(0,y-442,1780,863);
                s.place(over,890,y,1670,851);
                s.g.setClip(null);
            }
        }
        s.save("cloud-large");
    }

    void plain() throws IOException {
        boolean cloud=options[0].equals("--cloud");
        String modelPrefix=cloud?"cloud_":"";
        if(options[0].equals("--pattern")) {
            modelPrefix=options[1]+"_";
            options=new String[]{"--plain",options.length>2?options[2]:"10",options.length>3?options[3]:"7"};
        }
        int cols=options.length>1?Integer.parseInt(options[1]):10;
        int rows=options.length>2?Integer.parseInt(options[2]):7;
        String key=cols+"x"+rows;
        if(options.length>1) {
            // Export the actual baked top sprites even beyond the camera's
            // fixed field of view. Standard proofs always use 10 by 7.
            Path target=WORK.resolve(modelPrefix+key);
            Files.createDirectories(target);
            var sprites=com.google.gson.JsonParser.parseString(Files.readString(
                WORK.resolve("sprites.json"))).getAsJsonObject();
            for(String token:sprites.keySet()) {
                String file=token+".png";
                Files.copy(WORK.resolve("assets/textures/parts/"+file),target.resolve(file),
                    StandardCopyOption.REPLACE_EXISTING);
            }
            for(String kind:new String[]{"blue","clear"}) {
                String id=modelPrefix+"plain_"+kind+"_"+key;
                String model=id+".json";
                Files.copy(WORK.resolve("assets/models/parts/"+model),target.resolve(model),
                    StandardCopyOption.REPLACE_EXISTING);
                double width=12*(cols+.24*rows),height=12*(rows+.24*cols)*.72+4;
                int zoom=(int)Math.min(10,Math.min(920/width,680/height));
                // Respect the fixed near/far planes and 16-bit mesh indices.
                double distance=Math.sqrt(24*24+99*99+100*100);
                double extent=(6*(24*cols+100*rows)+1.5*99)/distance;
                if(zoom>=1 && extent<distance-1 && (cols*rows+1L)*24<65536)
                    ImageIO.write(shot(id,zoom,false,BG),"png",target.resolve(kind+".png").toFile());
            }
            System.out.println("Generated "+target);
            return;
        }
        var page=new Sheet(1900,1334);
        if(cloud) largeBoards();
        page.label(cloud?"A    Clouded plastic":"A    Plain baseboard",53,73,47,INK,false);
        page.label("10 × 7 studs     /     120 × 84 px",1560,70,30,MUTED,true);
        page.rule(44,107,1856,107);
        page.label("Blue",502,163,35,MINT,true);
        page.label("Translucent    ·    30% opacity",1413,163,35,MINT,true);
        for(int i=0;i<2;i++) {
            int y=438+626*i;
            String prefix=modelPrefix+(i==0?"plain_":"joined_");
            String suffix=i==0?"_10x7":"";
            page.place(shot(prefix+"blue"+suffix,6,false,BG),502,y,875,512);
            String id=prefix+"clear"+suffix;
            var resin=shot(id,6,false,BG);
            var backing=new Color(0x637791);
            var over=shot(id,6,false,backing);
            backed(page,y,resin,over,backing);
        }
        page.rule(44,730,1856,730);
        page.label("Three boards joined",54,790,39,INK,false);
        page.label("6 × 7    +    4 × 4    +    4 × 3",1530,787,29,MUTED,true);
        if(cloud) {
            page.save("cloud");
            return;
        }
        page.save("plain-A");

        var fit=new Sheet(1850,932);
        fit.label("A    Joining boards",48,73,46,INK,false);
        fit.label("Top view",1660,70,30,MUTED,true);
        fit.rule(40,104,1810,104);
        fit.label("Separate",462,163,34,MINT,true);
        fit.label("Joined",1387,163,34,MINT,true);
        fit.place(shot("apart_blue",6,true,BG),462,478,830,580);
        fit.place(shot("joined_blue",6,true,BG),1387,478,830,580);
        fit.rule(40,790,1810,790);
        fit.label("6 px from each edge to the nearest stud centre",462,864,29,INK,true);
        fit.label("12 px between centres across both joins",1387,864,29,INK,true);
        fit.save("plain-fit");
    }

    @Override public void create() {
        try {
            if(options.length==0) compare();
            else if(options[0].equals("--patterns")) patterns();
            else plain();
        }
        catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
