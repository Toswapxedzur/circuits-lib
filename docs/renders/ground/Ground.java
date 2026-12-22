package com.minecart.display.render.engine;

import com.badlogic.gdx.ApplicationAdapter;
import com.badlogic.gdx.Gdx;
import com.badlogic.gdx.Input;
import com.badlogic.gdx.backends.lwjgl3.*;
import com.badlogic.gdx.graphics.*;
import com.badlogic.gdx.graphics.glutils.ShaderProgram;
import com.badlogic.gdx.math.Matrix4;
import com.badlogic.gdx.math.Vector3;
import com.badlogic.gdx.utils.ScreenUtils;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

/** Infinite ground study, separate from the in-game scene. */
public final class Ground extends ApplicationAdapter {
    static final Path WORK=Path.of("display/build/ground"), OUT=Path.of("docs/renders/ground");
    static final String VERT="""
        #version 150
        in vec2 a_position;
        out vec2 pos;
        void main(){pos=a_position;gl_Position=vec4(pos,0.,1.);}
        """;
    static boolean live;
    Mesh triangle;
    ShaderProgram shader;
    Texture glass;
    EngineRenderer engine;
    PerspectiveCamera cam;
    double x,z;
    float altitude=34,range=161,alpha=1;
    boolean board=true;

    public static void main(String[] args) throws IOException {
        live=args.length==1 && args[0].equals("live");
        CollectionPreview.writeSprites(WORK);
        ImageIO.write(new Glass().make(),"png",OUT.resolve("glass.png").toFile());
        var c=new Lwjgl3ApplicationConfiguration();
        c.setTitle("CircuitsLib   /   Ground");
        c.setInitialVisible(live);
        c.disableAudio(true);
        c.setWindowedMode(live?1120:1600,live?700:960);
        c.setBackBufferConfig(8,8,8,8,24,0,4);
        c.setOpenGLEmulation(Lwjgl3ApplicationConfiguration.GLEmulation.GL30,3,2);
        new Lwjgl3Application(new Ground(),c);
    }

    @Override public void create(){
        try{
            shader=new ShaderProgram(VERT,Files.readString(OUT.resolve("ground.frag")));
            if(!shader.isCompiled())throw new IllegalStateException(shader.getLog());
            triangle=new Mesh(true,3,0,new VertexAttribute(VertexAttributes.Usage.Position,2,"a_position"));
            triangle.setVertices(new float[]{-1,-1,3,-1,-1,3});
            glass=new Texture(Gdx.files.absolute(OUT.resolve("glass.png").toAbsolutePath().toString()),true);
            glass.setWrap(Texture.TextureWrap.Repeat,Texture.TextureWrap.Repeat);
            glass.setFilter(Texture.TextureFilter.MipMapLinearLinear,Texture.TextureFilter.Nearest);
            cam=new PerspectiveCamera(42,1600,960);
            cam.near=1; cam.far=2000;
            engine=new EngineRenderer();
            engine.add(new ComponentInstance(new ModelLoader().model("ground_board"),new Matrix4().translate(0,-4,0)));
            engine.build();
            engine.setLightDir(-.63f,1.1f,-.38f);
            if(!live){
                draw(0,0,34,161,1,true);
                save("ground");
                draw(0,0,11,204,1,true);
                save("horizon");
                draw(-24,8,55,100,1,false);
                save("detail");
                checkWrap();
                Gdx.app.exit();
            }
        } catch(IOException e){throw new IllegalStateException(e);}
    }

