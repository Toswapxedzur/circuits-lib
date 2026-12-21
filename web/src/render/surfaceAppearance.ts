import * as T from 'three'
import type { surfaceOf } from '../opticalMaterials'

type Surface = ReturnType<typeof surfaceOf>

// Opacity and filter colour have their own atlas and palette handling.
export function opticalChanged(s: Surface, initial: Surface) {
  return (
    s.reflectivity !== initial.reflectivity ||
    s.roughness !== initial.roughness ||
    s.absorption !== initial.absorption ||
    s.refractiveIndex !== initial.refractiveIndex
  )
}

// An index of zero selects the unmodified painted highlights and shading.
export function opticalVector(s?: Surface) {
  return s
    ? new T.Vector4(s.reflectivity, s.roughness, s.absorption, s.refractiveIndex)
    : new T.Vector4(0, 0, 0, 0)
}

export const opticalResponse = `
uniform vec4 optical;
#ifdef OPTIC_WINDOW
  uniform float windowCoverage;
#endif

void applyOptics(inout vec3 paint, vec3 n, vec3 light, inout float alpha) {
  #ifdef OPTIC_WINDOW
    // The original lens and splitter carry different coverage per texel.
    alpha = mix(alpha, 1., windowCoverage);
  #endif
  if (optical.w == 0.) return;
  float rough = optical.y;
  vec3 eye = normalize(cameraPosition - worldPosition);
  vec3 ray = reflect(-eye, n);
  float normalReflectance = (optical.w - 1.) / (optical.w + 1.);
  normalReflectance *= normalReflectance;
  float grazing = pow(1. - clamp(dot(n, eye), 0., 1.), 5.);
  float fresnel = mix(normalReflectance, 1., grazing);
  float reflection = mix(optical.x, 1., fresnel);
  // A rough surface broadens the sun glint and blurs the sky gradient.
  float blur = rough * rough;
  float sunSpot = pow(max(0., dot(ray, sun)), mix(100., 2., blur));
  float sky = mix(.22 + .52 * smoothstep(-.3, .8, ray.y), .42, rough);
  vec3 sheen = vec3(.86, .93, 1.) * sky + sunSpot * mix(1.4, .10, rough);
  paint = mix(paint, tint * light * sheen, reflection * (1. - .65 * rough));
  paint *= 1. - optical.z;
}
`
