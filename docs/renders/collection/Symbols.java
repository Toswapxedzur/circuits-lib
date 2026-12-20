import java.awt.*;
import java.awt.geom.*;
import java.awt.image.BufferedImage;
import java.nio.file.*;
import javax.imageio.ImageIO;

/**
 * From the repository root, java -Djava.awt.headless=true docs/renders/collection/Symbols.java
 * A 512 px texture represents one world unit for an edge, two for the transistor
 * and 0.6 for a junction. The four lead weights are 36, 56, 48 and 64 px.
 */
class Symbols {
    static final String[] IDS = {"battery", "capacitor", "resistor", "diode", "bj_transistor", "junction", "wire"};
    static final String[] LABELS = {"Battery", "Capacitor", "Resistor", "Diode", "Bipolar transistor", "Junction", "Wire"};
    static final String[] STYLES = {"A   Rounded", "B   Raised", "C   Pixel", "D   Cutaway"};
    static final Color WHITE = new Color(0xfbf8ef), CREAM = new Color(0xf1e9d3), IVORY = new Color(0xe1d3ad);
    static final Color SLATE = new Color(0x6e685b), DARK = new Color(0x3e3a31), BLACK = new Color(0x1c1a15);

    final BufferedImage image = new BufferedImage(512,512,BufferedImage.TYPE_INT_ARGB);
    final Graphics2D g = image.createGraphics();