    void draw(double dx,double dz,float degrees,float distance,float strength,boolean show){
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        cam.viewportWidth=w;
        cam.viewportHeight=h;
        float rise=(float)Math.toRadians(degrees);
        float run=distance*(float)Math.cos(rise);
        float sx=run*.48f,sz=run*.8772685f;
        cam.position.set(sx,distance*(float)Math.sin(rise),sz);
        cam.up.set(Vector3.Y);
        cam.lookAt(0,0,0);
        show=show && Math.hypot(dx,dz)<cam.far+distance+60;
        if(show)cam.position.add((float)dx,0,(float)dz);
        cam.update();
        float height=(float)Math.tan(Math.toRadians(cam.fieldOfView*.5));
        var gl=Gdx.gl;
        gl.glViewport(0,0,w,h);
        gl.glDisable(GL20.GL_CULL_FACE);
        gl.glDisable(GL20.GL_DEPTH_TEST);
        gl.glDepthMask(true);
        gl.glClear(GL20.GL_DEPTH_BUFFER_BIT);
        gl.glDisable(GL20.GL_BLEND);
        shader.bind();
        glass.bind(0);
        shader.setUniformi("field",0);
        shader.setUniformf("eye",cam.position);
        shader.setUniformf("forward",cam.direction);
        shader.setUniformf("right",cam.direction.cpy().crs(cam.up).nor().scl(w*height/h));
        shader.setUniformf("up",cam.up.cpy().scl(height));
        // Reduce coordinates before uploading, preserving the texel phase
        // even when the reference board is far outside the camera range.
        shader.setUniformf("origin",(float)(dx%Glass.SIZE)+sx,(float)(dz%Glass.SIZE)+sz);
        shader.setUniformf("cloudOffset",show?0f:(float)(((dx*.87727-dz*.48)/3)%188),
            show?0f:(float)(((dx*.48+dz*.87727)/3)%103));
        shader.setUniformf("opacity",strength);
        shader.setUniformi("pass",0);
        triangle.render(shader,GL20.GL_TRIANGLES);
        gl.glEnable(GL20.GL_BLEND);
        gl.glBlendFunc(GL20.GL_SRC_ALPHA,GL20.GL_ONE_MINUS_SRC_ALPHA);
        shader.setUniformi("pass",1);
        shader.setUniformi("showBoard",show?1:0);
        triangle.render(shader,GL20.GL_TRIANGLES);
        gl.glDisable(GL20.GL_BLEND);
        if(show){engine.update(0);engine.render(cam);}
    }

    void checkWrap() throws IOException {
        // Compare the actual blended surface over the same plain backdrop.
        shader.bind();
        shader.setUniformi("proof",1);
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        draw(0,0,52,122,1,false);
        byte[] reference=ScreenUtils.getFrameBufferPixels(0,0,w,h,true);
        for(int axis=0;axis<2;axis++){
            for(int sign:new int[]{-1,1}){
                double d=sign*Glass.SIZE*1000000d;
                draw(axis==0?d:0,axis==1?d:0,52,122,1,false);
                byte[] frame=ScreenUtils.getFrameBufferPixels(0,0,w,h,true);
                if(!java.util.Arrays.equals(frame,reference))throw new IOException("Texture phase drift");
            }
            draw(axis==0?12:0,axis==1?12:0,52,122,1,false);
            if(java.util.Arrays.equals(reference,ScreenUtils.getFrameBufferPixels(0,0,w,h,true)))
                throw new IOException("Pattern stuck to camera");
        }
        draw(0,0,52,122,0,false);
        byte[] clear=ScreenUtils.getFrameBufferPixels(0,0,w,h,true);
        for(int i=4;i<clear.length;i++)
            if(clear[i]!=clear[i%4])throw new IOException("Opacity zero left residual marks");
        System.out.println("Both axes wrap at +/- 1 million tiles, move at 1 pitch and clear at zero alpha.");
        shader.setUniformi("proof",0);
    }

    void save(String name) throws IOException {
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        byte[] rgba=ScreenUtils.getFrameBufferPixels(0,0,w,h,true);
        var img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        for(int i=0;i<w*h;i++){
            int p=i*4;
            img.setRGB(i%w,i/w,(rgba[p]&255)<<16|(rgba[p+1]&255)<<8|(rgba[p+2]&255));
        }
        ImageIO.write(img,"png",OUT.resolve(name+".png").toFile());
    }

    int dir(int plus,int minus){
        return (Gdx.input.isKeyPressed(plus)?1:0)-(Gdx.input.isKeyPressed(minus)?1:0);
    }
    @Override public void render(){
        if(!live)return;
        float step=Gdx.graphics.getDeltaTime();
        x+=dir(Input.Keys.RIGHT,Input.Keys.LEFT)*step*90;
        z+=dir(Input.Keys.DOWN,Input.Keys.UP)*step*90;
        altitude=Math.clamp(altitude+dir(Input.Keys.W,Input.Keys.S)*step*28,6,87);
        range=Math.clamp(range+dir(Input.Keys.Q,Input.Keys.E)*step*80,100,480);
        alpha=Math.clamp(alpha+dir(Input.Keys.D,Input.Keys.A)*step,0,1.75f);
        if(Gdx.input.isKeyJustPressed(Input.Keys.B))board=!board;
        if(Gdx.input.isKeyJustPressed(Input.Keys.R)){x=z=0;altitude=34;range=161;alpha=1;board=true;}
        if(Gdx.input.isKeyJustPressed(Input.Keys.ESCAPE))Gdx.app.exit();
        draw(x,z,altitude,range,alpha,board);
    }
    @Override public void dispose(){
        engine.dispose();shader.dispose();glass.dispose();triangle.dispose();
    }
}
