package com.minecart.display.render.engine;

import com.badlogic.gdx.graphics.OrthographicCamera;
import com.badlogic.gdx.math.Matrix4;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.Gdx;
import com.minecart.display.render.engine.EngineRenderer.DynamicEntity;
import java.io.IOException;

public final class Twin extends Loop {
    public static void main(String[] args) throws Exception {
        launch(args,new Twin());
    }

    // There is no hinge in the deck. Relative yaw occurs at the bearing faces.
    final class Truck {
        DynamicEntity frame=entity("view_bogie"),post=entity("kingpost"),race=entity("race");
        DynamicEntity[] wheels={entity("view_roller0"),entity("view_roller1"),
                                entity("view_roller2"),entity("view_roller3")};
        void move(float[] f,int k){
            Matrix4 truck=post.pose.idt().translate(f[k],0,f[k+1]).rotateRad(Vector3.Y,-f[k+2]);
            frame.pose.set(truck).translate(0,6,0);
            race.pose.set(truck);
            for(int j=0;j<4;j++)wheels[j].pose.set(truck)
                .translate(j<2?-18:18,26,j%2==0?-19.5f:19.5f)
                .rotateRad(Vector3.Z,-f[k+3+j]).translate(0,-20,0);
        }
    }
    final class Car {
        DynamicEntity board=entity("longdeck"),front=entity("bolster"),rear=entity("bolster");
        DynamicEntity joint=entity("hitchseat"),shell;
        Truck a=new Truck(), b=new Truck();
        Car(boolean coach){if(coach)shell=entity("saloon");}
        void move(float[] f,int k){
            Matrix4 car=new Matrix4().translate(f[k],0,f[k+1]).rotateRad(Vector3.Y,-f[k+2]);
            board.pose.set(car).translate(0,40,0);
            front.pose.set(car).translate(60,0,0);
            rear.pose.set(car).translate(-60,0,0);
            joint.pose.set(car).translate(shell==null?84:-84,0,0);
            if(shell!=null)shell.pose.set(car);
            a.move(f,k+3);
            b.move(f,k+10);
        }
    }
    Car coach,flat;
    DynamicEntity link;
    @Override void setup() throws IOException{
        loadScene("open.tsv","twin.tsv");
        coach=new Car(true);
        flat=new Car(false);
        link=entity("drawbar");
        engine.build();
        engine.setLightDir(-.63f,1.1f,-.38f);
    }
    @Override void pose(int n){
        float[] f=frames.get(n);
        coach.move(f,0);
        flat.move(f,17);
        link.pose.idt().translate(f[34],0,f[35]).rotateRad(Vector3.Y,-f[36]);
        engine.update(0);
    }
    OrthographicCamera follow(int i,boolean detail){
        float[] f=frames.get(i);
        double yaw=detail?f[19]:Math.atan2(f[1]-f[18],f[0]-f[17]);
        float ux=(float)Math.cos(yaw),uz=(float)Math.sin(yaw);
        float k=detail?-.26f:.14f;
        float x=detail?f[17]:(f[0]+f[17])*.5f;
        float z=detail?f[18]:(f[1]+f[18])*.5f;
        return camera(detail?250:452,x,detail?24:23,z,k*ux-uz,detail?.51f:.59f,k*uz+ux);
    }
    @Override public void create(){
        try{
            setup();
            var wide=camera(928,0,0,0,.12f,1.39f,1);
            save("two",153,wide);
            save("both",89,follow(89,false));
            save("low",0,follow(0,false));
            save("swivel",125,follow(125,true));
            if(encoder!=null){
                movie("two",i->wide);
                movie("bogies",i->follow(i,false));
            }
        }catch(Exception e){throw new RuntimeException(e);}
        finally{engine.dispose();Gdx.app.exit();}
    }
}