    Symbols(int style, String id) {
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_STROKE_CONTROL, RenderingHints.VALUE_STROKE_PURE);
        switch (style) {
            case 0 -> rounded(id);
            case 1 -> raised(id);
            case 2 -> pixel(id);
            case 3 -> cutaway(id);
        }
        g.dispose();
    }

    static Shape rect(int x, int y, int w, int h, int radius) {
        return new RoundRectangle2D.Double(x,y,w,h,2*radius,2*radius);
    }

    static Shape disc(int x, int y, int r) {
        return new Ellipse2D.Double(x-r,y-r,2*r,2*r);
    }

    static Path2D path(int... xy) {
        var p = new Path2D.Double();
        p.moveTo(xy[0],xy[1]);
        for (int i=2; i<xy.length; i+=2) p.lineTo(xy[i],xy[i+1]);
        return p;
    }

    static Shape polygon(int... xy) {
        var p = path(xy);
        p.closePath();
        return p;
    }

    static Shape line(int w, int... xy) {
        return new BasicStroke(w, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND).createStrokedShape(path(xy));
    }

    static Shape minus(Shape outer, Shape inner) {
        var shape = new Area(outer);
        shape.subtract(new Area(inner));
        return shape;
    }

    void fill(Color color, Shape shape) {
        g.setColor(color);
        g.fill(shape);
    }

    // Hard light from the top left. Clip only the lit side to keep a solid base below the cut.
    void split(Shape shape, Color lit, Color shade) {
        Rectangle b = shape.getBounds();
        int edge = (int)(b.getCenterX()+b.getCenterY());
        fill(shade, shape);
        Shape clip = g.getClip();
        g.clip(polygon(-512,-512,edge+512,-512,-512,edge+512));
        fill(lit, shape);
        g.setClip(clip);
    }

    void ivory(Shape shape) { split(shape,WHITE,IVORY); }

    void polarity(int x, int y, int r, int weight) {
        Area sign = new Area(line(weight,x-r,y,x+r,y));
        sign.add(new Area(line(weight,x,y-r,x,y+r)));
        ivory(sign);
    }

    void rounded(String id) {
        switch (id) {
            case "wire" -> fill(CREAM, rect(0,238,512,36,0));
            case "battery", "capacitor" -> {
                boolean cell = id.equals("battery");
                fill(CREAM,line(36,-20,256,204,256));
                fill(CREAM,line(36,308,256,532,256));
                int a = cell ? 96 : 152, b = cell ? 176 : 152;
                ivory(rect(184,256-a,40,2*a,20));
                ivory(rect(288,256-b,40,2*b,20));
                if (cell) polarity(402,146,32,24);
            }
            case "resistor" -> {
                ivory(line(36,-20,256,88,256,116,182,172,330,228,182,284,330,340,182,396,330,424,256,532,256));
                fill(CREAM,rect(0,238,60,36,0));
                fill(CREAM,rect(452,238,60,36,0));
            }
            case "diode" -> {
                fill(CREAM,line(36,-20,256,144,256));
                fill(CREAM,line(36,368,256,532,256));
                var triangle = new Area(polygon(144,130,144,382,342,256));
                triangle.add(new Area(line(36,144,130,144,382,342,256,144,130)));
                ivory(triangle);
                ivory(rect(348,108,40,296,20));
            }
            case "bj_transistor" -> {
                ivory(minus(disc(256,256,121),disc(256,256,104)));
                transistor(WHITE,18);
            }
            case "junction" -> ivory(disc(256,256,100));
        }
    }

    // Centreline radius 0.44 * 512 / 2 per AllComponents and ComponentActor.
    // The collector is upper right. Leave the lower arrow clear of the ring.
    void transistor(Color ink, int w) {
        fill(ink,line(w,143,256,218,256));
        fill(ink,line(w,218,230,312,158));
        fill(ink,line(w,218,282,312,354));
        fill(ink,line(w+8,218,194,218,318));
        fill(ink,polygon(245,328,284,277,302,346));
    }

    // A raised face has a lower lip and a broad light plane.
    void lift(Shape face, int depth) {
        fill(SLATE,AffineTransform.getTranslateInstance(0,depth).createTransformedShape(face));
        split(face,WHITE,CREAM);
    }

    void cable(int x, int end) {
        fill(SLATE,rect(x,228,end-x,56,0));
        fill(WHITE,rect(x,238,end-x,36,0));
    }

    void raised(String id) {
        switch (id) {
            case "wire" -> cable(0,512);
            case "battery", "capacitor" -> {
                boolean cell = id.equals("battery");
                cable(0,192);
                cable(320,512);
                int a = cell ? 88 : 152, b = cell ? 176 : 152;
                lift(rect(152,246-a,80,2*a,40),20);
                lift(rect(280,246-b,80,2*b,40),20);
                if (cell) {
                    lift(line(24,78,152,126,152),10);
                    polarity(426,138,28,26);
                }
            }
            case "resistor" -> {
                cable(0,150);
                cable(362,512);
                lift(rect(98,157,316,176,54),22);
                for (int x : new int[]{156,218,320}) split(rect(x,157,32,176,0),SLATE,DARK);
            }
            case "diode" -> {
                cable(0,142);
                cable(378,512);
                lift(line(52,134,134,134,354,316,244,134,134),24);
                lift(rect(332,100,66,288,33),24);
            }
            case "bj_transistor" -> {
                lift(disc(256,256,135),12);
                transistor(BLACK,22);
            }
            case "junction" -> {
                lift(disc(256,244,116),24);
                split(disc(256,244,66),DARK,SLATE);
                ivory(disc(256,244,36));
            }
        }
    }

    // A 64 × 64 grid. The corners, tooth pitch and two-cell symbol are drawn in grid units.
    void block(Color tone, int x, int y, int w, int h) {
        g.setColor(tone);
        g.fillRect(x,y,w,h);
    }

    void bus(int x, int end) {
        block(CREAM,x,29,end-x,6);
        block(WHITE,x,31,end-x,2);
        for (int i=3;i<end-2;i+=8) {
            if (i<x) continue;
            block(IVORY,i,29,2,6);
            block(SLATE,i,33,2,2);
        }
    }

    void plate(int x, int h) {
        block(IVORY,x,32-h,6,2*h);
        block(WHITE,x,32-h,4,2*h-3);
    }

    void pixel(String id) {
        g.scale(8,8);
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_OFF);
        switch (id) {
            case "wire" -> bus(0,64);
            case "battery" -> {
                bus(0,14);
                bus(50,64);
                plate(14,11);
                plate(24,20);
                plate(34,11);
                plate(44,20);
                block(WHITE,53,16,9,3);
                block(WHITE,56,13,3,9);
            }
            case "capacitor" -> {
                bus(0,24);
                bus(40,64);
                for (int x : new int[]{20,38}) {
                    plate(x,18);
                    block(WHITE,x-2,12,10,5);
                    block(IVORY,x-2,47,10,5);
                }
            }
            case "resistor" -> {
                bus(0,11);
                bus(53,64);
                for (int x=10;x<=50;x++) {
                    int t = (x-10)%20;
                    int y = t<=5 ? 32-2*t : t<=15 ? 12+2*t : 72-2*t;
                    block(IVORY,x-2,y-3,5,6);
                    block(WHITE,x-2,y-3,5,4);
                }
            }
            case "diode" -> {
                bus(0,18);
                bus(48,64);
                for (int i=0;i<7;i++) {
                    int h=21-3*i;
                    block(WHITE,16+i*4,32-h,4,h);
                    block(IVORY,16+i*4,32,4,h);
                }
                plate(44,21);
            }
            case "bj_transistor" -> {
                int[] ring = {15,15,15,15,14,14,14,13,13,12,11,10,9,7,4};
                for (int y=0; y<ring.length; y++) {
                    int r=ring[y];
                    block(WHITE,32-r,31-y,2*r,1);
                    block(IVORY,32-r,32+y,2*r,1);
                }
                g.setComposite(AlphaComposite.Clear);
                int[] hole = {13,13,13,13,12,12,11,11,10,9,8,6,4};
                for (int y=0; y<hole.length; y++) {
                    int r=hole[y];
                    block(WHITE,32-r,31-y,2*r,2*y+2);
                }
                g.setComposite(AlphaComposite.SrcOver);
                block(WHITE,18,31,10,2);
                block(WHITE,26,24,3,16);
                for (int i=0;i<=10;i++) {
                    int d=3+(i*9)/10;
                    block(WHITE,28+i,31-d,2,2);
                    block(IVORY,28+i,31+d,2,2);
                }
                for (int i=0; i<6; i++) block(IVORY,37-i,36+i,i+1,1);
            }
            case "junction" -> {
                ivory(polygon(25,18,39,18,46,25,46,39,39,46,25,46,18,39,18,25));
                block(SLATE,26,26,12,12);
                block(DARK,26,26,12,4);
            }
        }
    }

    void channel(int x, int end) {
        fill(CREAM,rect(x,224,end-x,64,0));
        fill(DARK,rect(x,244,end-x,24,0));
    }

    void cutaway(String id) {
        switch (id) {
            case "wire" -> channel(0,512);
            case "battery", "capacitor" -> {
                boolean cell = id.equals("battery");
                channel(0,144);
                channel(368,512);
                int a = cell ? 100 : 158, b = cell ? 184 : 158;
                ivory(minus(rect(116,256-a,108,2*a,34),rect(152,294-a,36,2*a-76,12)));
                ivory(minus(rect(288,256-b,108,2*b,34),rect(324,294-b,36,2*b-76,12)));
                if (cell) polarity(450,140,27,26);
            }
            case "resistor" -> {
                channel(0,116);
                channel(396,512);
                ivory(minus(rect(84,150,344,212,30),rect(130,196,252,120,6)));
            }
            case "diode" -> {
                channel(0,146);
                channel(388,512);
                ivory(minus(polygon(118,80,118,432,352,256),polygon(166,172,166,340,278,256)));
                ivory(rect(340,86,62,340,14));
            }
            case "bj_transistor" -> {
                transistor(CREAM,22);
                for (int[] p : new int[][]{{143,256},{312,158},{312,354}})
                    ivory(disc(p[0],p[1],22));
            }
            case "junction" -> {
                ivory(minus(rect(132,132,248,248,64),rect(184,184,144,144,24)));
                fill(WHITE,disc(256,256,40));
            }
        }
    }

    static void checkLeads(BufferedImage img, BufferedImage wire) {
        for (int y=0;y<512;y++) {
            int right = wire.getRGB(0,y);
            if (img.getRGB(511,y)!=right || img.getRGB(0,511-y)!=right)
                throw new IllegalStateException("Lead does not meet tiled wire at row "+y);
        }
    }

    public static void main(String[] args) throws Exception {
        int width = 340, left = 258, top = 90, height = 232;
        var sheet = new BufferedImage(left+4*width+22,top+7*height,BufferedImage.TYPE_INT_RGB);
        var g = sheet.createGraphics();
        g.setColor(new Color(0x1d2027));
        g.fillRect(0,0,sheet.getWidth(),sheet.getHeight());
        g.setColor(new Color(0xe7ebf1));
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        for (int col=0;col<4;col++) {
            Path dir = Path.of("display/build/collection/symbols",STYLES[col].substring(0,1));
            Files.createDirectories(dir);
            int x=left+col*width+width/2;
            g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,28));
            g.drawString(STYLES[col],x-g.getFontMetrics().stringWidth(STYLES[col])/2,60);
            g.setFont(new Font(Font.SANS_SERIF,Font.BOLD,23));
            var wire = new Symbols(col,"wire").image;
            for (int row=0;row<IDS.length;row++) {
                String id = IDS[row];
                var img = new Symbols(col,id).image;
                if (row<4 || id.equals("wire")) checkLeads(img,wire);
                ImageIO.write(img,"png",dir.resolve(id+".png").toFile());
                if (id.equals("bj_transistor"))
                    Files.copy(dir.resolve(id+".png"),dir.resolve("bjt.png"),StandardCopyOption.REPLACE_EXISTING);
                int y=top+row*height+height/2;
                if (col==0) g.drawString(LABELS[row],32,y+8);
                int size = id.equals("bj_transistor") ? 416 : 256;
                g.drawImage(img,x-size/2,y-size/2,size,size,null);
            }
        }
        g.dispose();
        ImageIO.write(sheet,"png",Path.of("docs/renders/collection/symbols.png").toFile());
    }
}
