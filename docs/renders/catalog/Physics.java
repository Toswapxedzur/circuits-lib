import java.awt.*;
import java.awt.image.BufferedImage;
import java.nio.file.*;
import java.util.*;
import java.util.List;
import javax.imageio.ImageIO;

/** Lay out the selected renders directly from the physics inventory.
 * Run sh docs/renders/interfaces/render.sh to refresh the selected inventory.
 */
class Physics {
    static final Path ROOT=Path.of("docs/renders"), STUDIO=Path.of("display/build/interfaces");
    static final Color BG=new Color(0x303C50),INK=new Color(0xF6FAFF),MINT=new Color(0x83E8D2),
        RULE=new Color(0x52657C),GOLD=new Color(0xFFBE67),SUB=new Color(0xCAD8E9);
    static final int W=1904, PAD=52, STEP=308, TOP=152, H=TOP+4*STEP+32;
    static final String[] titles={"Structure and transmission","Mechanisms and vehicles","Railways and sensors"};
    static final String[] keys={
        "frame0 frame1 frame2 frame3 frame4","15 12 13 14","axle bearing hub shaft0 6 18",
        "gear 3 2 pulley belt","shaft1 5 shaft2","crank rod slide","16 f4 f5 39 31 73",
        "road 29 kart1","rail 21 22 23","railway0 41 44 42 43 railway1 48","27 28",
        "f0 f1 f2 78 f3 79","32 33 34 35 36 77"};
    record Part(String key,String name){}
    record Group(String title,List<Part> parts){}
    static final List<Group> groups=new ArrayList<>();
    static void read()throws Exception{
        Set<String> ids=new HashSet<>(),names=new HashSet<>();
        for(var line:Files.readAllLines(ROOT.resolve("motion/physics.md"))){
            if(!line.startsWith("| ["))continue;
            var fields=line.substring(0,line.length()-2).split(" \\| ");
            String title=fields[0].substring(3,fields[0].indexOf("]"));
            if(groups.size()==11)title="Environmental and optical sensors";
            String[] labels=fields[2].split(", "),art=keys[groups.size()].split(" ");
            if(art.length!=labels.length || art.length!=Integer.parseInt(fields[1]))throw new Exception(title);
            List<Part> parts=new ArrayList<>();
            for(int i=0;i<art.length;i++){
                if(!ids.add(art[i])||!names.add(labels[i]))throw new Exception(labels[i]);
                String label=Character.toUpperCase(labels[i].charAt(0))+labels[i].substring(1);
                if(label.contains("|"))throw new Exception(label);
                if(groups.size()==11)label=label.replace(" sensor","");
                parts.add(new Part(art[i],label));
            }
            groups.add(new Group(title,parts));
        }
        if(ids.size()!=60||groups.size()!=13)throw new Exception("Check inventory");
    }
    static void text(Graphics2D g,String str,int x,int y,int size,int maxWidth,Color c,int align){
        do {g.setFont(new Font("SansSerif",Font.BOLD,size--));}
        while(g.getFontMetrics().stringWidth(str)>maxWidth);
        if(size<22)throw new IllegalArgumentException(str);
        g.setColor(c);
        g.drawString(str,x-align*g.getFontMetrics().stringWidth(str)/2,y);
    }
    static void section(Graphics2D g,int y,int x,int width,String label,List<Part> parts)throws Exception{
        g.setColor(RULE);
        g.fillRect(x,y,width,2);
        text(g,label,x,y+40,31,width,MINT,0);
        int cell=width/parts.size();
        for(int i=0;i<parts.size();i++){
            Part p=parts.get(i);
            int cx=x+cell*i+cell/2;
            var im=ImageIO.read(STUDIO.resolve((p.key().equals("14")?"fitted14":p.key())+".png").toFile());
            double ratio=Math.min((cell-42.)/im.getWidth(),172./im.getHeight());
            ratio=Math.min(ratio,420./im.getWidth());
            int w=(int)Math.round(im.getWidth()*ratio),h=(int)Math.round(im.getHeight()*ratio);
            g.drawImage(im,cx-w/2,y+152-h/2,w,h,null);
            text(g,p.name(),cx,y+276,32,cell-18,INK,1);
        }
    }
    static void row(Graphics2D g,int i,int id)throws Exception{
        Group a=groups.get(id);
        section(g,TOP+STEP*i,PAD,W-2*PAD,a.title(),a.parts());
    }
    static BufferedImage sheet(int n)throws Exception{
        BufferedImage page=new BufferedImage(W,H,BufferedImage.TYPE_INT_RGB);
        var g=page.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.setColor(BG);
        g.fillRect(0,0,W,H);
        text(g,"CIRCUITSLIB    /    PHYSICS ADDITION",PAD,48,26,1250,MINT,0);
        text(g,titles[n],PAD,119,62,1350,INK,0);
        text(g,"0"+(n+1)+"   /   03",W-PAD,48,26,410,SUB,2);
        text(g,new int[]{20,19,21}[n]+" parts",W-PAD,113,38,400,GOLD,2);
        if(n==0)for(int i=0;i<4;i++)row(g,i,i);
        if(n==1){
            section(g,TOP,PAD,878,"Rotating mechanisms",groups.get(4).parts());
            section(g,TOP,W/2+22,878,"Linkages",groups.get(5).parts());
            row(g,1,6);row(g,2,7);row(g,3,8);
        }
        if(n==2){
            var track=groups.get(9).parts();
            section(g,TOP,PAD,W-2*PAD,"Track",track.subList(0,5));
            section(g,TOP+STEP,PAD,878,"Track supports and turntables",track.subList(5,7));
            section(g,TOP+STEP,W/2+22,878,"Rail automation",groups.get(10).parts());
            row(g,2,11);row(g,3,12);
        }
        g.dispose();
        return page;
    }
    public static void main(String[] args)throws Exception{
        read();
        Path dest=args.length==0?ROOT.resolve("catalog"):STUDIO.resolve(args[0]);
        Files.createDirectories(dest);
        BufferedImage poster=new BufferedImage(W,H*3,BufferedImage.TYPE_INT_RGB);
        var g=poster.createGraphics();
        for(int i=0;i<3;i++){
            var page=sheet(i);
            ImageIO.write(page,"png",dest.resolve("physics-"+(i+1)+".png").toFile());
            g.drawImage(page,0,H*i,null);
        }
        g.dispose();
        ImageIO.write(poster,"png",dest.resolve("physics.png").toFile());
        System.out.println("60 different parts in 13 groups");
    }
}
