import { groundY } from '../scenery'
import * as T from 'three'
import { defaults, type Graphics } from '../viewSettings'

// The atlas and the lighting shader already produce display RGB. Keep both
// the scene and the final copy in that space, including the offscreen clear.
const fragment = `
uniform sampler2D colorMap;
uniform sampler2D airMap;
uniform bool hasAir;
vec3 sceneColor(vec2 uv) {
  // The main target also accumulates full-resolution laser cores.
  vec3 base=min(texture2D(colorMap,uv).rgb,vec3(1.));
  if(hasAir) {
    // Unit slope at zero energy on any background. Only roll off as the
    // sum approaches white, without darkening the ambient image.
    vec3 room=1.-base;
    vec3 energy=texture2D(airMap,uv).rgb;
    base+=room*(1.-exp(-energy/max(room,vec3(.00001))));
  }
  return base;
}
uniform highp sampler2D depthMap;
uniform mat4 projectionMatrix;
uniform bool contactShading;
uniform bool reflections;

float distanceAt(float depth) {
  return projectionMatrix[3].z / (projectionMatrix[2].z + (2. * depth - 1.));
}

vec3 pointAt(vec2 uv, float depth) {
  // Include the off-center projection used to fit the board under the HUD.
  vec2 scale = vec2(projectionMatrix[0].x, projectionMatrix[1].y);
  return vec3((2. * uv - 1. + projectionMatrix[2].xy) / scale, -1.) * distanceAt(depth);
}

// Use the neighbor on the same face at silhouettes and depth discontinuities.
vec3 tangentAt(vec3 p, vec2 uv, vec2 stepUV, float footprint) {
  vec3 a = p - pointAt(uv - stepUV, texture2D(depthMap, uv - stepUV).r);
  vec3 b = pointAt(uv + stepUV, texture2D(depthMap, uv + stepUV).r) - p;
  if (abs(a.z - b.z) < .4 * footprint) return a + b;
  return abs(a.z) < abs(b.z) ? a : b;
}

float occlusion(vec3 p, vec3 n, vec2 uv, vec2 pixel, float footprint) {
  // A spiral within half a post pitch. Round to texel centers so the
  // reconstructed samples remain coplanar on a sloping, unoccluded face.
  float radius = min(6., 36. * footprint);
  vec2 dir = vec2(.8, .6);
  float sum = 0.;
  for (int i = 0; i < 12; ++i) {
    vec2 offset = round(dir * (float(i) + 1.) * (radius / (12. * footprint)));
    vec2 tap = clamp(uv + pixel * offset, .5 * pixel, 1. - .5 * pixel);
    vec3 v = pointAt(tap, texture2D(depthMap, tap).r) - p;
    float d2 = dot(v,v);
    float horizon = dot(n,v) * inversesqrt(max(d2, .0001));
    sum += max(0., horizon - .10) * max(0., 1. - d2 / (radius * radius));
    dir = mat2(-.73737, .67549, -.67549, -.73737) * dir;
  }
  return min(.34, sum * (1.25 / 12.));
}

vec3 reflection(vec3 p, vec3 r, float footprint) {
  // A soft overhead highlight remains when the reflected ray leaves the view.
  vec3 worldRay = r * mat3(viewMatrix);
  float sky = smoothstep(.80, 1., dot(worldRay, normalize(vec3(-.45, .8, -.55))));
  vec3 fallback = vec3(.40, .48, .60) * sky;
  float travel = max(.18, footprint);
  for (int i = 0; i < 12; ++i) {
    travel += .35 + .19 * float(i);
    vec3 q = p + travel * r;
    vec4 clip = projectionMatrix * vec4(q, 1.);
    if (clip.w <= 0.) break;
    vec2 uv = .5 + .5 * clip.xy / clip.w;
    vec2 edge = min(uv, 1. - uv);
    if (min(edge.x, edge.y) <= 0.) break;
    float gap = -q.z - distanceAt(texture2D(depthMap, uv).r);
    if (gap < 0.) continue;
    // Reject unrelated foreground occluders. Fade near the viewport and at
    // the end of the trace to avoid hard boundaries while orbiting.
    float confidence = (1. - smoothstep(1., 3., gap))
      * smoothstep(0., .045, min(edge.x, edge.y))
      * (1. - smoothstep(7., 17., travel));
    return mix(fallback, sceneColor(uv), confidence);
  }
  return fallback;
}

void main() {
  ivec2 coord = ivec2(gl_FragCoord.xy);
  float depth = texelFetch(depthMap, coord, 0).r;
  vec3 base = sceneColor(gl_FragCoord.xy/vec2(textureSize(colorMap,0)));
  // Restore the depth for the placement preview and subsequent light passes.
  gl_FragDepth = depth;
  gl_FragColor = vec4(base, 1.);
  if (depth >= 1. || (!contactShading && !reflections)) return;
  vec2 pixel = 1. / vec2(textureSize(depthMap, 0));
  vec2 uv = gl_FragCoord.xy * pixel;
  vec3 p = pointAt(uv, depth);
  // The glass already includes its reflection and cast shadows. Avoid
  // running screen-space steel reflections across the entire ocean.
  float worldY = cameraPosition.y + dot(vec3(viewMatrix[1]),p);
  if(abs(worldY - float(${groundY})) < .005 + p.z*p.z*0.0000006) return;
  float footprint = -2. * p.z * pixel.y / projectionMatrix[1].y;
  float detail = 1. - smoothstep(.65, 1.75, footprint);
  // At very long range a single depth step can exceed a pixel's width.
  // Fade before this quantization creates false shadows on a flat board.
  float depthStep = -2. * p.z * p.z / (16777216. * projectionMatrix[3].z);
  detail *= 1. - smoothstep(.20, .55, depthStep / footprint);
  if (detail <= 0.) return;

  vec3 dx = tangentAt(p, uv, vec2(pixel.x, 0.), footprint);
  vec3 dy = tangentAt(p, uv, vec2(0., pixel.y), footprint);
  vec3 n = normalize(cross(dx, dy));
  vec3 eye = normalize(-p);
  float facing = dot(eye, n);
  if (facing < .09) return;
  vec3 color = base;
  if (contactShading) color *= 1. - detail * occlusion(p, n, uv, pixel, footprint);

  // Steel studs and the translucent plate share a cool gray palette. Reject
  // saturated molded plastic and neutral printed markings.
  float peak = max(.04, max(base.r, max(base.g, base.b)));
  float chroma = (peak - min(base.r, min(base.g, base.b))) / peak;
  float gloss = smoothstep(.055, .19, (base.b - base.r) / peak)
    * (1. - smoothstep(.38, .62, chroma));
  if (reflections && gloss > .01) {
    vec3 light = reflection(p, reflect(-eye, n), footprint);
    float fresnel = .105 + .19 * pow(1. - clamp(facing, 0., 1.), 3.);
    color += (1. - color) * light * (detail * gloss * fresnel);
  }
  gl_FragColor = vec4(color, 1.);
}
`

