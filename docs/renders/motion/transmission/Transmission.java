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

public final class Transmission extends ApplicationAdapter {
    static final Path SRC=Path.of("display/build/transmission"), OUT=Path.of("docs/renders/motion/transmission");
    static final Color LIGHT=new Color(0xF2F6FF), MUTED=new Color(0xC3D2E4), CLASS=new Color(0xFFAC59);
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
        new Lwjgl3Application(new Transmission(),c);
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

    void compare() throws IOException {
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            var row=line.split("\t");
            String key=row[0];
            boolean belt=key.equals("belt");
            int cols=belt?2:4,cell=belt?936:468,step=belt?446:463;
            var sheet=new Sensors.Sheet(cell*cols,108+step*8/cols);
            sheet.label(row[1],40,70,48,LIGHT);
            String note=switch(key){
                case "gear" -> "8 teeth    /    4 × 4 bore";
                case "pulley" -> "20 px drum    /    4 × 4 bore";
                default -> "36 px between shafts";
            };
            center(sheet,note,1545,66,30,MUTED);
            for(int i=0;i<8;i++){
                int x=cell*(i%cols)+cell/2, y=98+step*(i/cols);
                if(i%cols==0)sheet.rule(y);
                var id=key+"_"+i;
                var art=belt?pic(id,14,14,103,88):pic(id,12,key.equals("gear")?39:66,31,100);
                if(art.getHeight()>step-67||art.getWidth()>cell-24)
                    throw new IllegalArgumentException(id+" size "+art.getWidth()+" × "+art.getHeight());
                sheet.place(art,x,y+(step-54)/2,cell-24,step-67);
                sheet.g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,32));
                int start=x-(sheet.g.getFontMetrics().stringWidth(row[i+2])+50)/2;
                sheet.label(""+(char)('A'+i),start,y+step-25,34,CLASS);
                sheet.label(row[i+2],start+50,y+step-25,32,LIGHT);
            }
            save(sheet,key);
        }
    }

    void profiles() throws IOException {
        var s=new Sensors.Sheet(1872,1650);
        for(int group=0;group<2;group++){
            int top=group*820;
            String key=group==0?"gear":"pulley";
            s.label(group==0?"Gears":"Pulleys",38,top+63,41,LIGHT);
            center(s,"Front and side",1650,top+60,29,MUTED);
            s.rule(top+86);
            for(int i=0;i<8;i++){
                String id=key+"_"+i;
                int x=234+468*(i%4),y=top+246+363*(i/4);
                var front=pic(id,10,0,0,100);
                var side=pic(id,10,100,0,0);
                int left=x-(front.getWidth()+22+side.getWidth())/2;
                s.place(front,left+front.getWidth()/2,y,300,300);
                s.place(side,left+front.getWidth()+22+side.getWidth()/2,y,136,300);
                center(s,""+(char)('A'+i),x,y+185,32,CLASS);
            }
        }
        save(s,"profiles");
    }

    final class Pair implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final EngineRenderer.DynamicEntity[] rotors=new EngineRenderer.DynamicEntity[2];
        final com.badlogic.gdx.graphics.OrthographicCamera camera;
        final boolean gears;
        final int half;
        Pair(String key,boolean mounted,int frame) {
            gears=key.equals("gear");
            half=gears?12:18;
            if(mounted)engine.add(new ComponentInstance(loader.model(key+"_stand"),new com.badlogic.gdx.math.Matrix4()));
            if(!gears)engine.add(new ComponentInstance(loader.model("wrap_"+frame),new com.badlogic.gdx.math.Matrix4()));
            for(int k=0;k<2;k++){
                rotors[k]=new EngineRenderer.DynamicEntity(loader.model(key+"_drive"+k));
                engine.addEntity(rotors[k]);
            }
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            var centre=mounted?new Vector3(0,17,-14):new Vector3(0,20,0);
            float scale=mounted?10:gears?12:10;
            camera=new com.badlogic.gdx.graphics.OrthographicCamera(960f/scale,720f/scale);
            if(mounted)camera.position.set(82,48,100);
            else camera.position.set(gears?9:19,gears?19:39,100);
            camera.position.add(centre);
            camera.lookAt(centre);
            camera.far=300;
            camera.update();
        }

        BufferedImage pose(int frame) {
            float turn=(float)(90*(1-Math.cos(frame*Math.PI/24)));
            for(int i=0;i<2;i++){
                // Right gear starts in a tooth gap. Both open-belt pulleys share a phase.
                float angle=gears && i==1?22.5f-turn:turn;
                rotors[i].pose.idt().translate(i==0?-half:half,20,0)
                    .rotate(Vector3.Z,angle).translate(0,-20,0);
            }
            engine.update(0);
            var bg=Sensors.BG;
            Gdx.gl.glClearColor(bg.getRed()/255f,bg.getGreen()/255f,bg.getBlue()/255f,1);
            Gdx.gl.glClear(com.badlogic.gdx.graphics.GL20.GL_COLOR_BUFFER_BIT |
                           com.badlogic.gdx.graphics.GL20.GL_DEPTH_BUFFER_BIT);
            engine.render(camera);
            var bytes=com.badlogic.gdx.utils.ScreenUtils.getFrameBufferPixels(0,0,960,720,true);
            var image=new BufferedImage(960,720,BufferedImage.TYPE_INT_RGB);
            int[] pixels=((java.awt.image.DataBufferInt)image.getRaster().getDataBuffer()).getData();
            for(int i=0,k=0;i<pixels.length;i++,k+=4)
                pixels[i]=((bytes[k]&255)<<16)|((bytes[k+1]&255)<<8)|(bytes[k+2]&255);
            return image;
        }
        public void close(){engine.dispose();}
    }

    void fit() throws IOException {
        var s=new Sensors.Sheet(1890,810);
        s.label("Square shaft A    /    Bearing C",42,70,43,LIGHT);
        center(s,"Drive assemblies",1610,66,31,MUTED);
        s.rule(100);
        for(int i=0;i<2;i++){
            int x=475+940*i;
            try(var stage=new Pair(i==0?"gear":"pulley",true,0)){
                var art=PartsStudy.trim(stage.pose(0));
                s.place(art,x,418,925,614);
            }
            center(s,i==0?"Gears B + C":"Pulleys A + C    /    Belt A",x,767,34,LIGHT);
        }
        save(s,"fit");
    }

    void motion() throws IOException {
        var frames=new BufferedImage[48];
        try(var gears=new Pair("gear",false,0)){
            for(int f=0;f<=24;f++){
                var s=new Sensors.Sheet(1480,520);
                center(s,"Gears B + C",365,50,30,LIGHT);
                center(s,"Pulleys A + C    /    Belt A",1105,50,30,LIGHT);
                try(var pulleys=new Pair("pulley",false,f)){
                    for(int i=0;i<2;i++){
                        var art=(i==0?gears:pulleys).pose(f).getSubimage(112,144,736,432);
                        PartsStudy.trim(art);
                        s.g.drawImage(art,2+740*i,70,null);
                    }
                }
                s.g.dispose();
                frames[f]=s.page;
                if(f>0&&f<24)frames[48-f]=s.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("drive.gif").toAbsolutePath().toString(),7);
    }

    @Override public void create(){
        try {compare(); profiles(); fit(); if(animate)motion();}
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
