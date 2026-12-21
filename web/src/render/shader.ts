import { opticalResponse } from './surfaceAppearance'
import { baseboardSurface } from './baseboard'
import { localShadow } from './occlusion'
import { attenuation } from '../lightPaths'
import { direct, local, profile, nearPlane, exposure, ambientResponse } from './lights'

// Baked skylight already shades every texel. Apply shadow and point lights in
// display RGB, intentionally bypassing Three's default PBR/tone mapping path.
export const vertex = `
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
varying vec4 detector;
#ifdef USE_INSTANCING_COLOR
  attribute float sensor;
#endif
uniform float octant;
void main(){
  mat4 world = modelMatrix;
  #ifdef USE_INSTANCING
    world = world * instanceMatrix;
  #endif
  detector = vec4(0.);
  #ifdef USE_INSTANCING_COLOR
    detector = vec4(instanceColor, sensor);
  #endif
  vec4 wp = world * vec4(position,1.);
  faceUV = vec2(uv.x,(octant+uv.y)*.25);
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
  gl_FragColor = texture2D(atlas,faceUV)*tint;
}
`

export const surface = `
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
varying vec4 detector;
uniform sampler2D atlas;
uniform float opacity;
uniform vec3 tint;
uniform float ambientLight;
uniform bool shadows;
uniform vec3 sun;
uniform mat4 sunProjection;
uniform highp sampler2D shadowDepth;
uniform int lightCount;
uniform vec4 posRange[${direct}];
uniform vec3 lightColor[${direct}];
uniform highp sampler2D grid;
uniform float cellSize;

float shadowFactor(vec3 n) {
  vec4 clip = sunProjection * vec4(worldPosition,1.);
  vec3 p = clip.xyz / clip.w * .5 + .5;
  if (any(lessThan(p,vec3(0.))) || any(greaterThan(p,vec3(1.)))) return 1.;
  float bias = .0016 * (2. - max(dot(n,sun),0.));
  float light = 0.;
  vec2 texel = 1./vec2(textureSize(shadowDepth,0));
  for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) {
    float stored = texture2D(shadowDepth,p.xy+vec2(x,y)*texel).r;
    light += step(p.z-bias,stored);
  }
  return .45 + .55*light/9.;
}

`

// The same smooth cone and finite range are sampled by surfaces and air.
// The transport solver evaluates them at receiver and bounce locations.
export const falloff = `
float rangeWeight(float d2, float radius) {
  float edge=max(0.,1.-d2/(radius*radius));
  return edge*edge;
}
uniform float extinction;
float intensity(float d2, float radius, float cosine, int kind, float inner, float outer) {
  float edge=rangeWeight(d2,radius)*exp(-extinction*sqrt(d2));
  float angular=outer<=-1. ? 1. : smoothstep(outer,inner,cosine);
  if(kind==${profile.spot}) return edge*angular;
  float falloff=edge/(1.+d2/${(attenuation.distance ** 2).toFixed(6)});
  if(kind==${profile.led}) angular=mix(angular,1.,${attenuation.ledFloor}*min(1.,2.*(1.-outer)));
  return falloff*(kind==${profile.bounce}?max(0.,cosine):angular);
}
`

