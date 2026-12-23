varying vec2 pos;
uniform sampler2D field;
uniform mat4 projectionMatrix, sunProjection;
uniform highp sampler2D shadowDepth;
uniform bool shadows;
uniform vec3 skyLight;
uniform vec2 origin, halfBoard;
uniform float opacity, mood, clouds, ground;

vec2 sun;
vec2 discOffset;
#include "clouds.glsl"
#include "islands.glsl"
#include "weather.glsl"

vec3 palette(vec3 clear, vec3 dusk, vec3 mist) {
    return mix(mix(clear,dusk,min(mood,1.)),mist,max(0.,mood-1.));
}

// A single world-space direction anchors the sun, the reflection and shadows.
const vec2 across=vec2(.8772685,-.48);
const vec2 ahead=vec2(-.48,-.8772685);
// Extend the original forward-facing projection around a full turn.
// The tangent section preserves the hand-drawn silhouettes at the horizon.
float heading(vec3 d) {
    if(length(d.xz)<.00001) return 0.;
    return atan(dot(d.xz,across),dot(d.xz,ahead));
}
float panorama(float angle) {
    float a=abs(angle);
    return sign(angle)*(tan(min(a,.62))+max(a-.62,0.));
}

float shine(){
    if(mood==3.)return .8-.48*clouds;
    if(mood==5.)return .4-.24*clouds;
    return (1.-smoothstep(1.,2.,mood))*(1.-.43*clouds);
}

vec3 daylight(vec2 uv){
    if(mood>=3.)return addIslands(addClouds(weatherSky(uv),uv,clouds,mood,sun),uv,mood,sun);
    vec3 blue=palette(vec3(.28,.68,.914),vec3(.55,.55,.84),vec3(.57,.73,.8));
    vec3 air=palette(vec3(.89,.964,.984),vec3(1.,.836,.731),vec3(.88,.937,.952));
    vec3 gold=palette(vec3(1.,.945,.751),vec3(1.,.664,.449),air);
    vec3 sky=mix(air,blue,1.-exp(-4.7*uv.y));
    float dist=length(discOffset);
    sky=mix(sky,gold,shine()*(.88*exp(-6.5*dist)+.15*exp(-3.*dist)));
    sky=mix(sky,vec3(1.,.999,.907),shine()*exp(-max(0.,dist-.033)*37.));
    // An octagonal disc, on the same small grid as the cloud edges.
    vec2 p=abs((floor(discOffset/.003)+.5)*.003);
    float disc=max(max(p.x,p.y),.707107*(p.x+p.y));
    if(disc<.0345)sky=mix(sky,vec3(1.,1.,.936),1.-smoothstep(1.,2.,mood));
    sky=addClouds(sky,uv,clouds,mood,sun);
    return addIslands(sky,uv,mood,sun);
}

vec3 ocean(vec2 uv,vec4 film) {
    // A shallow band of haze keeps the horizon bright. The visible ocean
    // sits behind the transparent ground and never carries registration marks.
    float y=-uv.y;
    vec3 rim=palette(vec3(.72,.898,.948),vec3(.985,.792,.736),vec3(.815,.895,.924));
    vec3 bay=palette(vec3(.41,.798,.869),vec3(.654,.684,.851),vec3(.531,.74,.811));
    vec3 deep=palette(vec3(.309,.637,.81),vec3(.36,.467,.709),vec3(.293,.526,.644));
    if(mood==3.){
        rim=vec3(.28,.46,.68);bay=vec3(.043,.198,.375);deep=vec3(.025,.042,.161);
    }else if(mood==4.){
        rim=vec3(.61,.78,.824);bay=vec3(.24,.514,.593);deep=vec3(.105,.26,.38);
    }else if(mood==5.){
        rim=vec3(.91,.906,.96);bay=vec3(.66,.801,.902);deep=vec3(.44,.66,.83);
    }
    vec3 sea=mix(rim,bay,1.-exp(-7.*y));
    sea=mix(sea,deep,1.-exp(-1.45*y));
    float offset=(film.r-.612)*min(opacity,1.);
    float band=floor(y*324.);
    vec2 mirror=vec2(uv.x+offset*.043+.006*sin(.83*band),y*.97+.002*cos(.66*band));
    sea=mix(sea,addIslands(sea,mirror,mood,sun),.5*(1.-smoothstep(0.,.11,y)));
    float lane=abs(uv.x-sun.x+offset*.105);
    float width=.063+.24*y;
    if(mood==3.)width*=.47;
    float glimmer=exp(-lane/width)*(1.-smoothstep(.06,.68,y));
    vec3 gold=palette(vec3(1.,.975,.807),vec3(1.,.765,.531),rim);
    if(mood==3.)gold=vec3(.47,.825,1.);
    if(mood==5.)gold=vec3(1.,.925,.86);
    sea=mix(sea,gold,shine()*(glimmer*.88+.16*exp(-5.*lane-7.*y)));
    float fleck=smoothstep(.045,.26,offset)*glimmer;
    if(mood==3.)fleck=smoothstep(.024,.17,offset)*glimmer*1.21;
    return mix(sea,vec3(1.,1.,.95),clamp(shine()*fleck*1.55,0.,1.));
}

