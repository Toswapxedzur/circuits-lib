package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.*;
import javax.imageio.metadata.IIOMetadataNode;

/** Same field of view, physical scale and indicated position on both instruments of each pair. */
public final class Dials extends ApplicationAdapter {
    static final Path DIR=Path.of("docs/renders/instruments/dials"), WORK=Path.of("display/build/dials");
    static final Color INK=Sensors.INK, GOLD=new Color(0xFFD46B);
    static final Color[] TINT={new Color(0xFFACA1),new Color(0x91CAFF)};
    final ModelLoader loader=new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Dials(),c);
    }

    static final class Sheet extends Sensors.Sheet {
        Sheet(int w,int h) {super(w,h);}
        @Override void write(String id) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(id+".png").toFile());
        }
    }

    void drawSheets() throws IOException {
        var names=Files.readAllLines(WORK.resolve("labels.txt"));
        int step=362;
        var pairs=new Sheet(1550,110+8*step);
        var top=new Sheet(1490,90+8*273);
        for(var s:new Sheet[]{pairs,top}) {
            s.label(s==pairs?"Meters":"Plan view",46,62,36,INK);
            s.label("VOLTMETER",500,61,24,TINT[0]);
            s.label("AMMETER",s==pairs?1135:1110,61,24,TINT[1]);
        }
        for(int i=0;i<8;i++) {
            int y=88+i*step, ty=86+i*273;
            char letter=(char)('A'+i);
            pairs.rule(y);
            pairs.label(""+letter,45,y+step/2-6,35,GOLD);
            pairs.label(names.get(i),45,y+step/2+34,26,INK);
            top.rule(ty);
            top.label(""+letter,45,ty+130,34,GOLD);
            top.label(names.get(i),45,ty+168,26,INK);
            for(int j=0;j<2;j++) {
                var model=loader.model("dial"+letter+"_"+"VA".charAt(j));
                var art=Artwork.capture(model,16,Sensors.BG,19,168,100,new ComponentEntity(),true);
                pairs.place(art,580+j*629,y+step/2,610,step-12);
                var plan=Artwork.capture(model,14,Sensors.BG,0,120,0,new ComponentEntity(),true);
                top.place(plan,580+j*590,ty+133,560,255);
            }
        }
        pairs.write("pairs");
        top.write("top");
    }

    void drawStrip() throws IOException {
        var sheet=new Sheet(1660,1128);
        sheet.label("B",52,64,38,GOLD);
        sheet.label("Short strip",101,62,28,INK);
        sheet.label("VOLTMETER",452,63,26,TINT[0]);
        sheet.label("AMMETER",1197,63,26,TINT[1]);
        sheet.rule(92);
        var frames=new BufferedImage[9];
        String[] labels={"Low","Middle","High"};
        for(int k=0;k<9;k++) {
            var frame=new Sheet(880,540);
            if(k%4==0) {
                sheet.rule(432+k/4*224);
                sheet.label(labels[k/4],52,554+k/4*224,28,INK);
            }
            for(int j=0;j<2;j++) {
                var model=loader.model("strip"+k+"_"+"VA".charAt(j));
                int x=536+j*727;
                if(k==4) {
                    var view=Artwork.capture(model,20,Sensors.BG,16,155,100,new ComponentEntity(),true);
                    sheet.place(view,x,262,720,332);
                }
                if(k%4==0) {
                    var plan=Artwork.capture(model,18,Sensors.BG,0,120,0,new ComponentEntity(),true);
                    sheet.place(plan,x,544+k/4*224,710,200);
                }
                var large=Artwork.capture(model,24,Sensors.BG,0,120,0,new ComponentEntity(),true);
                frame.place(large,440,138+j*264,840,252);
            }
            frame.g.dispose();
            frames[k]=frame.page;
        }
        sheet.write("strip");
        writeLoop(frames);
    }

    static void writeLoop(BufferedImage[] frames) throws IOException {
        var writer=ImageIO.getImageWritersByFormatName("gif").next();
        try(var out=ImageIO.createImageOutputStream(Files.newOutputStream(DIR.resolve("strip.gif")))) {
            writer.setOutput(out);
            writer.prepareWriteSequence(null);
            int[] order={4,5,6,7,8,7,6,5,4,3,2,1,0,1,2,3};
            for(int i=0;i<order.length;i++) {
                int k=order[i];
                var img=frames[k];
                var type=ImageTypeSpecifier.createFromRenderedImage(img);
                var meta=writer.getDefaultImageMetadata(type,writer.getDefaultWriteParam());
                String format=meta.getNativeMetadataFormatName();
                var root=(IIOMetadataNode)meta.getAsTree(format);
                var control=(IIOMetadataNode)root.getElementsByTagName("GraphicControlExtension").item(0);
                control.setAttribute("delayTime",String.valueOf(k==0||k==8?75:k==4?48:15));
                control.setAttribute("disposalMethod","none");
                control.setAttribute("transparentColorFlag","FALSE");
                if(i==0) {
                    var extensions=new IIOMetadataNode("ApplicationExtensions");
                    var loop=new IIOMetadataNode("ApplicationExtension");
                    loop.setAttribute("applicationID","NETSCAPE");
                    loop.setAttribute("authenticationCode","2.0");
                    loop.setUserObject(new byte[]{1,0,0});
                    extensions.appendChild(loop);
                    root.appendChild(extensions);
                }
                meta.setFromTree(format,root);
                writer.writeToSequence(new IIOImage(img,null,meta),null);
            }
            writer.endWriteSequence();
        } finally {writer.dispose();}
    }

    @Override public void create() {
        try { drawSheets(); drawStrip(); }
        catch(IOException ex) {throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