export const fragment =
  surface +
  `
${baseboardSurface}
${opticalResponse}
${localShadow}
${falloff}
uniform vec4 axes[${direct}];
uniform vec4 profiles[${direct}];
uniform highp sampler2D directions;

void illuminate(vec3 n, vec4 source, vec3 color, vec4 axis, vec4 profile,
                inout vec3 light, inout vec3 core) {
  vec3 delta=worldPosition-source.xyz;
  float d2=dot(delta,delta);
  if (d2>=source.w*source.w) return;
  color *= ${exposure};
  int kind=int(profile.x);
  bool directSource=profile.w>0.;
  bool spot=kind==${profile.spot};
  if (directSource) {
    float peak=max(color.r,max(color.g,color.b));
    float size=max(.5,profile.w);
    core+=(color+.12*peak)*(.70*(1.-smoothstep(.32*size*size,2.*size*size+6.,d2)));
  }
  // A laser only has a luminous aperture. Its ray and surface hits are
  // separate instanced quads drawn from the complete set of traced segments.
  if (kind==${profile.laser}) return;
  vec3 dir=delta*inversesqrt(max(.0001,d2));
  float cosine=dot(dir,axis.xyz);
  float power=intensity(d2,source.w,cosine,kind,profile.y,profile.z);
  if (power<=0.) return;
  float clipNear=directSource ? (spot ? ${nearPlane.surface} : ${nearPlane.package}.) : -profile.w;
  float ndl=dot(n,-dir);
  // Bias grazing lookups by the projected shadow texel footprint. A fixed
  // offset causes alternating dark bands on the floor of a reflected cone.
  float texel=12.*max(abs(delta.x),max(abs(delta.y),abs(delta.z)))/float(textureSize(localDepth,0).x);
  float bias=.18+texel*sqrt(max(0.,1.-ndl*ndl));
  power*=transmission(delta+n*bias,axis.w,clipNear);
  // The translucent plate scatters grazing light more than molded plastic.
  float diffuse=max(0.,ndl);
  float wrap=mix(diffuse,.5+.5*ndl,.5*smoothstep(49.,400.,d2));
  #ifdef BASEBOARD
    float scatter = face[0].a < 1. ? 1.4 : 1.;
  #else
    float scatter = opacity < 1. ? 1.4 : 1.;
  #endif
  float response=spot ? .21+1.36*diffuse : wrap*scatter;
  if (directSource && !spot) response*=mix(.24,1.,smoothstep(20.,180.,d2));
  light+=color*power*response;
}

void main() {
  vec3 n = normalize(worldNormal);
  #ifdef BASEBOARD
    vec4 texel = boardTexel(n);
  #else
    vec4 texel = texture2D(atlas,faceUV);
  #endif
  vec3 light = vec3(.08+${ambientResponse * exposure}*ambientLight);
  #ifdef BASEBOARD
    // Keep the raised posts distinct without clipping their lightest texels.
    light += (worldPosition.y > 0. ? .22*max(0.,n.y) : .085) * ambientLight;
  #endif
  if (shadows) light *= shadowFactor(n);
  vec3 core=vec3(0.);
  if (detector.w>.999) {
    // Keep the active face faithful even when there are more projectors
    // than shadow maps or when the user turns off decorative shadows.
    light=vec3(.08)+detector.rgb*${exposure};
  } else if (lightCount<=${direct}) {
    for (int i=0; i<${direct}; i++) {
      if (i>=lightCount) break;
      illuminate(n,posRange[i],lightColor[i],axes[i],profiles[i],light,core);
    }
  } else {
    ivec2 dims = textureSize(grid,0)/ivec2(${local * 2},1);
    ivec2 cell = clamp(ivec2(floor(worldPosition.xz/cellSize)),ivec2(0),dims-1);
    ivec2 addr = cell*ivec2(${local * 2},1);
    for (int i=0; i<${local}; i++) {
      vec4 source = texelFetch(grid,addr,0);
      if (source.w==0.) break;
      vec4 data=texelFetch(grid,addr+ivec2(1,0),0);
      int idx=int(data.w);
      ivec2 attr=ivec2((idx%256)*2,idx/256);
      vec4 axis=texelFetch(directions,attr,0);
      vec4 shape=texelFetch(directions,attr+ivec2(1,0),0);
      illuminate(n,source,data.rgb,axis,shape,light,core);
      addr.x+=2;
    }
  }
  vec3 surface=texel.rgb*tint*light;
  applyOptics(surface,n,light,texel.a);
  float peak=max(surface.r,max(surface.g,surface.b));
  if (peak>.78) surface*=(.78+.2*(1.-exp(-5.*(peak-.78))))/peak;
  vec3 c=surface+core;
  gl_FragColor=vec4(min(c,.8)+.2*(1.-exp(-max(c-.8,vec3(0.))*5.)),texel.a*opacity);
}
`
