// One angular texel per 1/2048 turn. The same map supplies the reflection.
uniform sampler2D relief;
const float TAU=6.28318530718;
vec3 addIslands(vec3 sky, vec2 uv, float mood, vec2 sun) {
    if(uv.y<0. || uv.y>=.28)return sky;
    vec4 info=texture(relief,vec2(uv.x/TAU,uv.y*2048./(TAU*96.)));
    if(info.r==0.)return sky;
    // landscape.py stores snow in the low bit of the material channel.
    info.a=mod(round(info.b*255.),2.);
    info.b-=info.a/255.;
    float depth=info.r;
    float facet=(info.g-.502)*1.5;
    float facing=smoothstep(-.13,.13,sin(sun.x-uv.x));
    float light=.5+facet*(facing-.5);
    float fog=1.-smoothstep(0.,.112,uv.y);
    vec3 base=vec3(.34,.63,.78), tint=vec3(.54,.82,.90);
    vec3 tree=vec3(.215,.57,.62);
    vec3 snow=vec3(.92,.978,1.);
    if(mood==1.){
        base=vec3(.49,.416,.656);tint=vec3(.982,.742,.717);tree=vec3(.341,.32,.529);
    }else if(mood==2.){
        base=vec3(.45,.62,.70);tint=vec3(.82,.885,.915);tree=vec3(.328,.51,.566);
    }else if(mood==3.){
        base=vec3(.065,.098,.244);tint=vec3(.164,.25,.438);tree=vec3(.044,.081,.19);
        snow=vec3(.52,.704,.91);
    }else if(mood==4.){
        base=vec3(.225,.405,.526);tint=vec3(.415,.609,.677);tree=vec3(.142,.339,.397);
    }else if(mood==5.){
        base=vec3(.476,.591,.775);tint=vec3(.809,.852,.953);tree=vec3(.35,.537,.688);
        snow=vec3(1.,.984,.962);
    }
    vec3 stone=mix(base,tint,.10+.60*light);
    if(info.b>.07)stone=mix(stone,tree,info.b>.40?.43:(info.b>.23?.72:.4));
    if(info.b>.55)stone=mix(tint,snow,.58+.29*facet);
    if(mood==5. && info.a>.5)stone=mix(tint,snow,.2+.8*light);
    float opacity=.40+.59*depth-.18*fog;
    if(mood==2.)opacity*=.59;
    if(mood==3.)opacity+=.12;
    if(mood==4.)opacity*=.85;
    if(mood==5. && info.a>.5)opacity=info.b>.23?.56:.9;
    vec3 haze=mix(tint,sky,mood==3.?.1:.41);
    return mix(haze,stone,opacity);
}
