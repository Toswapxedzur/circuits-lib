#version 150
in vec2 pos;
out vec4 pixel;
uniform sampler2D field;
uniform vec3 forward, right, up, eye;
uniform vec2 origin, sun;
uniform float opacity, mood, clouds;
uniform int pass, showBoard, proof;

#include "clouds.glsl"
#include "islands.glsl"

vec3 palette(vec3 clear, vec3 dusk, vec3 mist) {
    return mix(mix(clear,dusk,min(mood,1.)),mist,max(0.,mood-1.));
}

// A single world-space direction anchors the sun, the reflection and shadows.
const vec2 across=vec2(.8772685,-.48);
const vec2 ahead=vec2(-.48,-.8772685);
vec2 view(vec3 d){
    return vec2(dot(d.xz,across),d.y)/max(.01,dot(d.xz,ahead));
}

float shine(){
    return (1.-smoothstep(1.,2.,mood))*(1.-.43*clouds);
}

vec3 daylight(vec2 uv){
    vec3 blue=palette(vec3(.28,.68,.914),vec3(.55,.55,.84),vec3(.57,.73,.8));
    vec3 air=palette(vec3(.89,.964,.984),vec3(1.,.836,.731),vec3(.88,.937,.952));
    vec3 gold=palette(vec3(1.,.945,.751),vec3(1.,.664,.449),air);
    vec3 sky=mix(air,blue,1.-exp(-4.7*uv.y));
    float dist=distance(uv,sun);
    sky=mix(sky,gold,shine()*(.88*exp(-6.5*dist)+.15*exp(-3.*dist)));
    sky=mix(sky,vec3(1.,.999,.907),shine()*exp(-max(0.,dist-.033)*37.));
    // An octagonal disc, on the same small grid as the cloud edges.
    vec2 p=abs((floor((uv-sun)/.003)+.5)*.003);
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
    vec3 sea=mix(rim,bay,1.-exp(-7.*y));
    sea=mix(sea,deep,1.-exp(-1.45*y));
    float offset=(film.r-.612)*min(opacity,1.);
    float band=floor(y*324.);
    vec2 mirror=vec2(uv.x+offset*.043+.006*sin(.83*band),y*.97+.002*cos(.66*band));
    sea=mix(sea,addIslands(sea,mirror,mood,sun),.5*(1.-smoothstep(0.,.11,y)));
    float lane=abs(uv.x-sun.x+offset*.105);
    float width=.063+.24*y;
    float glimmer=exp(-lane/width)*(1.-smoothstep(.06,.68,y));
    vec3 gold=palette(vec3(1.,.975,.807),vec3(1.,.765,.531),rim);
    sea=mix(sea,gold,shine()*(glimmer*.88+.16*exp(-5.*lane-7.*y)));
    float fleck=smoothstep(.045,.26,offset)*glimmer;
    return mix(sea,vec3(1.,1.,.95),clamp(shine()*fleck*1.55,0.,1.));
}

float rect(vec2 point, vec2 halfSize,float feather){
    vec2 q=abs(point)-halfSize;
    return 1.-smoothstep(0.,feather,length(max(q,0.)));
}

void main(){
    vec3 ray=normalize(forward+right*pos.x+up*pos.y);
    vec2 uv=view(ray);
    float t=eye.y/max(.00001,-ray.y);
    vec4 surface=texture(field,(ray.xz*t+origin+.5)/vec2(textureSize(field,0)));
    float distanceFade=smoothstep(145.,710.,t);
    surface=mix(surface,vec4(.612,.8,.882,.188),distanceFade);
    if(pass==0){
        vec3 base=proof==1?vec3(.42,.57,.69):
            (ray.y>=0.?daylight(uv):ocean(uv,surface));
        pixel=vec4(base,1.);
        return;
    }
    if(ray.y>=0.)discard;
    vec2 p=eye.xz+ray.xz*t;
    surface.a*=opacity*smoothstep(0.,.065,-ray.y);
    vec2 shadowDir=-(ahead+sun.x*across);
    float shade=(.11+.18*shine())*rect(p-shadowDir*2.4,vec2(42.,30.),1.35)
               +.19*rect(p,vec2(42.,30.),3.);
    shade*=float(showBoard)*min(opacity,1.);
    float a=mix(surface.a,1.,shade);
    pixel=vec4(mix(surface.rgb,vec3(.045,.175,.284),shade/max(a,.0001)),a);
}
