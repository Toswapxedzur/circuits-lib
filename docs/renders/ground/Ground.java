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
    Texture glass,relief;
    EngineRenderer engine,plain;
    PerspectiveCamera cam;
    double x,z;
    static final float PITCH=8.6f,DISTANCE=136;
    float altitude=PITCH,range=DISTANCE,alpha=1;
    static float weather,cover;
    record Sky(String name,float clouds,float x,float y){}
    static final Sky[] SKIES={
        new Sky("horizon",.55f,-.333f,.151f),new Sky("sunset",.42f,.30f,.105f),
        new Sky("mist",.97f,-.34f,.151f),new Sky("night",.24f,-.33f,.148f),
        new Sky("rain",.96f,.26f,.112f),new Sky("snow",.72f,-.285f,.14f)
    };
    float mood,clouds,sunX,sunY,seconds;
    double yaw;
    boolean board=true,station=true,paused,panorama;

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
            String fragment=Files.readString(OUT.resolve("ground.frag"));
            for(String layer:new String[]{"islands.glsl","clouds.glsl","weather.glsl"})
                fragment=fragment.replace("#include \""+layer+"\"",Files.readString(OUT.resolve(layer)));
            shader=new ShaderProgram(VERT,fragment);
            if(!shader.isCompiled())throw new IllegalStateException(shader.getLog());
            triangle=new Mesh(true,3,0,new VertexAttribute(VertexAttributes.Usage.Position,2,"a_position"));
            triangle.setVertices(new float[]{-1,-1,3,-1,-1,3});
            glass=new Texture(Gdx.files.absolute(OUT.resolve("glass.png").toAbsolutePath().toString()),true);
            glass.setWrap(Texture.TextureWrap.Repeat,Texture.TextureWrap.Repeat);
            glass.setFilter(Texture.TextureFilter.MipMapLinearLinear,Texture.TextureFilter.Nearest);
            var map=new Pixmap(2048,96,Pixmap.Format.RGBA8888);
            map.getPixels().put(Files.readAllBytes(WORK.resolve("relief.bin"))).flip();
            relief=new Texture(map);
            map.dispose();
            relief.setWrap(Texture.TextureWrap.Repeat,Texture.TextureWrap.ClampToEdge);
            relief.setFilter(Texture.TextureFilter.Nearest,Texture.TextureFilter.Nearest);
            cam=new PerspectiveCamera(42,1600,960);
            cam.near=1; cam.far=2000;
            plain=scene("ground_board");
            engine=scene("weather_station");
            preset(0);
            if(!live){
                for(int i=0;i<SKIES.length;i++){
                    preset(i);
                    draw(0,0,altitude,range,1,true);
                    save(SKIES[i].name());
                }
                checkWeather();
                checkPrecipitation();
                preset(0);
                station=false;
                draw(0,0,34,161,1,true);
                save("ground");
                draw(-24,8,55,100,1,false);
                save("detail");
                draw(0,0,5,161,1,false);
                save("bay");
                panorama=true;
                draw(0,0,5,161,1,false);
                save("panorama");
                panorama=false;
                station=true;
                orbit();
                checkWrap();
                Gdx.app.exit();
            }
        } catch(IOException e){throw new IllegalStateException(e);}
    }

    void orbit() throws IOException {
        BufferedImage sheet=new BufferedImage(1600,960,BufferedImage.TYPE_INT_RGB);
        int[] turns={0,90,135,270,360};
        byte[] initial=null;
        for(int i=0;i<turns.length;i++){
            yaw=Math.toRadians(turns[i]);
            draw(0,0,PITCH,DISTANCE,1,true);
            byte[] img=ScreenUtils.getFrameBufferPixels(0,0,1600,960,true);
            if(i==0)initial=img;
            if(turns[i]==360){
                if(!java.util.Arrays.equals(initial,img))throw new IOException("Orbit drift");
                System.out.println("Full turn returns to the original frame.");
                break;
            }
            // Four source pixels per pixel on the contact sheet.
            for(int y=0;y<480;y++)for(int x=0;x<800;x++){
                int k=(y*1600+x)*8,rgb=0;
                for(int j=k;j<k+3;j++){
                    int sum=(img[j]&255)+(img[j+4]&255)+(img[j+6400]&255)+(img[j+6404]&255);
                    rgb=rgb<<8 | (sum+2)/4;
                }
                sheet.setRGB(x+i%2*800,y+i/2*480,rgb);
            }
        }
        ImageIO.write(sheet,"png",OUT.resolve("orbit.png").toFile());
        yaw=0;
    }

    EngineRenderer scene(String key){
        var scene=new EngineRenderer();
        scene.add(new ComponentInstance(new ModelLoader().model(key),new Matrix4().translate(0,-4,0)));
        if(key.equals("weather_station")){
            var rotor=new EngineRenderer.DynamicEntity(new ModelLoader().model("wind_rotor"));
            rotor.pose.idt().translate(-12,19.5f,-7).rotate(Vector3.Z,-30).translate(0,-16.5f,1);
            scene.addEntity(rotor);
        }
        scene.build();
        return scene;
    }

    void preset(int index){
        mood=index;
        Sky sky=SKIES[index];
        clouds=sky.clouds();
        sunX=sky.x();
        sunY=sky.y();
        seconds=0;
    }

    void draw(double dx,double dz,float degrees,float distance,float strength,boolean show){
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        cam.viewportWidth=w;
        cam.viewportHeight=h;
        float rise=(float)Math.toRadians(degrees);
        float run=distance*(float)Math.cos(rise);
        float c=(float)Math.cos(yaw),s=(float)Math.sin(yaw);
        float sx=run*(.48f*c-.8772685f*s),sz=run*(.8772685f*c+.48f*s);
        float aim=station?14:0;
        cam.position.set(sx,distance*(float)Math.sin(rise)+aim,sz);
        cam.up.set(Vector3.Y);
        cam.lookAt(0,aim,0);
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
        relief.bind(1);
        shader.setUniformi("relief",1);
        shader.setUniformi("panorama",panorama?1:0);
        glass.bind(0);
        shader.setUniformi("field",0);
        shader.setUniformf("eye",cam.position);
        shader.setUniformf("forward",cam.direction);
        shader.setUniformf("right",cam.direction.cpy().crs(cam.up).nor().scl(w*height/h));
        shader.setUniformf("up",cam.up.cpy().scl(height));
        // Reduce coordinates before uploading, preserving the texel phase
        // even when the reference board is far outside the camera range.
        shader.setUniformf("origin",(float)(dx%Glass.SIZE)+sx,(float)(dz%Glass.SIZE)+sz);
        shader.setUniformf("sun",sunX,sunY);
        shader.setUniformf("clouds",clouds);
        shader.setUniformf("mood",mood);
        shader.setUniformf("seconds",seconds);
        shader.setUniformf("opacity",strength);
        shader.setUniformi("pass",0);
        triangle.render(shader,GL20.GL_TRIANGLES);
        gl.glEnable(GL20.GL_BLEND);
        gl.glBlendFunc(GL20.GL_SRC_ALPHA,GL20.GL_ONE_MINUS_SRC_ALPHA);
        shader.setUniformi("pass",1);
        shader.setUniformi("showBoard",show?1:0);
        triangle.render(shader,GL20.GL_TRIANGLES);
        gl.glDisable(GL20.GL_BLEND);
        if(show){
            weather=mood;
            cover=clouds;
            var renderer=station?engine:plain;
            float a=(float)Math.cos(sunX),b=(float)Math.sin(sunX);
            renderer.setLightDir(-.48f*a+.8772685f*b,(float)Math.tan(sunY),-.8772685f*a-.48f*b);
            renderer.update(0);
            renderer.render(cam);
        }
    }

    // Compare sky, open water left of the model and the solar panel separately.
    byte[][] samples(){
        draw(0,0,PITCH,DISTANCE,1,true);
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        return new byte[][]{
            ScreenUtils.getFrameBufferPixels(0,4*h/5,w,h/5,false),
            ScreenUtils.getFrameBufferPixels(w/6,2*h/5,w/10,h/8,false),
            ScreenUtils.getFrameBufferPixels(3*w/5,38*h/100,w/10,h/12,false)
        };
    }

    void checkWeather() throws IOException {
        preset(0);
        clouds=0;
        byte[][] clear=samples();
        sunX=-sunX;
        sunY=.098f;
        byte[][] moved=samples();
        clouds=1;
        byte[][] cloudy=samples();
        for(int i=0;i<clear.length;i++){
            if(java.util.Arrays.equals(clear[i],moved[i]) || java.util.Arrays.equals(moved[i],cloudy[i]))
                throw new IOException("Sun or cloud control failed in region "+i);
        }
        System.out.println("Sun position and cloud cover each change sky, reflection and solar panel.");
    }

    void checkPrecipitation() throws IOException {
        for(int i=4;i<=5;i++){
            preset(i);
            byte[][] start=samples();
            seconds=.35f;
            byte[][] later=samples();
            if(java.util.Arrays.equals(start[0],later[0]) || java.util.Arrays.equals(start[1],later[1])
                    || !java.util.Arrays.equals(start[2],later[2]))
                throw new IOException("Unexpected motion in "+SKIES[i].name());
            clouds=0;
            byte[][] dry=samples();
            seconds=1;
            if(!java.util.Arrays.deepEquals(dry,samples()))
                throw new IOException("Residual precipitation with zero cover");
        }
        System.out.println("Rain and snow move behind the panel and stop at zero cover.");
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
        capture(OUT.resolve(name+".png"));
    }

    void capture(Path path) throws IOException {
        ImageIO.write(frame(),"png",path.toFile());
    }

    BufferedImage frame(){
        int w=Gdx.graphics.getBackBufferWidth(),h=Gdx.graphics.getBackBufferHeight();
        byte[] rgba=ScreenUtils.getFrameBufferPixels(0,0,w,h,true);
        var img=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);
        for(int i=0;i<w*h;i++){
            int p=i*4;
            img.setRGB(i%w,i/w,(rgba[p]&255)<<16|(rgba[p+1]&255)<<8|(rgba[p+2]&255));
        }
        return img;
    }

    int dir(int plus,int minus){
        return (Gdx.input.isKeyPressed(plus)?1:0)-(Gdx.input.isKeyPressed(minus)?1:0);
    }
    @Override public void render(){
        if(!live)return;
        float step=Gdx.graphics.getDeltaTime();
        yaw+=dir(Input.Keys.V,Input.Keys.C)*step*.65f;
        x+=dir(Input.Keys.RIGHT,Input.Keys.LEFT)*step*90;
        z+=dir(Input.Keys.DOWN,Input.Keys.UP)*step*90;
        altitude=Math.clamp(altitude+dir(Input.Keys.W,Input.Keys.S)*step*28,6,87);
        range=Math.clamp(range+dir(Input.Keys.Q,Input.Keys.E)*step*80,100,480);
        alpha=Math.clamp(alpha+dir(Input.Keys.D,Input.Keys.A)*step,0,1.75f);
        if(Gdx.input.isKeyJustPressed(Input.Keys.B))board=!board;
        if(Gdx.input.isKeyJustPressed(Input.Keys.T))station=!station;
        for(int i=0;i<SKIES.length;i++)if(Gdx.input.isKeyJustPressed(Input.Keys.NUM_1+i))preset(i);
        if(Gdx.input.isKeyJustPressed(Input.Keys.SPACE))paused=!paused;
        if(!paused && mood>=4)seconds+=step;
        clouds=Math.clamp(clouds+dir(Input.Keys.X,Input.Keys.Z)*step,0,1);
        sunX=Math.clamp(sunX+dir(Input.Keys.L,Input.Keys.J)*step*.35f,-.54f,.54f);
        sunY=Math.clamp(sunY+dir(Input.Keys.I,Input.Keys.K)*step*.13f,.045f,.31f);
        if(Gdx.input.isKeyJustPressed(Input.Keys.R)){x=z=0;yaw=0;altitude=PITCH;range=DISTANCE;alpha=1;board=station=true;paused=false;preset(0);}
        if(Gdx.input.isKeyJustPressed(Input.Keys.ESCAPE))Gdx.app.exit();
        draw(x,z,altitude,range,alpha,board);
        if(Gdx.input.isKeyJustPressed(Input.Keys.F12)){
            try{
                Path shots=Files.createDirectories(WORK.resolve("shots"));
                capture(shots.resolve("ocean-"+System.currentTimeMillis()+".png"));
            }catch(IOException e){Gdx.app.error("Ground","Cannot save screenshot",e);}
        }
    }
    @Override public void dispose(){
        plain.dispose();engine.dispose();shader.dispose();glass.dispose();relief.dispose();triangle.dispose();
    }
}
