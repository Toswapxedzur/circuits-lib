package com.minecart.display.render.engine;

import java.awt.image.BufferedImage;
import java.util.Random;

/** One model pixel per texel. The tile spans 64 stud intervals in each direction. */
final class Glass {
    static final int SIZE=768;
    private final BufferedImage ink=new BufferedImage(SIZE,SIZE,BufferedImage.TYPE_INT_ARGB);
    private final Random random=new Random(480024);

    void dab(int x,int y,int w,int h,int rgba){
        for(int v=y;v<y+h;v++) for(int u=x;u<x+w;u++)
            ink.setRGB(Math.floorMod(u,SIZE),Math.floorMod(v,SIZE),rgba);
    }

    // Each run is a step of the same cut edge. Vary the full contour at once.
    static final int[][][] CUTS={
        {{6,12},{3,16},{0,23},{0,17},{5,14}},
        {{0,10},{0,16},{4,24},{6,19},{11,17}},
        {{9,14},{4,19},{0,27},{6,24}},
        {{0,18},{0,22},{5,22},{8,28},{17,28}},
        {{3,14},{0,25},{7,21}}
    };
    void cut(int x,int y,int width,int depth,boolean reverse,boolean bright){
        int[][] profile=CUTS[random.nextInt(CUTS.length)];
        int body=bright?0x3282B4C8:0x34577F9F;
        for(int r=0;r<profile.length;r++){
            int a=profile[r][0],c=profile[r][1];
            int u=x+(reverse?14-c:a-14)*width;
            dab(u,y+r*depth,(c-a)*width,depth,body);
            if(r==0 || (r==1 && depth>1))
                dab(u,y+r*depth,(c-a)*width,1,bright?0x42C8E9F2:0x34638FAB);
        }
    }

    BufferedImage make(){
        dab(0,0,SIZE,SIZE,0x305786A4);
        for(int j=0;j<SIZE/24;j++) for(int i=0;i<SIZE/48;i++){
            int x=i*48+random.nextInt(40),y=j*24+random.nextInt(19);
            cut(x,y,random.nextInt(3)==0?2:1,1+random.nextInt(2),
                random.nextBoolean(),random.nextBoolean());
        }
        for(int z=0;z<SIZE;z+=48) for(int x=0;x<SIZE;x+=48){
            int pale=0x57E3F8FF;
            dab(x-3,z,7,1,pale);
            dab(x,z-3,1,7,pale);
            dab(x+24,z-1,1,3,0x39D1F2FF);
            dab(x-1,z+24,3,1,0x39D1F2FF);
        }
        return ink;
    }
}
