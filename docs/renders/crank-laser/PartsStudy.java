package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.graphics.GL20;
import com.badlogic.gdx.graphics.OrthographicCamera;
import com.badlogic.gdx.math.Matrix4;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.utils.ScreenUtils;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.awt.image.IndexColorModel;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.*;
import javax.imageio.metadata.IIOMetadataNode;

public final class PartsStudy extends ApplicationAdapter {
    static final Path DIR=Path.of("docs/renders/crank-laser"), WORK=Path.of("display/build/crank-laser");
    static final Color BG=Sensors.BG, INK=Sensors.INK, GOLD=new Color(0xFFD46B);
    static final int W=960,H=720;
    static boolean animate;
    static boolean tiltOnly;
    static boolean dynamoOnly;
    final ModelLoader loader=new ModelLoader();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(WORK);
        tiltOnly=args.length>0 && args[0].equals("tilt");
        dynamoOnly=args.length>0 && args[0].startsWith("dynamo");
        animate=args.length==0||tiltOnly||dynamoOnly&&args[0].equals("dynamo");
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(W,H);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new PartsStudy(),config);
    }

    // Keep the camera fixed over the spindle. Moving geometry never changes the framing.
    final class Stage implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final OrthographicCamera cam;
        final ComponentInstance instance;
        final int scale;
        Stage(String id,int scale,int x,int y,int z) {
            this(id,scale,x,y,z,new Vector3(0,7,0));
        }
        Stage(String id,int scale,int x,int y,int z,Vector3 centre) {
            this.scale=scale;
            instance=new ComponentInstance(loader.model(id),new Matrix4());
            instance.anim.channel("spin",0,0,0);
            engine.add(instance);
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            cam=new OrthographicCamera((float)W/scale,(float)H/scale);
            cam.position.set(x,y,z).add(centre);
            cam.lookAt(centre);
            cam.far=300;
            cam.update();
        }
        BufferedImage frame(float turn) {
            instance.anim.set("spin",turn);
            engine.update(0);
            Gdx.gl.glClearColor(BG.getRed()/255f,BG.getGreen()/255f,BG.getBlue()/255f,1);
            Gdx.gl.glClear(GL20.GL_COLOR_BUFFER_BIT|GL20.GL_DEPTH_BUFFER_BIT);
            engine.render(cam);
            var bytes=ScreenUtils.getFrameBufferPixels(0,0,W,H,true);
            var image=new BufferedImage(W,H,BufferedImage.TYPE_INT_RGB);
            int[] pixels=((java.awt.image.DataBufferInt)image.getRaster().getDataBuffer()).getData();
            for(int i=0,k=0;i<pixels.length;i++,k+=4)
                pixels[i]=((bytes[k]&255)<<16)|((bytes[k+1]&255)<<8)|(bytes[k+2]&255);
            return image;
        }
        // Optical effect only. Project from the physical aperture along its normal.
        void beam(BufferedImage image,float y,float z) {
            var a=new Vector3(0,y,z);
            var b=new Vector3(0,y,z+14);
            if(!instance.movables.isEmpty()) {
                var pose=instance.movables.get(0).world;
                a.mul(pose);
                b.mul(pose);
            }
            var start=cam.project(a);
            var end=cam.project(b);
            float dx=end.x-start.x,dy=start.y-end.y;
            double length=Math.hypot(dx,dy);
            var g=image.createGraphics();
            g.translate(start.x,H-start.y);
            g.rotate(Math.atan2(dy,dx));
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
            for(int i=13;i>=0;i--) {
                float width=scale*(1+i*.22f);
                Color c=i==0?new Color(255,63,65):new Color(255,12,20,28-i*2);
                g.setPaint(new LinearGradientPaint(0,0,(float)length,0,new float[]{0,.58f,1},
                        new Color[]{i==0?new Color(255,229,219):c,c,new Color(255,20,25,0)}));
                g.fill(new java.awt.geom.Rectangle2D.Double(0,-width/2,length,width));
            }
            g.dispose();
        }
        public void close() {engine.dispose();}
    }

    static BufferedImage trim(BufferedImage img) {
        int w=img.getWidth(),h=img.getHeight();
        int l=w,r=-1,t=h,b=-1;
        for(int y=0;y<h;y++) for(int x=0;x<w;x++) if(img.getRGB(x,y)!=BG.getRGB()) {
            l=Math.min(l,x); r=Math.max(r,x); t=Math.min(t,y); b=Math.max(b,y);
        }
        if(l<=0||r>=w-1||t<=0||b>=h-1||l>r) throw new IllegalStateException("Frame clipped");
        return img.getSubimage(l,t,r-l+1,b-t+1);
    }

    static class Page extends Sensors.Sheet {
        static final int CELL=704, ROW=462;
        Page(String title,String subtitle) {
            super(2*CELL,103+4*ROW);
            label(title,44,64,40,INK);
            label(subtitle,1090,62,24,GOLD);
        }
        void part(int i,String name,BufferedImage img) {
            int left=i%2*CELL,top=96+i/2*ROW;
            if(i%2==0) rule(top);
            label(""+(char)('A'+i),left+45,top+48,30,GOLD);
            label(name,left+92,top+47,27,INK);
            var crop=trim(img);
            if(crop.getHeight()>ROW-65) System.out.println(name+" height "+crop.getHeight());
            place(crop,left+CELL/2,top+ROW/2+25,CELL-40,ROW-65);
        }
        @Override void write(String name) throws IOException {
            g.dispose();
            ImageIO.write(page,"png",DIR.resolve(name+".png").toFile());
        }
    }

    void studies() throws IOException {
        var labels=Files.readAllLines(WORK.resolve("labels.tsv"));
        var crank=new Page("Hand-crank generators","HANDLE   /   REST");
        var on=new Page("Lasers","BEAM   /   ON");
        var off=new Page("Lasers","LENS   /   OFF");
        for(int i=0;i<8;i++) {
            char letter=(char)('A'+i);
            try(var s=new Stage("crank_"+letter,17,30,115,100)) {
                crank.part(i,labels.get(i),s.frame(0));
            }
            var line=labels.get(i+8).split("\t");
            BufferedImage dark;
            try(var s=new Stage("laser_"+letter+"_off",17,45,80,100)) {
                dark=s.frame(0);
                off.part(i,line[0],dark);
            }
            try(var s=new Stage("laser_"+letter+"_on",17,45,80,100)) {
                var light=s.frame(0);
                Instruments.bloom(light,dark,17);
                s.beam(light,Float.parseFloat(line[1]),Float.parseFloat(line[2]));
                on.part(i,line[0],light);
            }
        }
        crank.write("crank");
        on.write("laser");
        off.write("laser-off");
    }

    void motion() throws IOException {
        int count=32;
        var frames=new BufferedImage[count];
        for(int k=0;k<count;k++) {
            var page=new Sensors.Sheet(848,1440);
            for(int row=1;row<4;row++) page.rule(row*360);
            page.g.dispose();
            frames[k]=page.page;
        }
        for(int i=0;i<8;i++) {
            try(var s=new Stage("crank_"+(char)('A'+i),10,24,135,100)) {
                for(int k=0;k<count;k++) {
                    var img=s.frame(-(float)k/count);
                    int left=W/2-210,top=H/2-198;
                    for(int y=0;y<H;y++) for(int x=0;x<W;x++) {
                        if((x<=left||x>=left+419||y<=top||y>=top+357)&&img.getRGB(x,y)!=BG.getRGB())
                            throw new IllegalStateException("Clipped pose "+i+" at frame "+k);
                    }
                    var g=frames[k].createGraphics();
                    g.drawImage(img.getSubimage(left,top,420,358),2+i%2*424,1+i/2*360,null);
                    g.setColor(GOLD);
                    g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,23));
                    g.drawString(""+(char)(65+i),i%2*424+22,i/2*360+42);
                    g.dispose();
                }
            }
        }
        writeLoop(frames,"crank.gif",6);
    }

    BufferedImage laserPose(Stage lit,Stage off,float degrees,boolean power) {
        var dark=off.frame(degrees);
        if(!power) return dark;
        var frame=lit.frame(degrees);
        Instruments.bloom(frame,dark,lit.scale);
        lit.beam(frame,11.5f,3.5f);
        return frame;
    }

    void tiltStudy() throws IOException {
        var page=new Sensors.Sheet(1520,1256);
        page.label("Laser E",48,65,40,INK);
        page.label("PIVOT MOUNT",1240,62,24,GOLD);
        page.rule(95);
        page.rule(672);
        String[] names={"Off","Level","Down 25°","Up 40°"};
        int[] angles={0,0,-25,40};
        try(var lit=new Stage("tilt_on",19,84,58,100);
            var dark=new Stage("tilt_off",19,84,58,100)) {
            for(int i=0;i<4;i++) {
                int x=i%2*760,y=95+i/2*577;
                page.label(names[i],x+51,y+49,28,INK);
                var img=laserPose(lit,dark,angles[i],i>0);
                page.place(trim(img),x+380,y+312,709,508);
            }
        }
        page.g.dispose();
        ImageIO.write(page.page,"png",DIR.resolve("tilt.png").toFile());
        if(!animate) return;
        var frames=new BufferedImage[64];
        try(var lit=new Stage("tilt_on",22,115,49,100);
            var dark=new Stage("tilt_off",22,115,49,100)) {
            for(int i=0;i<frames.length;i++) {
                double phase=2*Math.PI*i/frames.length;
                double wave=Math.sin(phase);
                float angle=(float)(32.5*wave+7.5*wave*wave);
                var pose=laserPose(lit,dark,angle,true);
                int left=48,top=24,w=864,h=650;
                for(int y=0;y<H;y++) for(int x=0;x<W;x++) {
                    if((x<=left||x>=left+w-1||y<=top||y>=top+h-1)&&pose.getRGB(x,y)!=BG.getRGB())
                        throw new IllegalStateException("Clipped at "+angle+" ("+x+","+y+")");
                }
                var img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
                var g=img.createGraphics();
                g.drawImage(pose,-left,-top,null);
                g.dispose();
                frames[i]=img;
            }
        }
        writeLoop(frames,"tilt.gif",6);
    }

    void dynamoStudy() throws IOException {
        var page=new Sensors.Sheet(1700,876);
        page.label("Hand-crank generator",51,65,40,INK);
        page.label("D     /     2 × 3",1435,64,28,GOLD);
        page.rule(96);
        page.label("Clear cover",51,150,29,INK);
        page.label("Inside the gearbox",930,150,29,INK);
        try(var s=new Stage("dynamo_D",18,25,93,100,new Vector3(3,11,0))) {
            page.place(trim(s.frame(0)),445,514,845,688);
        }
        try(var s=new Stage("dynamo_inside",20,14,184,100,new Vector3(0,8,0))) {
            page.place(trim(s.frame(0)),1280,514,760,688);
        }
        page.g.dispose();
        ImageIO.write(page.page,"png",DIR.resolve("dynamo.png").toFile());
        if(!animate) return;
        var frames=new BufferedImage[120];
        try(var s=new Stage("dynamo_D",12,22,104,100,new Vector3(3,16,-3))) {
            for(int i=0;i<frames.length;i++) {
                var pose=s.frame(-2f*i/frames.length);
                int w=640,h=720;
                var img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
                var g=img.createGraphics();
                g.drawImage(pose,(w-W)/2,0,null);
                g.dispose();
                if(trim(pose).getWidth()!=trim(img).getWidth()) throw new IllegalStateException("Crank cropped");
                frames[i]=img;
            }
        }
        writeLoop(frames,"dynamo.gif",5);
    }

    // Build one palette for the full turn so unmoving surfaces keep identical colours.
    static IndexColorModel palette(BufferedImage[] frames) throws IOException {
        int w=frames[0].getWidth()/2,h=frames[0].getHeight()/2;
        var sample=new BufferedImage(2*w,2*h,BufferedImage.TYPE_INT_RGB);
        var g=sample.createGraphics();
        for(int i=0;i<4;i++) g.drawImage(frames[i*frames.length/4],i%2*w,i/2*h,w,h,null);
        g.dispose();
        var bytes=new java.io.ByteArrayOutputStream();
        ImageIO.write(sample,"gif",bytes);
        return (IndexColorModel)ImageIO.read(new java.io.ByteArrayInputStream(bytes.toByteArray())).getColorModel();
    }

    static void writeLoop(BufferedImage[] frames,String name,int delay) throws IOException {
        var colors=palette(frames);
        var img=new BufferedImage(frames[0].getWidth(),frames[0].getHeight(),BufferedImage.TYPE_BYTE_INDEXED,colors);
        var cache=new java.util.HashMap<Integer,Byte>();
        var writer=ImageIO.getImageWritersByFormatName("gif").next();
        try(var out=ImageIO.createImageOutputStream(Files.newOutputStream(DIR.resolve(name)))) {
            writer.setOutput(out);
            writer.prepareWriteSequence(null);
            for(int i=0;i<frames.length;i++) {
                int[] rgb=((java.awt.image.DataBufferInt)frames[i].getRaster().getDataBuffer()).getData();
                byte[] idx=((java.awt.image.DataBufferByte)img.getRaster().getDataBuffer()).getData();
                for(int j=0;j<rgb.length;j++) {
                    idx[j]=cache.computeIfAbsent(rgb[j],v->((byte[])colors.getDataElements(v,null))[0]);
                }
                var type=new ImageTypeSpecifier(img);
                var meta=writer.getDefaultImageMetadata(type,writer.getDefaultWriteParam());
                String format=meta.getNativeMetadataFormatName();
                var root=(IIOMetadataNode)meta.getAsTree(format);
                var control=(IIOMetadataNode)root.getElementsByTagName("GraphicControlExtension").item(0);
                control.setAttribute("delayTime",Integer.toString(delay));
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
        try {
            if(!tiltOnly&&!dynamoOnly) {
                studies();
                if(animate) motion();
            }
            if(!dynamoOnly) tiltStudy();
            if(!tiltOnly) dynamoStudy();
        } catch(IOException ex) { throw new IllegalStateException(ex); }
        Gdx.app.exit();
    }
}
