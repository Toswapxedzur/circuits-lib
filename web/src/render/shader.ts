import { opticalResponse } from './surfaceAppearance'
import { baseboardSurface } from './baseboard'
import { emittedExposure, exposure, ambientResponse } from './lights'

// Baked skylight already shades every texel. Apply sky and detector shading in
// display RGB, intentionally bypassing Three's default PBR/tone mapping path.
export const vertex = `
#ifdef BASEBOARD
  varying vec3 panelPoint;
  varying vec3 panelNormal;
#endif
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
varying vec4 detector;
#ifdef EMITTER
  varying vec3 localPoint;
  varying vec3 radiance;
  varying float front;
#elif defined(USE_INSTANCING_COLOR) && !defined(FIBRE)
  attribute float sensor;
#endif
uniform float octant;
void main(){
  #ifdef BASEBOARD
    #ifdef USE_INSTANCING
      panelPoint=(instanceMatrix*vec4(position,1.)).xyz;
      panelNormal=mat3(instanceMatrix)*normal;
    #else
      panelPoint=(modelMatrix*vec4(position,1.)).xyz;
      panelNormal=normal;
    #endif
  #endif
  mat4 world = modelMatrix;
  #ifdef USE_INSTANCING
    world = world * instanceMatrix;
  #endif
  detector = vec4(0.);
  #ifdef EMITTER
    localPoint=position;
    radiance=instanceColor;
    front=normal.z;
    #ifdef TREE_TIPS
      // Unit beads are grid-aligned boxes. The sloped fibre quads that
      // join them have off-grid vertices and a softer side glow.
      front=step(abs(position.y-floor(position.y+.5)),.0001);
    #endif
  #elif defined(FIBRE)
    detector=vec4(instanceColor,0.);
  #elif defined(USE_INSTANCING_COLOR)
    detector = vec4(instanceColor, sensor);
  #endif
  vec4 wp = world * vec4(position,1.);
  #ifdef PLAYER
    faceUV = uv;
  #else
    faceUV = vec2(uv.x,(octant+uv.y)*.25);
  #endif
  worldPosition = wp.xyz;
  worldNormal = mat3(world)*normal;
  gl_Position = projectionMatrix * (viewMatrix * wp);
}
`

export const preview = `
varying vec2 faceUV;
uniform sampler2D atlas;
uniform vec4 tint;
void main() {
  vec4 texel = texture2D(atlas,faceUV);
  // Blend toward red so dark and blue parts also read as blocked.
  gl_FragColor = vec4(mix(texel.rgb,vec3(1.,.08,.06),1.-tint.g),texel.a*tint.a);
}
`

export const surface = `
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
varying vec4 detector;
uniform sampler2D atlas;
#ifdef EMITTER
  uniform vec4 aperture;
  varying vec3 localPoint;
  varying vec3 radiance;
  varying float front;
#endif
uniform float opacity;
uniform vec3 tint;
uniform float ambientLight;
uniform vec2 weather;
uniform bool shadows;
uniform vec3 sun;
uniform mat4 sunProjection;
uniform highp sampler2D shadowDepth;

float shadowFactor(vec3 n) {
  vec4 clip = sunProjection * vec4(worldPosition,1.);
  vec3 p = clip.xyz / clip.w * .5 + .5;
  if (any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
  float bias = .0016 * max(2. - max(dot(n,sun),0.), .65/max(abs(dot(n,sun)),.05));
  float light = 0.;
  vec2 texel = 1./vec2(textureSize(shadowDepth,0));
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) {
    float stored = texture2D(shadowDepth,p.xy+vec2(x,y)*texel).r;
    light += step(p.z-bias,stored);
  }
  return .45 + .55*light/9.;
}

`

