package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3Application;
import com.badlogic.gdx.backends.lwjgl3.Lwjgl3ApplicationConfiguration;
import com.google.gson.JsonParser;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import java.util.*;
import javax.imageio.ImageIO;

/** Render the same camera, lighting, scale and pose across each row. */
public class CollectionPreview extends ApplicationAdapter {
    static final Path WORK = Path.of("display/build/collection"), DIR = Path.of("docs/renders/collection");
    static final Color DARK = new Color(0x303A4B), LIGHT = new Color(0x414E61);
    final ModelLoader loader = new ModelLoader();
    final Set<String> seen = new HashSet<>();
    record Row(String id, String label, int scale, int x, int y, int z) {
        Row(String id, String label, int scale) {this(id,label,scale,26,104,100);}
    }

    static void writeSprites(Path work) throws IOException {
        Path textures = work.resolve("assets/textures/parts");
        Files.createDirectories(textures);
        var atlas = JsonParser.parseString(Files.readString(work.resolve("sprites.json"))).getAsJsonObject();
        for (var entry : atlas.entrySet()) {
            var data = entry.getValue().getAsJsonArray();
            int w = data.get(0).getAsString().length()/8;
            var image = new BufferedImage(w,data.size(),BufferedImage.TYPE_INT_ARGB);
            for (int y=0; y<data.size(); y++) {
                String row = data.get(y).getAsString();
                for (int x=0; x<w; x++)
                    image.setRGB(x,y,Integer.rotateRight(Integer.parseUnsignedInt(row,x*8,x*8+8,16),8));
            }
            ImageIO.write(image,"png",textures.resolve(entry.getKey()+".png").toFile());
        }
    }

    public static void main(String[] args) throws IOException {
        writeSprites(WORK);
        var config = new Lwjgl3ApplicationConfiguration();
        config.setInitialVisible(false);
        config.disableAudio(true);
        config.setWindowedMode(960,720);
        config.setBackBufferConfig(8,8,8,8,24,0,4);
        config.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new CollectionPreview(),config);
    }

    @Override public void create() {
        try {
            sheet("power",468, new Row("battery","Battery holder",12),new Row("battery_cell","Loose cell",19),
                new Row("motor","Motor",12), new Row("fan","Rotor",16));
            sheet("light",468, new Row("solar_panel","Solar panel",10,18,145,85),
                new Row("lamp","Lamp",12),new Row("led","LED",12),
                new Row("speaker","Speaker",12,29,51,100));
            sheet("electronics",468, new Row("resistor","Resistor",12),new Row("diode","Diode",12),
                new Row("transistor_npn","NPN",12),new Row("transistor_pnp","PNP",12),
                new Row("ic","IC",12));
            sheet("controls",468, new Row("switch","Slide switch",12),new Row("press","Push button",12),
                new Row("varres_bar","Slide resistor",12),new Row("varres_tee","Tee resistor",12),
                new Row("varres_clock","Rotary resistor",12));
            sheet("capacitors",468, new Row("capacitor_big","Large",12),new Row("capacitor_medium","Medium",12),
                new Row("capacitor_small","Small",12));
            sheet("details",330,new Row("cap_body_0","Large can",22),new Row("cap_body_1","Medium can",25),
                new Row("cap_body_2","Small can",32),new Row("button","Button",42),
                new Row("slider","Slider",54),new Row("pointer","Pointer",48),new Row("slab","Unit slab",64));
            for (int start=2; start<=5; start+=3) {
                Row[] wires = new Row[3];
                for(int i=0;i<3;i++) wires[i]=new Row("wire_"+(start+i),(start+i)+" snaps",start==2 ? 10 : 7,12,135,100);
                sheet("wires-"+start,wires[0].scale()==10 ? 518 : 607,wires);
            }
            sheet("hardware",590,new Row("base_yellow","Studs",16,0,150,0),
                new Row("base_yellow","Profile",16,23,55,100),
                new Row("base_yellow","Sockets",16,20,-138,90));
            var names = Files.readAllLines(DIR.resolve("../base/colours/palettes.txt"));
            for (String shape : new String[]{"tee","base"}) {
                var rows = new Row[names.size()];
                for(int i=0;i<rows.length;i++){
                    String key=names.get(i).split(" ")[0];
                    String label = switch(key) {
                        case "lgray" -> "Light grey";
                        case "dgray" -> "Dark grey";
                        default -> Character.toUpperCase(key.charAt(0))+key.substring(1);
                    };
                    rows[i] = new Row(shape+"_"+key,label,9,18,128,100);
                }
                sheet(shape,365,rows);
            }
            if(seen.size()!=256) throw new IOException("Coverage "+seen.size());
            System.out.println("Verified "+seen.size()+" rendered models.");
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
        Gdx.app.exit();
    }

    void sheet(String name, int width, Row... rows) throws IOException {
        int margin=195, header=70, total=header;
        BufferedImage[][] pictures = new BufferedImage[rows.length][4];
        int[] heights=new int[rows.length];
        for (int i=0;i<rows.length;i++) {
            Row row=rows[i];
            Set<Integer> hashes=new HashSet<>();
            for (int j=0; j<4; j++) {
                String id="ABCD".charAt(j)+"_"+row.id();
                seen.add(id);
                var img=Artwork.capture(loader.model(id),row.scale(),i%2==0?LIGHT:DARK,row.x(),row.y(),row.z());
                if(img.getWidth()>width-18) throw new IOException("Overflow "+id+" "+img.getWidth());
                hashes.add(Arrays.hashCode(img.getRGB(0,0,img.getWidth(),img.getHeight(),null,0,img.getWidth())));
                heights[i]=Math.max(heights[i],img.getHeight()+44);
                pictures[i][j]=img;
            }
            if(hashes.size()!=4) throw new IOException("Repeated view "+row);
            total+=heights[i];
        }
        var page=new BufferedImage(margin+width*4,total,BufferedImage.TYPE_INT_RGB);
        var g=page.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setColor(new Color(0x192231));
        g.fillRect(0,0,page.getWidth(),header);
        g.setColor(new Color(0xC0DFEE));
        g.setFont(new Font("SansSerif",Font.BOLD,26));
        for (int j=0;j<4;j++) g.drawString("ABCD".substring(j,j+1),margin+width*j+width/2-9,45);
        int y=header;
        g.setFont(new Font("SansSerif",Font.BOLD,20));
        for (int i=0;i<rows.length;i++) {
            g.setColor(i%2==0 ? LIGHT : DARK);
            g.fillRect(0,y,page.getWidth(),heights[i]);
            g.setColor(new Color(0xF2F7FB));
            g.drawString(rows[i].label(),22,y+heights[i]/2+7);
            for (int j=0;j<4;j++) {
                var img=pictures[i][j];
                g.drawImage(img,margin+width*j+(width-img.getWidth())/2,y+(heights[i]-img.getHeight())/2,null);
            }
            y+=heights[i];
        }
        g.dispose();
        ImageIO.write(page,"png",DIR.resolve(name+".png").toFile());
        System.out.println(name+" "+page.getWidth()+" x "+total);
    }
}
