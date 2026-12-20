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

export const fragment = `
varying vec2 faceUV;
varying vec3 worldPosition;
varying vec3 worldNormal;
uniform sampler2D atlas;
uniform float opacity;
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

vec3 glow(vec3 n, vec4 source, vec3 color) {
  vec3 d = source.xyz - worldPosition;
  float d2 = dot(d,d);
  float atten = max(0.,1.-d2/(source.w*source.w));
  return color * (max(dot(n,d),0.) * inversesqrt(max(1e-8,d2)) * atten*atten);
}

void main() {
  vec4 texel = texture2D(atlas,faceUV);
  vec3 n = normalize(worldNormal);
  vec3 light = vec3(shadows ? shadowFactor(n) : 1.);
  if (lightCount<=${direct}) {
    for (int i=0; i<${direct}; i++) {
      if (i>=lightCount) break;
      light += glow(n,posRange[i],lightColor[i]);
    }
  } else {
    ivec2 dims = textureSize(grid,0)/ivec2(${local * 2},1);
    ivec2 cell = clamp(ivec2(floor(worldPosition.xz/cellSize)),ivec2(0),dims-1);
    ivec2 addr = cell*ivec2(${local * 2},1);
    for (int i=0; i<${local}; i++) {
      vec4 source = texelFetch(grid,addr,0);
      if (source.w==0.) break;
      light += glow(n,source,texelFetch(grid,addr+ivec2(1,0),0).rgb);
      addr.x+=2;
    }
  }
  gl_FragColor = vec4(texel.rgb*light,texel.a*opacity);
}
`
