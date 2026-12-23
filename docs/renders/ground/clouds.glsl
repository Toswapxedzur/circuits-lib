// Half-ellipses share a waterline so the tops billow and the bases stay flat.
// Dimensions below are in sky pixels, each .004 units across.
float cloudCrest(float x, float center, float radius, float height) {
    float t = (x - center) / radius;
    return height * sqrt(max(0., 1. - t * t));
}

// Each bank returns its coverage and the fraction lit by the sun.
vec2 cloudBank(vec2 p, float top, float strength, float sunward) {
    float base = -cloudCrest(p.x, 3., 23., 2.2);
    if (top <= 0. || p.y < base || p.y > top) return vec2(0.);
    float rim = 1. - smoothstep(1., 4., top - p.y);
    float light = smoothstep(-1., 8., p.y + .13 * sunward * p.x);
    return vec2(strength, mix(light, 1., .65 * rim));
}

vec3 addClouds(vec3 sky, vec2 uv, float amount, float mood, vec2 sun) {
    if (amount <= 0. || uv.y < .065 || uv.y > .285) return sky;
    float band=uv.x*5./TAU;
    float phase=floor(band+.5);
    float local=fract(band+.5)-.5;
    float reverse=abs(phase)==1.?-1.:1.;
    float stretch=1.+.21*sin(phase*2.4);
    vec2 p=floor(vec2(local*reverse*466.,uv.y*250.*stretch)
                -vec2(24.*sin(phase*3.7),8.+7.*sin(phase*TAU/5.)))+.5;
    float side=reverse*clamp(6.*sin(sun.x-uv.x),-1.,1.);

    // Sunlit western shelf, with a trailing wisp above the sun.
    vec2 q = p - vec2(-144., 37.);
    float top = max(cloudCrest(q.x, -2., 38., 5.), cloudCrest(q.x, -9., 18., 15.));
    top = max(top, cloudCrest(q.x, 8., 13., 10.));
    top = max(top, cloudCrest(q.x, 20., 9., 6.));
    vec2 bank = cloudBank(q, top, abs(phase)==2.?.23:.92, side);

    // A lower bank opposite the sun. The broad base reaches toward the board.
    q = p - vec2(106., 32.);
    top = max(cloudCrest(q.x, -5., 43., 4.), cloudCrest(q.x, -20., 12., 7.));
    top = max(top, cloudCrest(q.x, -6., 14., 12.));
    top = max(top, cloudCrest(q.x, 8., 15., 17.));
    top = max(top, cloudCrest(q.x, 23., 11., 8.));
    bank += cloudBank(q, top, phase==1.?.08:1., side);

    // Thinner, more distant fragments leave the central sky open.
    q = p - vec2(-56., 21.);
    top = max(cloudCrest(q.x, 0., 28., 2.), cloudCrest(q.x, -6., 10., 5.));
    bank += cloudBank(q, top, .52, side);
    float wisp = max(cloudCrest(p.x, 65., 23., 1.7) - abs(p.y - 58.),
                     cloudCrest(p.x, 84., 15., 1.) - abs(p.y - 57.));
    wisp = max(wisp, cloudCrest(p.x, -99., 8., 1.) - abs(p.y - 51.5));
    wisp = max(wisp, cloudCrest(p.x, 59., 10., 1.) - abs(p.y - 30.5));
    if (wisp > 0.) bank = vec2(.48, .86);

    // At high cover, a second layer builds over the bay from the left.
    float extra = smoothstep(.54,1.,amount);
    vec2 cap = p - vec2(-37.,37.);
    float top2 = max(cloudCrest(cap.x, -2., 51., 4.),cloudCrest(cap.x,-16.,19.,11.));
    top2 = max(top2,cloudCrest(cap.x,4.,23.,15.));
    top2 = max(top2,cloudCrest(cap.x,23.,18.,8.));
    vec2 bank2 = cloudBank(cap,top2,.8,side);
    if (bank2.x>0.)bank=mix(bank,bank2,extra);
    if (p.y>44.&&p.y<48.&&abs(p.x-25.)<17.-3.*abs(p.y-46.))bank=vec2(.46*extra,.9);

    float peach = max(0., 1. - abs(mood - 1.));
    float mist = smoothstep(1., 2., mood);
    vec3 shade = mix(vec3(.76, .90, .98), vec3(.96, .79, .77), peach);
    vec3 white = mix(vec3(1., 1., .97), vec3(1., .96, .83), peach);
    shade = mix(shade, vec3(.78, .85, .89), mist);
    white = mix(white, vec3(.97, .99, 1.), mist);
    float clearSun=mix(smoothstep(.048, .103, distance(uv, sun)),1.,mist);
    if(mood==3.){
        shade=vec3(.16,.237,.41);white=vec3(.35,.485,.72);
        clearSun=smoothstep(.043,.096,distance(uv,sun));
    }else if(mood==4.){
        shade=vec3(.305,.425,.536);white=vec3(.473,.588,.673);
    }else if(mood==5.){
        shade=vec3(.836,.851,.931);white=vec3(1.,.985,.988);
    }
    return mix(sky, mix(shade, white, bank.y), sqrt(amount) * bank.x * clearSun);
}
