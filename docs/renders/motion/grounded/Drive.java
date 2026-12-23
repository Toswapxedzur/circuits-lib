import java.awt.*;
import java.awt.image.BufferedImage;
import java.nio.file.*;
import javax.imageio.*;
import javax.imageio.metadata.IIOMetadataNode;
import static java.lang.Math.*;

/**
 * From repository root, JDK 21: java -Djava.awt.headless=true docs/renders/motion/grounded/Drive.java
 * Diagram pixels before enlargement. The treads and trailing fork follow the
 * road wheel in motion/README.md and swivel caster in automation/caster.py.
 */
class Drive {
    static final Path OUT=Path.of("docs/renders/motion/grounded");
    static final int SCALE=4, W=300, H=132, FPS=20, SECONDS=3;
    static final int BG=0x303c50, MINT=0x83e8d2, WHITE=0xf6f9ff, STEEL=0xaabed2;
    static final int HALF=15, REAR=20, TRAIL=5;
    record Pose(double x,double y,double angle) {}
    record Run(String title,int left,int right,int x,int y) {
        double v(){return (left+right)/2.;}
        double omega(){return (left-right)/(2.*HALF);}
        // Local forward is up. Positive angles turn clockwise. Offset is right of the axle centre.
        Pose pose(double t,int offset){
            double a=omega()*t;
            if(omega()==0)return new Pose(x+offset,y-v()*t,0);
            double radius=v()/omega();
            return new Pose(x+radius+(offset-radius)*cos(a),y+(offset-radius)*sin(a),a);
        }
        double fork(){
            // Zero sideways velocity at the rolling contact, in steady state with nonzero trail.
            double u=-REAR*omega();
            return atan2(u,v())-asin(TRAIL*omega()/hypot(u,v()));
        }
    }
    static final Run[] RUNS={
        new Run("Straight",16,16,50,95),
        new Run("Bend",24,8,134,92),
        new Run("Pivot",16,-16,250,77)
    };
    static void rect(Graphics2D g,int rgb,int x,int y,int w,int h){
        g.setColor(new Color(rgb));g.fillRect(x,y,w,h);
    }
    static void tyre(Graphics2D g,int x,double travel){
        rect(g,0x111827,x-4,-9,8,18);
        rect(g,0x313b49,x-3,-8,6,16);
        rect(g,0x526179,x-3,-8,2,15);
        for(int i=-8;i<8;i++){
            int p=floorMod(i+(int)round(travel),5);
            if(p<2)rect(g,p==0?0x758498:0x49586b,x-3,i,6,1);
            if(p==4)rect(g,0x1b2331,x-3,i,6,1);
        }
    }
    static void caster(Graphics2D g,double fork){
        var a=(Graphics2D)g.create();
        a.translate(0,REAR);a.rotate(fork);
        rect(a,0x101727,-2,TRAIL-4,4,8);
        rect(a,0x586576,-1,TRAIL-3,2,6);
        for(int x:new int[]{-4,2}){
            rect(a,0x7d91a6,x,0,2,TRAIL+2);
            rect(a,0xc7d5df,x,0,1,TRAIL+1);
        }
        rect(a,0xeb852a,-4,-2,8,4);
        rect(a,0xffbe64,-4,-2,7,1);
        rect(a,WHITE,-1,-1,2,2);
        a.dispose();
    }
    static void car(Graphics2D canvas,Run run,double t){
        var g=(Graphics2D)canvas.create();
        var p=run.pose(t,0);
        g.translate(p.x,p.y);g.rotate(p.angle);
        rect(g,0x243146,-9,-9,21,27);
        for(int x:new int[]{-17,13})rect(g,0x243146,x,-7,8,18);
        rect(g,STEEL,-15,-2,30,4);
        rect(g,0x185696,-5,11,10,11);
        rect(g,0x55a5e8,-5,11,2,10);
        caster(g,run.fork());
        rect(g,0x163a6c,-10,-11,20,27);
        rect(g,0x2776c1,-10,-11,19,25);
        rect(g,0x4695d5,-10,-9,2,23);
        rect(g,0x205598,7,6,2,8);
        rect(g,0x6ebcf3,-10,-11,19,2);
        for(int s:new int[]{-1,1}){
            int x=s<0?-10:1;
            rect(g,0xbb521d,x,-5,9,11);
            rect(g,0xf98b29,x,-5,9,9);
            rect(g,0xffc769,x,-5,9,2);
            rect(g,STEEL,x+2,-3,5,6);
            rect(g,WHITE,x+2,-3,5,1);
            rect(g,0x71849d,x+2,1,5,2);
            rect(g,0xcbd9e6,x+2,-2,2,3);
            tyre(g,s*HALF,t*(s<0?run.left:run.right));
        }
        rect(g,0x573f8a,-7,7,14,6);
        rect(g,0x9674d9,-7,7,14,5);
        for(int i=-3;i<4;i+=2)rect(g,0xffca85,i,7,1,5);
        rect(g,0x272a42,-3,8,7,3);
        rect(g,0x46495f,-3,8,5,1);
        rect(g,MINT,4,8,2,2);
        rect(g,0x2776c1,-5,-11,10,2);
        for(int i=0;i<4;i++)rect(g,WHITE,-1-i,-11+i,2*i+2,1);
        rect(g,WHITE,-2,-8,4,2);
        g.dispose();
    }
    static void route(Graphics2D g,Run run,double t){
        if(run.v()==0){
            // The tread paths fall under the body. Indicate rotation beyond the caster.
            for(int side:new int[]{-1,1}){
                for(int i=1;i<17;i++){
                    double a=i*PI/18;
                    int x=run.x+(int)round(side*32*cos(a));
                    int y=run.y+(int)round(side*32*sin(a));
                    rect(g,a<run.omega()*t?MINT:0x7991a9,x-1,y-1,2,2);
                }
                for(int i=0;i<5;i++)
                    rect(g,MINT,run.x-side*(2-i)-(side<0?1:0),run.y+32*side-i,1,2*i+1);
            }
            return;
        }
        for(int s:new int[]{-1,1}){
            int speed=s<0?run.left:run.right;
            for(int j=0;j<SECONDS*abs(speed)+8;j+=5){
                double at=(double)j/abs(speed);
                var p=run.pose(min(at,SECONDS),s*HALF);
                double tail=max(0,at-SECONDS)*speed;
                p=new Pose(p.x+tail*sin(p.angle),p.y-tail*cos(p.angle),p.angle);
                rect(g,at<t?MINT:0x7991a9,(int)round(p.x)-1,(int)round(p.y)-1,2,2);
            }
            var p=run.pose(SECONDS,s*HALF);
            var a=(Graphics2D)g.create();
            a.translate(p.x,p.y);a.rotate(p.angle+(speed<0?PI:0));a.translate(0,-11);
            for(int i=0;i<4;i++)rect(a,MINT,-i,-3+i,2*i+1,1);
            a.dispose();
        }
    }
    static void text(Graphics2D g,String msg,int x,int y,int color,int size){
        g.setFont(new Font("SansSerif",Font.BOLD,size));
        g.setColor(new Color(color));
        g.drawString(msg,x*SCALE-g.getFontMetrics().stringWidth(msg)/2,y*SCALE);
    }
    static BufferedImage frame(double t){
        var art=new BufferedImage(W,H,BufferedImage.TYPE_INT_RGB);
        var g=art.createGraphics();
        rect(g,BG,0,0,W,H);
        for(var run:RUNS){route(g,run,t);car(g,run,t);}
        g.dispose();
        var image=new BufferedImage(W*SCALE,H*SCALE,BufferedImage.TYPE_INT_RGB);
        g=image.createGraphics();
        g.drawImage(art,0,0,image.getWidth(),image.getHeight(),null);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        int x=50;
        for(var r:RUNS){
            if(x>50)rect(g,0x526079,(x-50)*SCALE,26,2,H*SCALE-52);
            text(g,r.title,x,13,WHITE,36);
            text(g,("L +"+r.left+"    R "+(r.right>0?"+":"")+r.right+"   px/s").replace('-','−'),x,23,MINT,26);
            x+=100;
        }
        g.dispose();
        // Keep the two antialiased lines and all sprite colours within GIF's 256 colours.
        for(int y=0;y<26*SCALE;y++) for(int i=0;i<W*SCALE;i++){
            int c=image.getRGB(i,y)&0xffffff;
            if(c!=BG&&c!=MINT&&c!=WHITE&&c!=0x526079)image.setRGB(i,y,c&0xf8f8f8);
        }
        return image;
    }
    public static void main(String[] args)throws Exception{
        if(args.length>0){
            ImageIO.write(frame(Double.parseDouble(args[0])),"png",Path.of(args[1]).toFile());
            return;
        }
        ImageIO.write(frame(1.35),"png",OUT.resolve("drive.png").toFile());
        var writer=ImageIO.getImageWritersByFormatName("gif").next();
        try(var out=ImageIO.createImageOutputStream(OUT.resolve("drive.gif").toFile())){
            writer.setOutput(out);
            writer.prepareWriteSequence(null);
            for(int i=0;i<FPS*SECONDS;i++){
                var image=frame((double)i/FPS);
                var meta=writer.getDefaultImageMetadata(new ImageTypeSpecifier(image),null);
                String format=meta.getNativeMetadataFormatName();
                var root=(IIOMetadataNode)meta.getAsTree(format);
                var control=new IIOMetadataNode("GraphicControlExtension");
                control.setAttribute("delayTime",Integer.toString(100/FPS));
                control.setAttribute("disposalMethod","none");
                control.setAttribute("userInputFlag","FALSE");
                control.setAttribute("transparentColorFlag","FALSE");
                control.setAttribute("transparentColorIndex","0");
                root.appendChild(control);
                if(i==0){
                    var extensions=new IIOMetadataNode("ApplicationExtensions");
                    var loop=new IIOMetadataNode("ApplicationExtension");
                    loop.setAttribute("applicationID","NETSCAPE");
                    loop.setAttribute("authenticationCode","2.0");
                    loop.setUserObject(new byte[]{1,0,0});
                    extensions.appendChild(loop);
                    root.appendChild(extensions);
                }
                meta.setFromTree(format,root);
                writer.writeToSequence(new IIOImage(image,null,meta),null);
            }
            writer.endWriteSequence();
        }finally{writer.dispose();}
    }
}
