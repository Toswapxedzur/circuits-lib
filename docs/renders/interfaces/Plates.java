import javax.imageio.ImageIO;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.nio.file.Path;
import java.util.List;

class Plates {
    static final Path dir=Path.of("display/build/interfaces"), out=Path.of("docs/renders/interfaces");
    static final Color ink=new Color(0xf5f8ff),light=new Color(0xc5d5e7),rule=new Color(0x52647d),
        teal=new Color(0x85e6d2),gold=new Color(0xffc272),navy=new Color(0x303c50);
    record Cell(String key,String title,String rear,String front) {}
    static Cell c(String key,String title,String rear,String front){return new Cell(key,title,rear,front);}
    static void label(Graphics2D g,String s,int x,int y,int size,Color color,int max,boolean mid){
        do g.setFont(new Font("SansSerif",Font.BOLD,size--));while(g.getFontMetrics().stringWidth(s)>max);
        if(size<17)throw new IllegalArgumentException(s);
        g.setColor(color);
        g.drawString(s,x-(mid?g.getFontMetrics().stringWidth(s)/2:0),y);
    }
    static void sheet(String file,String title,String right,int cols,List<Cell> cells)throws Exception{
        int n=cells.size()/cols, w=1680,h=162+n*403,pad=46,dx=(w-2*pad)/cols;
        var page=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        var g=page.createGraphics();
        g.setColor(navy);g.fillRect(0,0,w,h);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        label(g,"CIRCUITSLIB    /    PHYSICS",pad,48,25,teal,540,false);
        label(g,title,pad,112,55,ink,984,false);
        label(g,right,w-327,106,26,gold,550,true);
        int i=0;
        for(Cell a:cells){
            int x=pad+(i%cols)*dx+dx/2,y=145+(i/cols)*403;
            g.setColor(rule);g.fillRect(x-dx/2,y,dx-16,2);
            var im=ImageIO.read(dir.resolve(a.key()+".png").toFile());
            double scale=Math.min((dx-50.)/im.getWidth(),235./im.getHeight());
            int ww=(int)(scale*im.getWidth()),hh=(int)(scale*im.getHeight());
            g.drawImage(im,x-ww/2,y+137-hh/2,ww,hh,null);
            label(g,a.title(),x,y+299,32,ink,dx-22,true);
            label(g,a.rear(),x,y+340,24,light,dx-24,true);
            label(g,a.front(),x,y+375,24,teal,dx-24,true);
            i++;
        }
        g.dispose();
        ImageIO.write(page,"png",out.resolve(file+".png").toFile());
    }
    public static void main(String...args)throws Exception{
        sheet("controls","Controls and connections","Rows read left to right",3,List.of(
            c("73","Program board","Rear     OUT1   CLK   ·   DATA   OUT2","Front     V+   IN1   IN2   IN3   GND"),
            c("31","Motor driver","Rear     M1     M2","Front     V+   CMD   GND"),
            c("39","Linear actuator","Reverse the pair to retract","M1     M2"),
            c("5","Clutch","Power to engage","Coil A     Coil B"),
            c("shaft2","Disc brake","Power to brake","Coil A     Coil B"),
            c("48","Rail turntable","Reverse the pair to turn back","Motor A     Motor B"),
            c("f4","Compact servo","4 × 4 square socket","V+     Angle     GND"),
            c("f5","Heavy servo","4 × 4 square socket","V+     Angle     GND"),
            c("32","Shaft encoder","Rear     V+     GND","Front     A     B")));
        sheet("supports","What carries the load","All drive shafts removed",4,List.of(
            c("support_carrier","Pillar bearing","Captive journal","6 × 6 post socket"),
            c("support_hub","Wheel hub","Rear face locked","One pillar"),
            c("support_road","Road wheel","Hub H on journal","One pillar"),
            c("support_bogie","Train bogie","Four captive hubs","Chassis post above"),
            c("support_gear","Gear","Eight teeth shown","One pillar"),
            c("support_pulley","Pulley","36 px drum","One pillar per pulley"),
            c("support_flywheel","Flywheel","Raised clear of base","One pillar"),
            c("support_crank","Crank arm","Rod attaches to pin","One pillar"),
            c("support_coupling","Coupling","Two shaft seats","One pillar"),
            c("support_universal","Universal joint","Independent yokes","Two pillars"),
            c("support_worm","Worm screw","Supported at both ends","Two pillars"),
            c("support_adapter","Motor adapter","2 × 2 to 4 × 4","One pillar")));
        sheet("mounts","Mounting details","Fixed supports and moving parts",3,List.of(
            c("throw","Turnout","Coil below the approach","Motor on a separate shelf"),
            c("incline","Incline","Extended trestle feet","Both pads carry the track"),
            c("counter","Axle counter","36 px track insert","V+     Pulse     GND"),
            c("fitted14","Rotating platform D","Four structural posts","Central drive removed"),
            c("saddle","Rack saddle","Captured lower flange","Slides along X"),
            c("drawbar","Magnetic coupler","Retained pivot","Passive magnet"),
            c("fitted_ball","Ball joint","Upper post socket","Board-mounted shoe"),
            c("clip","Magnet clip","Insulated cheeks","Pillar below"),
            c("shelf","Motor shelf","Two mounting studs","Pillar socket below")));
        sheet("circuits","Circuit connections","Rows read left to right",3,List.of(
            c("s20","RGB LED","Rear     Red −     Blue −","Front     Common +     Green −"),
            c("e20","Signal generator","Rear     V+     GND","Front     Output     Reference"),
            c("s23","Digit display","Top     V+   Enable   GND","Sides     8 / 4     then     2 / 1"),
            c("s52","Jumper pair","Two independent leads","Four underside sockets"),
            c("s53","Audio cable","Return and signal","Two underside sockets"),
            c("s54","Metal wire","Shared node","Two underside sockets"),
            c("f0","Light colour","Rear     V+     GND","Front     Red   Green   Blue"),
            c("33","Line sensor","Rear     V+     GND","Front     Left   Centre   Right"),
            c("35","Inertial sensor","Rear     V+     GND","Front     Clock     Data")));
    }
}
