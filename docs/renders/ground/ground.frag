#version 150
in vec2 pos;
out vec4 pixel;
uniform sampler2D field;
uniform vec3 forward, right, up, eye;
uniform vec2 origin, cloudOffset;
uniform float opacity;
uniform int pass, showBoard, proof;

// Stepped cloud silhouettes on a distant layer of the sky, independent of
// the ground's projection. They stay visible through the thin film.
float cloud(vec2 p) {
    vec2 q=floor(p);
    float edge=max(abs(q.x+1.)-17.,abs(q.y)-1.);
    edge=min(edge,max(abs(q.x-2.)-13.,abs(q.y-2.)-1.));
    edge=min(edge,max(abs(q.x-4.)-6.,abs(q.y-4.)-1.));
    edge=min(edge,max(abs(q.x+6.)-4.,abs(q.y-3.)-1.));
    edge=min(edge,max(abs(q.x+18.)-6.,abs(q.y+1.)));
    edge=min(edge,max(abs(q.x-11.)-7.,abs(q.y+2.)));
    edge=min(edge,max(abs(q.x-22.)-2.,abs(q.y)));
    return step(edge,0.)*(.8+.05*q.y);
}

vec3 sky(vec3 d) {
    vec3 horizon=vec3(.846,.901,.962);
    vec3 apex=vec3(.313,.45,.753);
    vec3 low=vec3(.347,.492,.663);
    float light=smoothstep(-.6,.65,-d.x);
    vec3 base=mix(horizon,d.y>0.0?apex:low,1.-exp(-2.5*abs(d.y)))+
        vec3(.071,.043,.021)*light;
    vec2 farPlane=eye.xz+d.xz*((d.y>0.?148.-eye.y:124.+eye.y)/max(abs(d.y),.001));
    vec2 q=vec2(dot(farPlane,vec2(.87727,-.48)),dot(farPlane,vec2(.48,.87727)));
    vec2 cell=mod(q/3.+cloudOffset+vec2(1.,2.),vec2(188.,103.));
    float cover=cloud(cell-vec2(44.,29.))+.68*cloud((cell-vec2(125.,80.))*.72)
        +.64*cloud((cell-vec2(142.,23.))*1.47);
    if(d.y>0.){
        vec2 patch=vec2(dot(d.xz,vec2(.87727,-.48)),d.y)*132.;
        cover=.9*cloud(patch-vec2(-34.,10.))+.7*cloud((patch-vec2(49.,7.))*1.45);
    }
    return mix(base,vec3(.964,.981,1.),cover*smoothstep(.02,.12,abs(d.y))*(d.y>0.?.55:.17));
}

float rect(vec2 point, vec2 halfSize,float feather){
    vec2 q=abs(point)-halfSize;
    return 1.-smoothstep(0.,feather,length(max(q,0.)));
}

void main(){
    vec3 ray=normalize(forward+right*pos.x+up*pos.y);
    if(pass==0){
        pixel=vec4(proof==1?vec3(.42,.57,.69):sky(ray),1.);
        return;
    }
    if(ray.y>=0.) discard;
    // Analytic intersection with y = 0. No far edge or mesh at the horizon.
    float t=eye.y/(-ray.y);
    vec2 p=eye.xz+ray.xz*t;
    vec2 uv=(ray.xz*t+origin+.5)/vec2(textureSize(field,0));
    vec4 surface=texture(field,uv);
    float distanceFade=smoothstep(130.,790.,t);
    surface=mix(surface,vec4(.34,.53,.65,.185),distanceFade);
    surface.a*=opacity*smoothstep(0.,.085,-ray.y);
    float shade=.36*rect(p-vec2(1.15,.69),vec2(42.,30.),.85)
               +.16*rect(p,vec2(42.,30.),3.2);
    // Compose the contact shadow over glass in straight alpha.
    shade*=float(showBoard)*min(opacity,1.);
    float a=mix(surface.a,1.,shade);
    pixel=vec4(mix(surface.rgb,vec3(.045,.115,.217),shade/max(a,.0001)),a);
}
