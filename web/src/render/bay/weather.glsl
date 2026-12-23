// Extra Open Bay presets. Keep the original angular grid for sky silhouettes.
uniform float seconds;

vec3 midnight(vec2 uv){
    vec3 horizon=vec3(.35,.54,.75);
    vec3 sky=mix(horizon,vec3(.038,.061,.20),1.-exp(-13.*uv.y));
    sky+=vec3(.115,.032,.105)*exp(-6.*abs(uv.x-.32)-10.*uv.y);
    const vec2 stars[24]=vec2[24](
        vec2(-202,47),vec2(-173,64),vec2(-166,37),vec2(-147,40),
        vec2(-122,26),vec2(-86,54),vec2(-61,35),vec2(-54,62),
        vec2(-40,56),vec2(-29,60),vec2(-14,40),vec2(-18,26),
        vec2(19,49),vec2(29,67),vec2(32,41),vec2(57,30),
        vec2(61,53),vec2(85,44),vec2(110,65),vec2(122,60),
        vec2(134,36),vec2(154,69),vec2(181,54),vec2(195,43)
    );
    vec2 p=floor(vec2((fract(uv.x*5./TAU+.5)-.5)*420.,uv.y/.003));
    for(int i=0;i<24;i++){
        vec2 d=abs(p-stars[i]);
        if(max(d.x,d.y)<.5)sky+=vec3(.89,.94,1.)*(.41+.18*mod(float(i),3.));
    }
    float glow=length(discOffset);
    sky+=vec3(.20,.36,.46)*exp(-18.*max(0.,glow-.031));
    vec2 m=floor(discOffset/.003)+.5;
    if(length(m)<12.5 && length(m-vec2(5.,4.))>11.5)sky=vec3(.94,1.,1.);
    return sky;
}

vec3 weatherSky(vec2 uv){
    if(mood==3.)return midnight(uv);
    float high=1.-exp(-9.*uv.y);
    float glow=exp(-7.*length(discOffset));
    if(mood==4.){
        vec3 sky=mix(vec3(.76,.897,.898),vec3(.22,.34,.48),high);
        // A low, wide underside with only a few stepped changes in height.
        vec2 p=floor(uv/.004);
        float h=42.+floor(5.*sin(10.*uv.x)+2.*cos(20.*uv.x)+3.*sin(2.*uv.x));
        float shelf=smoothstep(h-1.,h+12.,p.y)*.28+step(h,p.y)*.17;
        return mix(sky,vec3(.18,.28,.41),shelf*clouds)+vec3(.14,.15,.136)*glow;
    }
    vec3 sky=mix(vec3(.99,.918,.902),vec3(.52,.638,.814),high);
    sky=mix(sky,vec3(1.,.92,.83),glow*.86);
    vec2 disc=abs((floor(discOffset/.003)+.5)*.003);
    if(max(max(disc.x,disc.y),.707107*(disc.x+disc.y))<.028)
        sky=mix(sky,vec3(1.,.987,.95),.72);
    return sky;
}

// Use a stable cell offset for whole drops. Each layer travels at one speed.
vec3 offsets(vec2 cell){
    vec3 v=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
    v+=dot(v,v.yzx+33.33);
    return fract((v.xxy+v.yzz)*v.zyx);
}
float fall(vec2 point,float layer){
    bool rain=mood==4.;
    vec2 size=rain?vec2(24.+5.*layer,38.+7.*layer):vec2(21.+6.*layer,20.+8.*layer);
    vec2 p=floor(point)+.5;
    p.x-=rain?p.y*.31:3.*sin(.034*p.y+seconds*1.1+layer);
    // Stagger the columns so a sweeping row of drops never forms.
    p.y+=size.y*fract(floor(p.x/size.x)*.618+layer*.45);
    p.y+=seconds*(rain?132.+layer*71.:13.+layer*11.);
    vec3 seed=offsets(floor(p/size)+layer*57.+18.);
    vec2 d=abs(mod(p,size)-size*mix(vec2(.065,.18),vec2(.935,.82),seed.xy));
    float extent=rain?2.+layer*2.2+seed.z*2.:.60+layer*.53;
    if(d.x>(rain?.50:.60+.53*layer) || d.y>extent)return 0.;
    return (.44+.56*seed.z)*(rain?.41:1.16)*(.62+.38*layer);
}

float ripples(vec2 world){
    vec2 grid=world/16.;
    vec3 seed=offsets(mod(floor(grid),42.)+16.);
    vec2 d=abs(fract(grid)-(.29+.42*seed.xy));
    float age=fract(seconds*1.35+seed.z);
    float arc=max(max(d.x,d.y),.735*(d.x+d.y));
    float line=1.-smoothstep(.009,.035,abs(arc-(.04+.22*age)));
    return line*(1.-age)*smoothstep(.26,.68,seed.x)*smoothstep(0.,.12,age);
}
