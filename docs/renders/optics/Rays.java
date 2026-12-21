package com.minecart.display.render.engine;

import java.awt.*;
import java.awt.geom.Path2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import javax.imageio.ImageIO;
import com.badlogic.gdx.math.Vector3;

/** Beam guides drawn in the same camera as the solids at the green laser's level. */
final class Rays {
    static final float HEIGHT=11.5f;
    static Vector3 pixel(PartsStudy.Stage s,float x,float z) {
        var p=s.cam.project(new Vector3(x,HEIGHT,z));
        p.y=720-p.y;
        if(p.x<8||p.x>=952||p.y<8||p.y>=712)
            throw new IllegalArgumentException("Clipped ray "+p);
        return p;
    }

    static Graphics2D brush(BufferedImage image) {
        var g=image.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING,RenderingHints.VALUE_ANTIALIAS_ON);
        g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING,RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
        return g;
    }

    static void path(Graphics2D g,Vector3 a,Vector3 b,Vector3 c) {
        var ray=new Path2D.Float();
        ray.moveTo(a.x,a.y);
        ray.lineTo(b.x,b.y);
        ray.lineTo(c.x,c.y);
        for(int d=18;d>=0;d-=2) {
            g.setStroke(new BasicStroke(d+2,BasicStroke.CAP_ROUND,BasicStroke.JOIN_ROUND));
            g.setColor(d==0?new Color(0xFFF5E6):new Color(255,48,34,d==2?250:39-d));
            g.draw(ray);
        }
        double angle=Math.atan2(b.y-a.y,b.x-a.x);
        var arrow=(Graphics2D)g.create();
        arrow.translate(.78*a.x+.22*b.x,.78*a.y+.22*b.y);
        arrow.rotate(angle);
        arrow.setColor(new Color(0xFFF5E6));
        arrow.fillPolygon(new int[]{9,-7,-7},new int[]{0,7,-7},3);
        arrow.dispose();
    }

    static void mirror(PartsStudy rig) throws IOException {
        var frames=new BufferedImage[48];
        try(var s=rig.new Stage("mirror_E",17,0,156,100,new Vector3(4,9,8))) {
            for(int i=0;i<frames.length;i++) {
                float angle=(float)(28+16*Math.sin(2*Math.PI*i/frames.length));
                var image=frames[i]=s.frame(angle);
                PartsStudy.trim(image);
                var pose=s.instance.movables.get(0).world;
                var normal=new Vector3(0,0,1).rot(pose).nor();
                var direction=new Vector3(0,0,-1);
                // Incident ray follows -Z. The silver face is half a texel ahead of its pivot.
                float hit=.5f/normal.z;
                var reflected=direction.cpy().mulAdd(normal,-2*direction.dot(normal));
                if(Math.abs(reflected.len()-1)>.0001 || Math.abs(reflected.dot(normal)+direction.dot(normal))>.0001)
                    throw new IllegalStateException("Reflection");
                var g=brush(image);
                path(g,pixel(s,0,28),pixel(s,0,hit),pixel(s,22*reflected.x,hit+22*reflected.z));
                Catalog.label(g,"25E    Plane mirror",37,51,29,Catalog.LIGHT,false);
                Catalog.label(g,String.format("Turn  %02d°",Math.round(angle)),844,50,24,Catalog.ACCENT,true);
                g.dispose();
            }
        }
        ImageIO.write(frames[0],"png",Optics.OUT.resolve("reflection.png").toFile());
        PartsStudy.writeLoop(frames,Optics.OUT.resolve("reflection.gif").toAbsolutePath().toString(),7);
    }

    static void lenses(PartsStudy rig) throws IOException {
        var pair=new Sensors.Sheet(1920,720);
        for(int i=0;i<2;i++) {
            boolean positive=i==0;
            String key=positive?"convex_A":"concave_A";
            try(var s=rig.new Stage(key,15,-54,185,0,new Vector3(0,HEIGHT,0))) {
                var image=s.frame(0);
                PartsStudy.trim(image);
                var g=brush(image);
                for(float x:new float[]{-5,0,5}) {
                    // Ideal thin-lens diagram. The chosen focal distance is illustrative.
                    float f=positive?17:-17;
                    path(g,pixel(s,x,-27),pixel(s,x,0),pixel(s,x*(1-27/f),27));
                }
                Catalog.label(g,positive?"26A    Converging":"27A    Diverging",43,56,33,Catalog.LIGHT,false);
                g.dispose();
                pair.g.drawImage(image,960*i,0,null);
            }
        }
        Optics.save(pair,"rays");
    }
}
