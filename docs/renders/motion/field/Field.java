package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

public final class Field extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/field"), OUT=Path.of("docs/renders/motion/field");
    static final Color LIGHT=new Color(0xF2F6FF), MUTED=new Color(0xC3D2E4), TEAL=new Color(0x6AEBDB), ORANGE=new Color(0xFFB55C);
    final ModelLoader loader=new ModelLoader();

    static boolean animate;

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        animate=args.length==0;
        var c=new Lwjgl3ApplicationConfiguration();
        c.setInitialVisible(false);
        c.disableAudio(true);
        c.setWindowedMode(960,720);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Field(),c);
    }

    static void save(Sensors.Sheet s,String id) throws IOException {
        s.g.dispose();
        ImageIO.write(s.page,"png",OUT.resolve(id+".png").toFile());
    }

    static void center(Sensors.Sheet s,String value,int x,int y,int size,Color ink) {
        s.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,size));
        s.label(value,x-s.g.getFontMetrics().stringWidth(value)/2,y,size,ink);
    }

    BufferedImage pic(String id,int scale,int x,int y,int z) {
        return Artwork.capture(loader.model(id),scale,Sensors.BG,x,y,z,new ComponentEntity(),true);
    }


    void compare(String[] row) throws IOException {
        String key=row[0];
        boolean servo=key.equals("compact")||key.equals("torque");
        int cell=526, height=key.equals("wind")?564:servo?508:key.equals("rangefinder")?478:438;
        int elevation=switch(key) {
            case "rangefinder" -> 69;
            case "pressure" -> 104;
            case "wind" -> 73;
            default -> 90;
        };
        var sheet=new Sensors.Sheet(cell*4,112+height*2);
        sheet.label(row[1],40,70,48,LIGHT);
        center(sheet,row[2],1760,66,30,MUTED);
        for(int i=0;i<8;i++){
            int x=cell*(i%4)+cell/2, y=98+height*(i/4);
            if(i%4==0)sheet.rule(y);
            var art=pic(key+"_"+i,12,36,elevation,100);
            if(art.getHeight()>height-69)
                throw new IllegalArgumentException(key+i+" height "+art.getHeight());
            sheet.place(art,x,y+(height-50)/2,cell-14,height-69);
            sheet.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,31));
            int start=x-(sheet.g.getFontMetrics().stringWidth(row[i+3])+46)/2;
            sheet.label(""+(char)('A'+i),start,y+height-24,33,servo?ORANGE:TEAL);
            sheet.label(row[i+3],start+46,y+height-24,31,LIGHT);
        }
        save(sheet,key);
    }

    final class Stage implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final EngineRenderer.DynamicEntity rotor;
        final com.badlogic.gdx.graphics.OrthographicCamera camera;
        final Vector3 pin,axis;
        Stage(String id, String pivot) {
            var coords=pivot.split(",");
            pin=new Vector3(Float.parseFloat(coords[0]),Float.parseFloat(coords[1]),Float.parseFloat(coords[2]));
            axis=coords[3].equals("Y")?Vector3.Y:Vector3.Z;
            var centre=new Vector3(0,11,0);
            var base=new ComponentInstance(loader.model(id+"base"),new com.badlogic.gdx.math.Matrix4());
            rotor=new EngineRenderer.DynamicEntity(loader.model(id+"rotor"));
            engine.add(base);
            engine.addEntity(rotor);
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            camera=new com.badlogic.gdx.graphics.OrthographicCamera(960f/6,720f/6);
            camera.position.set(36,85,100).add(centre);
            camera.lookAt(centre);
            camera.far=300;
            camera.update();
        }

        BufferedImage frame(float angle) {
            rotor.pose.idt().translate(pin).rotate(axis,angle).translate(-pin.x,-pin.y,-pin.z);
            engine.update(0);
            var bg=Sensors.BG;
            Gdx.gl.glClearColor(bg.getRed()/255f,bg.getGreen()/255f,bg.getBlue()/255f,1);
            Gdx.gl.glClear(com.badlogic.gdx.graphics.GL20.GL_COLOR_BUFFER_BIT |
                           com.badlogic.gdx.graphics.GL20.GL_DEPTH_BUFFER_BIT);
            engine.render(camera);
            var bytes=com.badlogic.gdx.utils.ScreenUtils.getFrameBufferPixels(354,210,252,300,true);
            var image=new BufferedImage(252,300,BufferedImage.TYPE_INT_RGB);
            int[] pixels=((java.awt.image.DataBufferInt)image.getRaster().getDataBuffer()).getData();
            for(int i=0,k=0;i<pixels.length;i++,k+=4)
                pixels[i]=((bytes[k]&255)<<16)|((bytes[k+1]&255)<<8)|(bytes[k+2]&255);
            PartsStudy.trim(image);
            return image;
        }
        public void close(){engine.dispose();}
    }


    void motion(String id, String[]... groups) throws IOException {
        boolean wind=id.equals("anemometers");
        int section=716;
        var pages=new Sensors.Sheet[36];
        var frames=new BufferedImage[pages.length];
        for(int i=0;i<pages.length;i++){
            pages[i]=new Sensors.Sheet(1080,section*groups.length);
            frames[i]=pages[i].page;
        }
        for(int g=0;g<groups.length;g++){
            var row=groups[g];
            int top=g*section;
            for(var sheet:pages) {
                sheet.label(row[1],26,top+37,28,LIGHT);
                center(sheet,wind?"One revolution":"Quarter turn",910,top+36,22,MUTED);
                sheet.rule(top+49);
            }
            for(int i=0;i<8;i++) {
                try(var stage=new Stage(row[0]+"_"+i,row[11+i])){
                    for(int f=0;f<pages.length;f++) {
                        double phase=2*Math.PI*f/pages.length;
                        float angle=wind?360f*f/pages.length:(float)(45*(1-Math.cos(phase)));
                        var sheet=pages[f];
                        int x=135+270*(i%4), y=top+202+330*(i/4);
                        sheet.place(stage.frame(angle),x,y,252,300);
                        center(sheet,""+(char)('A'+i),x,y+170,23,wind?TEAL:ORANGE);
                    }
                }
            }
        }
        for(var sheet:pages)sheet.g.dispose();
        PartsStudy.writeLoop(frames,OUT.resolve(id+".gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {
            var rows=Files.readAllLines(SRC.resolve("index.tsv"));
            var groups=new java.util.HashMap<String,String[]>();
            for(var line:rows) {
                var row=line.split("\t");
                compare(row);
                groups.put(row[0],row);
            }
            if(animate) {
                motion("anemometers",groups.get("wind"));
                motion("servos",groups.get("compact"),groups.get("torque"));
            }
        } catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
