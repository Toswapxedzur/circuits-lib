// Coordinates are in sky pixels, measured outward from the middle of the bay.
// Each summit has two independent slopes and a diagonal fold down its face.
void islandPeak(inout vec2 ridge, vec2 p, vec2 summit, vec2 slopes, float fold) {
    float dx = p.x - summit.x;
    float h = summit.y - max(-dx * slopes.x, dx * slopes.y);
    if (h > ridge.x)
        ridge = vec2(h, dx - fold * (summit.y - p.y));
}

vec3 addIslands(vec3 sky, vec2 uv, float mood, vec2 sun) {
    if (uv.y < 0. || uv.y > .12 || abs(uv.x) < .14) return sky;
    vec2 p = floor(vec2(abs(uv.x), uv.y) / .003) + .5;
    vec2 farRidge = vec2(0.), nearRidge = vec2(0.);

    if (uv.x < 0.) {
        islandPeak(farRidge, p, vec2( 92.,  9.), vec2(.33, .6),  .54);
        islandPeak(farRidge, p, vec2(127., 18.), vec2(.49, .7), -.33);
        islandPeak(farRidge, p, vec2(158., 28.), vec2(.56, .9),  .41);
        islandPeak(farRidge, p, vec2(170., 22.), vec2(1.1, .4), -.25);
        islandPeak(farRidge, p, vec2(211., 26.), vec2(.47, .8),  .32);
        islandPeak(nearRidge, p, vec2(148.,  8.), vec2(.24, .4), -.54);
        islandPeak(nearRidge, p, vec2(190., 18.), vec2(.35, .6),  .62);
        islandPeak(nearRidge, p, vec2(223., 14.), vec2(.33, .5), -.48);
    } else {
        islandPeak(farRidge, p, vec2( 81.,  7.), vec2(.24, .4), -.72);
        islandPeak(farRidge, p, vec2(110., 16.), vec2(.53, .5),  .33);
        islandPeak(farRidge, p, vec2(147., 24.), vec2(.48, .9), -.55);
        islandPeak(farRidge, p, vec2(173., 37.), vec2(.81, .6),  .36);
        islandPeak(farRidge, p, vec2(201., 28.), vec2(.68, .9), -.44);
        islandPeak(nearRidge, p, vec2(123.,  9.), vec2(.23, .6),  .57);
        islandPeak(nearRidge, p, vec2(161., 14.), vec2(.29, .4), -.62);
        islandPeak(nearRidge, p, vec2(211., 23.), vec2(.36, .6),  .43);
    }

    bool front = p.y <= nearRidge.x;
    if (!front && p.y > farRidge.x) return sky;
    float facet = front ? nearRidge.y : farRidge.y;
    float lightSide = smoothstep(-.08, .08, sun.x - uv.x);
    float lit = mix(1. - lightSide, lightSide, step(0., facet * sign(uv.x)));
    float mist = clamp(mood - 1., 0., 1.);
    vec3 stone = mix(vec3(.29, .56, .72), vec3(.55, .46, .62), min(mood, 1.));
    stone = mix(stone, vec3(.42, .57, .64), mist);
    float density = (front ? .53 : .35) - .10 * lit;
    density *= (.67 + .33 * smoothstep(0., 16., p.y)) * (1. - .34 * mist);
    if(mood==3.){
        stone=vec3(.044,.072,.222)+lit*vec3(.032,.074,.118);
        density=front?.81:.57;
    }else if(mood==4.){
        stone=vec3(.16,.346,.43)+.12*lit;
        density=front?.52:.32;
    }else if(mood==5.){
        stone=vec3(.38,.509,.73)+.117*lit;
        density=front?.41:.58;
        float line=17.+floor(2.*sin(.54*p.x)+3.*sin(.22*p.x));
        if(!front && p.y>line){
            stone=mix(vec3(.834,.89,.985),vec3(1.,.99,.97),lit);
            density=.88;
        }
    }
    return mix(sky, stone, density);
}