float rect(vec2 point, vec2 halfSize,float feather){
    vec2 q=abs(point)-halfSize;
    return 1.-smoothstep(0.,feather,length(max(q,0.)));
}


float shadeAt(vec2 point){
    if(!shadows)return 0.;
    vec2 p=point-halfBoard+6.;
    float shade=halfBoard.x>0. ? .16*rect(p,halfBoard,3.)+.11*rect(p+skyLight.xz*2.4,halfBoard,1.35)*shine() : 0.;
    // The real shadow map includes tumbling parts beyond the slab.
    vec3 q=(sunProjection*vec4(point.x,ground,point.y,1.)).xyz*.5+.5;
    if(all(greaterThanEqual(q.xy,vec2(0.)))&&all(lessThanEqual(q.xy,vec2(1.)))){
        vec2 stepUV=.5/vec2(textureSize(shadowDepth,0));
        float blocked=0.;
        for(int i=-1;i<=1;i+=2)for(int j=-1;j<=1;j+=2){
            float d=texture2D(shadowDepth,q.xy+stepUV*vec2(i,j)).r;
            if(d<1. && q.z>d+.0006)blocked+=.25;
        }
        // Soften distant silhouettes at grazing elevations.
        shade+=(.05+.10*shine())*blocked;
    }
    return shade;
}

void main(){
    vec2 scale=vec2(projectionMatrix[0].x,projectionMatrix[1].y);
    vec3 cameraRay=normalize(vec3((pos+projectionMatrix[2].xy)/scale,-1.));
    vec3 ray=cameraRay*mat3(viewMatrix);
    float angle=heading(ray);
    float a=heading(skyLight);
    vec2 uv=vec2(panorama(angle),ray.y/max(.01,length(ray.xz)*cos(min(abs(angle),.62))));
    sun=vec2(panorama(a),skyLight.y/max(.01,length(skyLight.xz)*cos(min(abs(a),.62))));
    // Measure the disc in a tangent frame, including a custom overhead sun.
    vec3 tangent=normalize(vec3(cos(a)*across.x-sin(a)*ahead.x,0.,cos(a)*across.y-sin(a)*ahead.y));
    discOffset=vec2(dot(ray,tangent),dot(ray,cross(tangent,skyLight)))/max(.001,dot(ray,skyLight));
    float height=cameraPosition.y-ground;
    float t=max(0.,height)/max(.000001,-ray.y);
    vec2 travel=ray.xz*t;
    vec4 surface=texture2D(field,(travel+origin+.5)/vec2(textureSize(field,0)));
    float distanceFade=smoothstep(145.,710.,t);
    surface=mix(surface,vec4(.612,.8,.882,.188),distanceFade);
    vec3 base;
    gl_FragDepth=1.;
    if(ray.y>=0.)base=daylight(uv);
    else {
        // Wrap the glint with the sun when looking across the rear seam.
        sun.x=uv.x+panorama(atan(sin(a-angle),cos(a-angle)));
        base=ocean(uv,surface);
        float z=t*cameraRay.z;
        if(z<-.0001)gl_FragDepth=clamp(.5-.5*(projectionMatrix[2].z+projectionMatrix[3].z/z),0.,1.);
    }
    if(mood>=4. && clouds>0.){
        vec2 screen=pos/scale*340.;
        float veil=fall(screen,0.)+fall(screen,1.);
        if(mood==4. && ray.y<0.)
            veil+=.54*ripples(travel+origin)*(1.-distanceFade);
        base=mix(base,vec3(.974,.993,1.),min(1.,veil*clouds));
    }
    if(ray.y<0. && height>0.){
        if(mood==3.)surface.rgb*=vec3(.30,.42,.68);
        if(mood==4.)surface.rgb*=vec3(.72,.85,.88);
        base=mix(base,surface.rgb,surface.a*opacity*smoothstep(0.,.065,-ray.y));
        base=mix(base,vec3(.045,.175,.284),shadeAt(cameraPosition.xz+travel));
    }
    gl_FragColor=vec4(base,1.);
}