export class Finish {
  private background = new T.Color()
  private size = new T.Vector2()
  private frame = new T.WebGLRenderTarget(1, 1, {
    samples: 4,
    depthTexture: new T.DepthTexture(1, 1),
  })
  private air = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  private screen = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: {
        hasAir: { value: false },
        airMap: { value: this.air.texture },
        colorMap: { value: this.frame.texture },
        depthMap: { value: this.depth },
        contactShading: { value: true },
        reflections: { value: true },
      },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: fragment,
      depthFunc: T.AlwaysDepth,
      blending: T.NoBlending,
    }),
  )

  constructor(private gl: T.WebGLRenderer) {
    // Each packet can contribute less than one display code value. Sum
    // in linear half floats before applying the display response once.
    if (gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float')) {
      this.air.texture.type = T.HalfFloatType
      // Finite laser apertures also sum many very dim ray quads into the
      // main depth-tested target. Use only sample counts supported for it.
      this.frame.texture.type = T.HalfFloatType
      const ctx = gl.getContext() as WebGL2RenderingContext
      const counts: Int32Array = ctx.getInternalformatParameter(ctx.RENDERBUFFER, ctx.RGBA16F, ctx.SAMPLES)
      this.frame.samples = Math.max(0, ...Array.from(counts).filter((n) => n <= 4))
    }
    this.configure(defaults)
    this.screen.frustumCulled = false
  }

  get depth(): T.DepthTexture {
    return this.frame.depthTexture!
  }

  configure(options: Graphics) {
    this.background.setStyle(options.background, T.LinearSRGBColorSpace)
    this.screen.material.uniforms.contactShading.value = options.contact
    this.screen.material.uniforms.reflections.value = options.reflections
  }

  draw(scene: T.Scene, camera: T.PerspectiveCamera, scatter?: () => void) {
    const { gl, frame } = this
    gl.getDrawingBufferSize(this.size)
    frame.setSize(this.size.x, this.size.y)
    gl.setRenderTarget(frame)
    gl.setClearColor(this.background)
    gl.clear()
    gl.render(scene, camera)
    // Resolve depth before sampling it; never sample an attached texture.
    // The final pass and reflection queries read the same combined image.
    this.screen.material.uniforms.hasAir.value = !!scatter
    if (scatter) {
      this.air.setSize(Math.ceil(this.size.x / 2), Math.ceil(this.size.y / 2))
      gl.setRenderTarget(this.air)
      gl.setClearColor(0)
      gl.clear()
      scatter()
      gl.setClearColor(this.background)
    }
    gl.setRenderTarget(null)
    gl.render(this.screen, camera)
  }

  dispose() {
    this.screen.material.dispose()
    this.screen.geometry.dispose()
    this.air.dispose()
    this.frame.dispose()
  }
}
