package com.minecart.display.render.engine;

import java.awt.*;
import java.awt.image.BufferedImage;
import java.nio.file.*;
import java.io.IOException;
import javax.imageio.ImageIO;
import static java.lang.Math.*;

/** Show original renders at one scale per family and mark recommendations. */
public class Sheets {
    static final Path IN=Path.of("display/build/grounded"),OUT=Path.of("docs/renders/motion/grounded");
    static final Color BG=new Color(0x303C50),FG=new Color(0xF6F9FF),DIM=new Color(0xCAD9EB),
        GOLD=new Color(0xFFBE64),MINT=new Color(0x83E8D2),RULE=new Color(0x526079);
    static BufferedImage paper(int w,int h) {
        var page=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        var g=page.createGraphics();
        g.setColor(BG);g.fillRect(0,0,w,h);g.dispose();
        return page;
    }
    static void label(Graphics2D g,String msg,int x,int y,int size,Color c,boolean center){
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        g.setFont(new Font("SansSerif",Font.BOLD,size));
        int width=g.getFontMetrics().stringWidth(msg);
        g.setColor(c);g.drawString(msg,center?x-width/2:x,y);
    }
    static BufferedImage art(String key,int v)throws IOException {
        return ImageIO.read(IN.resolve(key+"_"+v+".png").toFile());
    }
    static void place(Graphics2D g,BufferedImage img,int x,int y){
        g.drawImage(img,x-img.getWidth()/2,y-img.getHeight()/2,null);
    }
    static void save(BufferedImage p,String key)throws IOException{
        ImageIO.write(p,"png",OUT.resolve(key+".png").toFile());
    }
    static void choices(String[] r)throws IOException{
        String k=r[1];
        int pick=switch(k){case "deck"->5;case "chainwheel"->1;default->0;};
        String detail=switch(k){
            case "switchrail"->"One part    /    four branch angles    /    two directions";
            case "deck"->"Optional depot    /    168 px deck    /    centre pivot";
            case "wormdrive"->"Optional    /    high reduction in a short space";
            case "splitdrive"->"On hold    /    one input lets two outputs turn at different speeds";
            default->"On hold    /    12 px chain pitch    /    4 × 4 shaft";};
        int height=0;
        for(int i=0;i<8;i++)height=max(height,art(k,i).getHeight());
        int step=height+113;
        var p=paper(2080,150+2*step);
        var g=p.createGraphics();
        label(g,String.format("%02d",Integer.valueOf(r[0])),40,71,45,MINT,false);
        label(g,r[2],133,71,49,FG,false);
        label(g,detail,40,122,30,DIM,false);
        label(g,"Design pick    /    "+(char)('A'+pick),1794,72,34,GOLD,true);
        for(int i=0;i<8;i++){
            int x=275+510*(i%4),y=150+step*(i/4);
            if(i%4==0){g.setColor(RULE);g.drawLine(40,y,2040,y);}
            place(g,art(k,i),x,y+27+height/2);
            label(g,(char)('A'+i)+"    "+r[7+i],x,y+step-29,32,pick==i?GOLD:FG,true);
        }
        g.dispose();save(p,k);
    }
    public static void main(String[] args)throws Exception{

        for(String line:Files.readAllLines(IN.resolve("index.tsv")))
            if(line.startsWith("fit")){
                var key=line.split("\t")[1];
                save(art(key,0),key);
            }else choices(line.split("\t"));
    }
}
