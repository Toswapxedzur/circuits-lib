package com.minecart.display.render.engine;

import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.math.Vector3;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Compare the three accessories using the same offline renderer as the laser. */
public final class Crossing extends Catalog {
    static final Path ROOT=Path.of("docs/renders/crossing"), SRC=Path.of("display/build/crossing");
    final PartsStudy rig=new PartsStudy();

    public static void main(String[] args) throws IOException {
        CollectionPreview.writeSprites(SRC);
        var config=new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Crossing(),config);
    }

    static void save(BufferedImage image, String name) throws IOException {
        ImageIO.write(image,"png",ROOT.resolve(name+".png").toFile());
    }

    BufferedImage shot(String key, int i, int state, int scale, int yEye, int centre) {
        String id=key+"_"+(char)('A'+i)+"_";
        Vector3 mid=new Vector3(0,centre,0);
        try(var stage=rig.new Stage(id+state,scale,24,yEye,100,mid)) {
            var image=stage.frame(0);
            if(key.equals("signal") && state>=0) {
                try(var dark=rig.new Stage(id+"-1",scale,24,yEye,100,mid)) {
                    Instruments.bloom(image,dark.frame(0),scale);
                }
            }
            return image;
        }
    }

    static Sensors.Sheet layout(String[] row,String state,int step,boolean compact) {
        int cols=compact?4:2, cell=compact?400:764, head=compact?88:118;
        int width=cell*cols+60;
        var s=new Sensors.Sheet(width,head+step*(8/cols)+10);
        s.label(row[1],49,compact?60:79,compact?39:50,LIGHT);
        var ink=switch(state) {
            case "RED" -> new java.awt.Color(0xFF9488);
            case "AMBER" -> new java.awt.Color(0xFFD165);
            case "OFF" -> SOFT;
            default -> ACCENT;
        };
        label(s.g,state,width-505,compact?57:73,24,ink,true);
        label(s.g,row[2]+"    /    "+row[3],width-192,compact?57:73,25,SOFT,true);
        for(int i=0;i<8;i++) {
            int x=30+cell*(i%cols), y=head+step*(i/cols);
            if(i%cols==0) s.rule(y);
            int by=y+(compact?39:55);
            s.label(""+(char)('A'+i),x+23,by,compact?26:35,ACCENT);
            int w=s.label(row[4+i],x+(compact?64:80),by,compact?24:32,LIGHT);
            if(w>cell-90) throw new IllegalStateException("Wide label "+row[4+i]);
        }
        return s;
    }

    void stills(String[] row) throws IOException {
        String key=row[0];
        boolean signal=key.equals("signal"), bell=key.equals("bell");
        int scale=signal?16:18, eye=signal?53:bell?67:52;
        var parts=new BufferedImage[8];
        int h=0;
        for(int i=0;i<8;i++) {
            parts[i]=PartsStudy.trim(shot(key,i,0,scale,eye,signal?13:10));
            h=Math.max(h,parts[i].getHeight());
        }
        int step=h+112;
        var sheet=layout(row,signal?"RED":bell?"AT REST":"LOWERED",step,false);
        for(int i=0;i<8;i++)
            sheet.place(parts[i],412+i%2*764,118+i/2*step+76+h/2,720,h);
        sheet.g.dispose();
        save(sheet.page,key);
    }

    // Keep the board fixed throughout a comparison, even when the arm is up.
    static void place(BufferedImage page, BufferedImage frame, int i, int step) {
        var img=PartsStudy.trim(frame);
        int left=-(img.getRaster().getSampleModelTranslateX()+PartsStudy.W/2);
        int top=-(img.getRaster().getSampleModelTranslateY()+PartsStudy.H/2);
        int half=(step-60)/2;
        if(left<=-200||left+img.getWidth()>=200||top<=-half||top+img.getHeight()>=half)
            throw new IllegalStateException("Cropped "+i+" at "+left+" "+top+" "+img.getWidth()+" "+img.getHeight());
        var g=page.createGraphics();
        g.drawImage(img,230+i%4*400+left,88+i/4*step+52+half+top,null);
        g.dispose();
    }

    void motion(String[] row) throws IOException {
        String key=row[0];
        boolean signal=key.equals("signal"), gate=key.equals("gate");
        int step=signal?460:gate?460:364;
        String[] states=signal?new String[]{"OFF","RED","GREEN","AMBER"}:
                        gate?new String[]{"LIFT & LOWER"}:new String[]{"AT REST","STRIKE"};
        int count=gate?40:states.length;
        var pages=new BufferedImage[count];
        for(int j=0;j<count;j++) {
            var sheet=layout(row,states[j%states.length],step,true);
            sheet.g.dispose();
            pages[j]=sheet.page;
        }
        for(int i=0;i<8;i++) {
            if(gate) {
                try(var stage=rig.new Stage("gate_"+(char)('A'+i)+"_0",9,14,32,100,new Vector3(0,18,0))) {
                    for(int j=0;j<count;j++) {
                        double t=Math.clamp((Math.min(j,count-j)-3)/14.,0,1);
                        float turn=(float)(45*(1-Math.cos(Math.PI*t)));
                        place(pages[j],stage.frame(turn),i,step);
                    }
                }
            } else {
                for(int j=0;j<count;j++) {
                    int state=signal?new int[]{-1,0,2,1}[j]:j;
                    place(pages[j],shot(key,i,state,9,signal?29:23,signal?13:10),i,step);
                }
            }
        }
        if(gate) {
            for(int j=0;j<2;j++) {
                var pose=layout(row,j==0?"LOWERED":"RAISED",step,true);
                var img=pages[j*count/2];
                pose.g.drawImage(img.getSubimage(0,88,img.getWidth(),img.getHeight()-88),0,88,null);
                pose.g.dispose();
                save(pose.page,j==0?"gate-down":"gate-up");
            }
        } else for(int j=0;j<count;j++) {
            save(pages[j],key+"-"+states[j].toLowerCase(java.util.Locale.ROOT).replace(' ','-'));
        }
        PartsStudy.writeLoop(pages,ROOT.resolve(key+".gif").toAbsolutePath().toString(),
                             gate?8:signal?95:54);
    }

    // Share one sequence across the original example and the selected parts.
    void sequence(char signal, char gate, char bell, String name) throws IOException {
        var lights=new BufferedImage[3];
        var bells=new BufferedImage[2];
        for(int i=0;i<3;i++) lights[i]=shot("signal",signal-'A',i,10,45,16);
        for(int i=0;i<2;i++) bells[i]=shot("bell",bell-'A',i,10,45,16);
        String[] captions={"Traffic light   "+signal,"Barrier   "+gate,"Bell   "+bell};
        if(name.equals("selected")) {
            var trio=new Sensors.Sheet(2250,655);
            trio.rule(102);
            for(int i=0;i<3;i++) {
                int x=375+i*750;
                label(trio.g,captions[i],x,70,38,LIGHT,true);
                var image=switch(i) {
                    case 0 -> shot("signal",signal-'A',0,17,53,12);
                    case 1 -> shot("gate",gate-'A',0,17,53,10);
                    default -> shot("bell",bell-'A',0,17,53,10);
                };
                trio.place(PartsStudy.trim(image),x,372,708,512);
            }
            trio.g.dispose();
            save(trio.page,name);
        }
        var frames=new BufferedImage[72];
        try(var arm=rig.new Stage("gate_"+gate+"_0",10,24,45,100,new Vector3(0,16,0))) {
            for(int j=0;j<frames.length;j++) {
                int light=j<15 || j>=69?2:j<25?1:0;
                boolean ringing=j>=25 && j<45;
                double travel=Math.clamp(Math.max((44-j)/14.,(j-54)/14.),0,1);
                float a=(float)(45*(1-Math.cos(Math.PI*travel)));
                var sheet=new Sensors.Sheet(1284,520);
                var shots=new BufferedImage[]{lights[light],arm.frame(a),bells[ringing && j%4<2?1:0]};
                for(int i=0;i<3;i++) {
                    int x=214+i*428;
                    var crop=PartsStudy.trim(shots[i]);
                    int dx=-crop.getRaster().getSampleModelTranslateX()-PartsStudy.W/2;
                    int dy=-crop.getRaster().getSampleModelTranslateY()-PartsStudy.H/2;
                    if(dx<=-214 || dx+crop.getWidth()>=214 || dy<=-232 || dy+crop.getHeight()>=223)
                        throw new IllegalStateException("Clipped example "+i);
                    sheet.g.drawImage(crop,x+dx,232+dy,null);
                    label(sheet.g,captions[i],x,484,25,LIGHT,true);
                }
                sheet.g.dispose();
                frames[j]=sheet.page;
            }
        }
        PartsStudy.writeLoop(frames,ROOT.resolve(name+".gif").toAbsolutePath().toString(),10);
    }

    @Override public void create() {
        try {
            var lines=Files.readAllLines(SRC.resolve("index.tsv"));
            for(String line:lines) {
                String[] row=line.split("\t");
                stills(row);
                motion(row);
            }
            if(lines.size()==3) {
                sequence('F','A','E',"crossing");
                sequence('G','H','C',"selected");
            }
        } catch(IOException ex) {
            throw new IllegalStateException(ex);
        }
        Gdx.app.exit();
    }
}