export const fragment =
  surface +
  `
${baseboardSurface}
${opticalResponse}
void main() {
  vec3 n = normalize(worldNormal);
  #ifdef BASEBOARD
    vec4 texel = boardTexel();
  #else
    vec4 texel = texture2D(atlas,faceUV);
  #endif
  vec3 light = vec3(.08+${ambientResponse * exposure}*ambientLight);
  #ifdef BASEBOARD
    // Keep the raised posts distinct without clipping their lightest texels.
    light += ((panelPoint.y > .0001 || panelPoint.y < -2.0001) ? .22*abs(n.y) : .085) * ambientLight;
  #endif
  float visibility=shadows?shadowFactor(n):1.;
  #ifdef PLAYER
    // The D4 skin carries paint only. Give each moving face a sky and sun
    // response in place of the kit's baked directional lighting.
    light *= .93 + .14*n.y + .32*max(0., dot(n,sun));
  #endif
  if(weather.x>=0.){
    // Design's Open Bay light and bounce affect ambient paint only.
    float dusk=float(weather.x==1.);
    float mist=weather.x==4.?.87:weather.x==5.?.62:float(weather.x==2.);
    float soft=mix(abs(n.y)<.5?.74:.46,.94,max(mist,.41*weather.y));
    light*=mix(visibility,1.,soft);
    light*=mix(mix(vec3(1.),vec3(1.09,.93,.91),dusk),vec3(.94,.98,1.01),mist);
    float facing=max(0.,dot(n,sun))*visibility*ambientLight;
    vec3 bounce=mix(vec3(.47,.81,1.),vec3(.76,.61,.96),dusk);
    light+=bounce*(.045+.045*mist)*ambientLight;
    light+=vec3(1.,.75,.42)*facing*(1.-mist)*(.07+.11*dusk)*(1.-weather.y*.65);
    if(weather.x==3.)light=light*vec3(.56,.68,.91)+vec3(.052,.117,.194)*facing;
    if(weather.x==4.)light*=vec3(.815,.914,.95);
    if(weather.x==5.)light=mix(light,vec3(.91,.92,1.)*ambientLight,.068);
  }else light*=visibility;
  if(detector.w>.999) light=vec3(.08)+detector.rgb*${exposure};
  vec3 surface=texel.rgb*tint*light;
  applyOptics(surface,n,light,texel.a);
  #if defined(TREE_TIPS) || defined(GUIDE_END) || defined(FIBRE)
    // Radiance is supplied only by conducted rays. Combine it with the
    // painted jacket before blending so an unpowered path stays clear.
    #if defined(FIBRE)
      vec3 carried = detector.rgb;
    #elif defined(TREE_TIPS)
      float bead = step(aperture.y-.001,localPoint.y)*step(.999,front);
      vec3 carried = radiance*mix(1.,3.,bead)*step(8.001,localPoint.y);
    #else
      vec3 carried = radiance*(.55+.45*step(aperture.x-.001,localPoint.x));
    #endif
    vec3 glow = carried*${emittedExposure};
    float strength = 1.-exp(-max(glow.r,max(glow.g,glow.b)));
    surface = surface*(1.-.7*strength)+glow*(.36+.64*texel.rgb);
    texel.a = mix(texel.a,1.,strength);
  #elif defined(EMITTER)
    vec3 q=localPoint-aperture.xyz;
    bool windowFace=aperture.z>0.;
    vec2 edge=abs(windowFace?q.xy:q.xz);
    bool onFace=windowFace ? (front>.99 && abs(q.z)<.001) : q.y>=0.;
    bool exposed=onFace && max(edge.x,edge.y)<=aperture.w+.001;
    if(exposed) surface+=(.36+.64*texel.rgb)*radiance*${emittedExposure};
  #endif
  float peak=max(surface.r,max(surface.g,surface.b));
  if (peak>.78) surface*=(.78+.2*(1.-exp(-5.*(peak-.78))))/peak;
  vec3 c=surface;
  gl_FragColor=vec4(min(c,.8)+.2*(1.-exp(-max(c-.8,vec3(0.))*5.)),texel.a*opacity);
}
`
