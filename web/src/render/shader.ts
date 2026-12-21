import { localShadow } from './occlusion'
import { direct, local } from './lights'

// Baked skylight already shades every texel. Apply shadow and point lights in
// display RGB, intentionally bypassing Three's default PBR/tone mapping path.
export const vertex = `
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
uniform float octant;
void main(){
  mat4 world = modelMatrix;
  #ifdef USE_INSTANCING
    world = world * instanceMatrix;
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

export const fragment =
  surface +
  `
${localShadow}
uniform vec4 axes[${direct}];
uniform highp sampler2D directions;

void illuminate(vec3 n, vec4 source, vec3 color, vec4 axis,
                inout vec3 light, inout vec3 spill, inout vec3 core, inout float nearest) {
  vec3 d=source.xyz-worldPosition;
  float d2=dot(d,d);
  float r2=source.w*source.w;
  if (d2>=r2) return;
  nearest=min(nearest,d2);
  float dist=sqrt(d2);
  vec3 dir=d/max(.001,dist);
  float ndl=dot(n,dir);
  float diffuse=max(0.,ndl);
  float kind=dot(axis.xyz,axis.xyz);
  bool spot=kind>.65;
  float cone=1.;
  if (spot) {
    float outer=sqrt(kind);
    float inner=cos(acos(clamp(outer,0.,1.))*4./7.);
    cone=smoothstep(outer,inner,dot(-dir,axis.xyz/outer));
  }
  if (kind>.1 && !spot) cone=.76+.24*smoothstep(-1.,.5,-dir.y);
  core+=(color+.12)*(.70*(1.-smoothstep(3.,14.,d2)));
  if (cone<=0. || source.w<=6.) return;
  float visible=shadows?transmission(-d+n*.22,axis.w):1.;
  if (visible==0.) return;
  float edge=1.-d2/r2;
  vec3 incoming=color*cone*visible;
  if (spot) {
    light+=incoming*(.34+2.25*diffuse)*edge*edge;
    return;
  }
  float base=diffuse*edge*edge/(1.+d2/210.);
  light+=incoming*base*mix(.24,1.,smoothstep(20.,180.,d2));
  float range=7.+max(0.,dist-7.)*.5;
  float soft=mix(diffuse,.5+.5*ndl,.5*smoothstep(49.,400.,d2));
  float wide=soft*edge*edge/(1.+range*range/210.);
  spill+=incoming*max(0.,wide-base)*(opacity<1.?2.2:1.);
}

void main() {
  vec4 texel = texture2D(atlas,faceUV);
  vec3 n = normalize(worldNormal);
  // Leave a faint modeling light for editing when all environmental light is off.
  vec3 light = vec3(.08+.47*ambientLight);
  if (shadows) light *= shadowFactor(n);
  vec3 core=vec3(0.), spill=vec3(0.);
  float nearest=1.e6;
  if (lightCount<=${direct}) {
    for (int i=0; i<${direct}; i++) {
      if (i>=lightCount) break;
      illuminate(n,posRange[i],lightColor[i],axes[i],light,spill,core,nearest);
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
      vec4 axis=texelFetch(directions,ivec2(idx%256,idx/256),0);
      illuminate(n,source,data.rgb,axis,light,spill,core,nearest);
      addr.x+=2;
    }
  }
  vec3 surface=texel.rgb*tint*(light+spill*smoothstep(49.,169.,nearest));
  float peak=max(surface.r,max(surface.g,surface.b));
  if (peak>.78) surface*=(.78+.2*(1.-exp(-5.*(peak-.78))))/peak;
  vec3 c=surface+core;
  gl_FragColor=vec4(min(c,.8)+.2*(1.-exp(-max(c-.8,vec3(0.))*5.)),texel.a*opacity);
}
`
