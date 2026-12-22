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

    static boolean animate,selected;

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        selected=args.length>0 && args[0].equals("selected");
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

    BufferedImage sizePic(String key,int option,int size,int scale) {
        String id=key+"_"+option+(size==1?"":"_s"+size);
        return switch(key) {
            case "gear" -> pic(id,scale,28,20,100);
            case "pulley" -> pic(id,scale,53,29,100);
            default -> pic(id,scale,12,99,96);
        };
    }

    void sizes() throws IOException {
        var all=new Sensors.Sheet(2052,1542);
        all.label("One pixel scale across three sizes",42,74,47,LIGHT);
        center(all,"4 × 4 shaft",1840,71,32,CLASS);
        int[] starts={100,697,1136}, choices={2,2,5}, xs={290,914,1660};
        int row=0;
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))){
            String[] fields=line.split("\t");
            String key=fields[0];
            int option=choices[row], top=starts[row];
            boolean gear=row==0,belt=row==2;
            int scale=gear?7:belt?4:8;
            int height=gear?610:belt?284:510;
            var s=new Sensors.Sheet(2480,112+4*height);
            String[] labels=gear?new String[]{"8 teeth","16 teeth","24 teeth"}:
                            belt?new String[]{"3 studs","4 studs","5 studs"}:
                            new String[]{"20 px","32 px","44 px"};
            String measure=gear?"Tooth count":"Drum width across flats";
            s.label(fields[1],42,69,46,LIGHT);
            if(belt)center(s,"Drum size and shaft spacing     /     20 px at 3 studs     ·     32 px at 4 studs     ·     44 px at 5 studs",1560,66,32,MUTED);
            else center(s,measure+"    /    "+String.join("    ·    ",labels),1825,66,32,MUTED);
            all.rule(top);
            all.label(fields[1]+"    "+(char)('A'+option),42,top+49,33,CLASS);
            for(int size=1;size<=3;size++){
                int x=xs[size-1], y=top+(gear?310:belt?192:224);
                var art=sizePic(key,option,size,6);
                all.place(art,x,y,726,gear?474:belt?300:338);
                String label=belt?labels[size-1]+" apart":labels[size-1];
                center(all,label,x,top+(gear?571:belt?375:414),32,LIGHT);
            }
            for(int v=0;v<8;v++){
                int x=1240*(v%2), y=100+(v/2)*height;
                if(v%2==0)s.rule(y);
                s.label(""+(char)('A'+v),x+37,y+43,32,CLASS);
                s.label(fields[v+2],x+85,y+43,30,LIGHT);
                int[] centres=belt?new int[]{192,558,995}:new int[]{160,481,936};
                for(int size=1;size<=3;size++) {
                    var art=sizePic(key,v,size,scale);
                    s.place(art,x+centres[size-1],y+(height+40)/2,580,height-55);
                }
            }
            save(s,key+"-sizes");
            row++;
        }
        save(all,"sizes");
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

    class Stage implements AutoCloseable {
        final EngineRenderer engine=new EngineRenderer();
        final com.badlogic.gdx.graphics.OrthographicCamera camera=new com.badlogic.gdx.graphics.OrthographicCamera();
        void setup(float scale,Vector3 centre,int x,int y,int z){
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            camera.viewportWidth=960f/scale;
            camera.viewportHeight=720f/scale;
            camera.position.set(x,y,z).add(centre);
            camera.lookAt(centre);
            camera.far=300;
            camera.update();
        }

        BufferedImage capture(){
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

    final class Pair extends Stage {
        final EngineRenderer.DynamicEntity[] rotors=new EngineRenderer.DynamicEntity[2];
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
            if(mounted)setup(10,new Vector3(0,17,-14),82,48,100);
            else setup(gears?12:10,new Vector3(0,20,0),gears?9:19,gears?19:39,100);
        }

        BufferedImage pose(int frame) {
            float turn=(float)(90*(1-Math.cos(frame*Math.PI/24)));
            for(int i=0;i<2;i++){
                // Right gear starts in a tooth gap. Both open-belt pulleys share a phase.
                float angle=gears && i==1?22.5f-turn:turn;
                rotors[i].pose.idt().translate(i==0?-half:half,20,0)
                    .rotate(Vector3.Z,angle).translate(0,-20,0);
            }
            return capture();
        }
    }

    void ratios() throws IOException {
        var frames=new BufferedImage[72];
        try(var stage=new Stage()){
            String[] ids={"gear_1","gear_2_s2","gear_4_s3"};
            int[] xs={-60,-24,36};
            var rotors=new EngineRenderer.DynamicEntity[3];
            for(int i=0;i<3;i++){
                rotors[i]=new EngineRenderer.DynamicEntity(loader.model(ids[i]));
                stage.engine.addEntity(rotors[i]);
            }
            stage.setup(6,new Vector3(0,20,0),5,14,100);
            for(int f=0;f<=36;f++){
                float input=(float)(180*(1-Math.cos(f*Math.PI/36)));
                float[] angles={input,11.25f-input/2,input/3};
                var s=new Sensors.Sheet(960,530);
                for(int i=0;i<3;i++){
                    rotors[i].pose.idt().translate(xs[i],20,0).rotate(Vector3.Z,angles[i]).translate(0,-20,0);
                    center(s,(8+8*i)+" teeth",480+xs[i]*6,46,25,LIGHT);
                }
                var art=stage.capture().getSubimage(0,130,960,460);
                PartsStudy.trim(art);
                s.g.drawImage(art,0,60,null);
                s.g.dispose();
                frames[f]=s.page;
                if(f>0&&f<36)frames[72-f]=s.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("ratios.gif").toAbsolutePath().toString(),6);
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

    final class ChosenPair extends Stage {
        final EngineRenderer.DynamicEntity[] moving=new EngineRenderer.DynamicEntity[2];
        final boolean gear;
        ChosenPair(boolean gear,int frame){
            this.gear=gear;
            if(!gear){
                String id=frame==0?"rubber_36":"wrap_selected_"+frame;
                engine.add(new ComponentInstance(loader.model(id),new com.badlogic.gdx.math.Matrix4()));
            }
            for(int i=0;i<2;i++){
                String id=gear?(i==0?"spoke_16":"spoke_24"):"drum_36";
                moving[i]=new EngineRenderer.DynamicEntity(loader.model(id));
                engine.addEntity(moving[i]);
            }
            if(gear)setup(5,new Vector3(0,20,0),10,12,100);
            else setup(6,new Vector3(0,20,0),18,48,100);
        }

        BufferedImage pose(int frame) {
            float turn=(float)(90*(1-Math.cos(frame*Math.PI/24)));
            for(int i=0;i<2;i++){
                float x=gear?60*i-36:60*i-30;
                float angle=gear && i==1?7.5f-turn*2/3:turn;
                moving[i].pose.idt().translate(x,20,0).rotate(Vector3.Z,angle).translate(0,-20,0);
            }
            var art=capture().getSubimage(140,158,680,404);
            PartsStudy.trim(art);
            return art;
        }
    }

    void selectedMotion() throws IOException {
        var frames=new BufferedImage[48];
        try(var gears=new ChosenPair(true,0)){
            for(int f=0;f<=24;f++){
                var s=new Sensors.Sheet(1400,488);
                center(s,"16 and 24 teeth",350,45,30,LIGHT);
                center(s,"36 px drums    /    238 px belt",1050,45,30,LIGHT);
                try(var pair=new ChosenPair(false,f)){
                    s.g.drawImage(gears.pose(f),10,66,null);
                    s.g.drawImage(pair.pose(f),710,66,null);
                }
                s.g.dispose();
                frames[f]=s.page;
                if(f>0&&f<24)frames[48-f]=s.page;
            }
        }
        PartsStudy.writeLoop(frames,OUT.resolve("selected.gif").toAbsolutePath().toString(),7);
    }

    void choices() throws IOException {
        var gears=new Sensors.Sheet(2290,852);
        var loops=new Sensors.Sheet(2290,1142);
        gears.label("Eight-spoke gears",45,71,48,LIGHT);
        center(gears,"E    /    4 × 4 square bore",1960,67,32,CLASS);
        gears.rule(104);
        loops.label("Double-flange pulleys",45,71,48,LIGHT);
        center(loops,"A    /    Drum diameter",1960,67,32,CLASS);
        loops.rule(104);
        loops.label("Flat rubber belts",45,733,48,LIGHT);
        center(loops,"A    /    Resting length and shaft spacing",1840,728,32,CLASS);
        loops.rule(763);
        int[] gx={160,460,835,1320,1930};
        int[] px={170,493,872,1367,1960};
        int i=0;
        for(String line:Files.readAllLines(SRC.resolve("index.tsv"))) {
            var parts=line.split("\t");
            int n=Integer.parseInt(parts[0]), d=Integer.parseInt(parts[1]);
            int pitch=12*Integer.parseInt(parts[2]);
            var gear=pic("spoke_"+n,5,18,15,100);
            gears.place(gear,gx[i],445,640,652);
            center(gears,n+" teeth",gx[i],806,37,LIGHT);
            var drum=pic("drum_"+d,7,48,27,100);
            loops.place(drum,px[i],355,540,500);
            center(loops,d+" px",px[i],637,37,LIGHT);
            try(var stage=new Stage()){
                for(int sign:new int[]{-1,1})
                    stage.engine.add(new ComponentInstance(loader.model("drum_"+d),
                            new com.badlogic.gdx.math.Matrix4().translate(sign*pitch/2f,0,0)));
                stage.engine.add(new ComponentInstance(loader.model("rubber_"+d),new com.badlogic.gdx.math.Matrix4()));
                stage.setup(4,new Vector3(0,20,0),17,42,100);
                var fitted=PartsStudy.trim(stage.capture());
                loops.place(fitted,px[i],924,644,304);
            }
            center(loops,parts[3]+" px  ·  "+parts[2]+" studs",px[i],1100,29,LIGHT);
            i++;
        }
        save(gears,"selected-gears");
        save(loops,"selected-belts");
    }

    @Override public void create(){
        try {
            if(selected){choices(); selectedMotion();}
            else {compare(); profiles(); fit(); sizes(); if(animate){motion(); ratios();}}
        }
        catch(IOException ex){throw new IllegalStateException(ex);}
        Gdx.app.exit();
    }
}
