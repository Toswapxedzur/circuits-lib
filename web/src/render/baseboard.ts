import * as T from 'three'
import { palettes, type BoardFinish } from '../baseboard'
import { panelSurfaceFields, plateSurface } from '../opticalMaterials'
import { panelOf } from '../panels'
import type { Board, Part } from '../types'
import { opticalChanged, opticalVector } from './surfaceAppearance'

function rgba(color: string) {
  const [r, g, b, a = 255] = color.match(/../g)!.map((s) => parseInt(s, 16))
  return new T.Vector4(r, g, b, a).divideScalar(255)
}

export function plateColors(finish: BoardFinish) {
  const rim = palettes[finish].split(' ').map(rgba)
  // The clear sheet uses the separate 30% face ramp from clouded A.
  const face = finish === 'clear' ? [rgba('F4FBFF4D'), rgba('5574904D')] : [rim[5], rim[1]]
  return { rim, face }
}

export function updatePlate(plate: T.ShaderMaterial, board: Board, displayTint: string) {
  const finish = board.finish ?? 'clear'
  const key = [
    finish,
    displayTint,
    board.plateFilter,
    board.plateOpacity,
    board.plateReflectivity,
    board.plateIndex,
    board.plateRoughness,
    board.plateAbsorption,
  ].join(':')
  if (plate.userData.palette === key) return
  plate.userData.palette = key
  plate.userData.displayTint = displayTint
  const { rim, face } = plateColors(finish)
  const s = plateSurface(board)
  // Preserve the moulding's stronger edge highlights as the sheet clouds
  // over, and fade the whole ramp together below the original coverage.
  const original = face[0].w
  const coverage = s.opacity + (1 - s.opacity) * s.absorption
  for (const v of rim) {
    v.w =
      coverage <= original
        ? v.w * (coverage / original)
        : T.MathUtils.lerp(v.w, 1, (coverage - original) / (1 - original))
  }
  for (const v of face) v.w = coverage
  const u = plate.uniforms
  u.rim.value = rim
  u.face.value = face
  // A coloured plate already carries its pigment in the seven-step palette.
  u.tint.value.setStyle(board.plateFilter ?? '#ffffff', T.LinearSRGBColorSpace)
  if (finish === 'clear') u.tint.value.multiply(new T.Color().setStyle(displayTint, T.LinearSRGBColorSpace))
  const initial = plateSurface({
    ...board,
    plateReflectivity: undefined,
    plateRoughness: undefined,
    plateIndex: undefined,
    plateAbsorption: undefined,
  })
  u.optical.value.copy(opticalVector(opticalChanged(s, initial) ? s : undefined))
  plate.depthWrite = coverage > 0
}

// The slab is stretched only in X/Z. Sample the baked sheet in model pixels
// so changing a dimension reveals more strokes at exactly the same pitch.
export const baseboardSurface = `
#ifdef BASEBOARD
varying vec3 panelPoint;
varying vec3 panelNormal;
uniform vec2 sheetSize;
uniform sampler2D clouds;
uniform vec4 rim[7];
uniform vec4 face[2];

vec4 boardTexel() {
  // Both normal and point are local to the sheet, including its reverse face.
  vec3 n=normalize(panelNormal);
  if (panelPoint.y > .0001 || panelPoint.y < -2.0001) {
    if (panelPoint.y < -2.) n.y=-n.y;
    if (n.y < .5) return n.x > .5 ? rim[1] : n.z > .5 ? rim[2] : rim[3];
    ivec2 post = ivec2(floor(mod(panelPoint.xz+1.5,12.)));
    return rim[clamp(6 - (post.x+post.y+1)/2, 4, 6)];
  }
  if (abs(n.y) < .5) {
    int side = n.x < -.5 ? 3 : n.x > .5 ? 1 : 2;
    return rim[side - int(panelPoint.y < -1.)];
  }
  vec2 p = clamp(floor(panelPoint.xz+6.),vec2(0.),sheetSize-1.);
  vec2 farEdge = sheetSize - 1. - p;
  if (min(p.x,p.y)==0.) return rim[5];
  if (min(farEdge.x,farEdge.y)==0.) return rim[1];
  vec2 site = mod(p,12.) - 6.;
  float t = dot((p+.5)/sheetSize,vec2(.45,.55));
  float level = 3. + floor(round(12.*(t+.16*t*(1.-t)*(1.-2.*t)))*.5);
  if (min(site.x,site.y)<-2. || max(site.x,site.y)>1.) {
    vec2 uv = (p+.5)/vec2(textureSize(clouds,0));
    level += round(texture2D(clouds,uv).r*255.)-3.;
  }
  if (min(p.x,p.y)==1.) level -= 2.;
  if (min(farEdge.x,farEdge.y)==1.) level += 2.;
  if ((site.x==2. && abs(site.y)<=1.) || (site.y==2. && abs(site.x)<=1.)) level += 2.;
  float weight = clamp(level/12.,0.,1.);
  return mix(face[0],face[1],weight);
}
#endif
`

// Only the board's material parameters are private. Share the atlas, sun
// and depth uniforms with the editor so shadow updates reach every sheet.
export function panelSkin(
  board: Board,
  p: Part,
  template: T.Material,
  preview?: T.Vector4,
  clouds?: T.Texture,
) {
  if (!(template instanceof T.ShaderMaterial)) return template.clone()
  const shape = panelOf(p)
  const skin = new T.ShaderMaterial({
    vertexShader: template.vertexShader,
    defines: { BASEBOARD: 1 },
    fragmentShader: preview
      ? baseboardSurface +
        `
      uniform vec4 ghostTint;
      uniform vec3 tint;
      void main(){
        vec4 c=boardTexel();
        gl_FragColor=vec4(c.rgb*tint*ghostTint.rgb,max(.6,c.a)*ghostTint.a);
      }`
      : template.fragmentShader,
    uniforms: {
      ...template.uniforms,
      sheetSize: { value: new T.Vector2(shape.cols * 12, shape.rows * 12) },
      rim: { value: [] },
      face: { value: [] },
      tint: { value: new T.Color() },
      optical: { value: new T.Vector4() },
      ...(preview && { ghostTint: { value: preview }, clouds: { value: clouds } }),
    },
    transparent: true,
  })
  shadePanel(skin, board, p, template.userData.displayTint)
  if (preview) skin.depthWrite = template.depthWrite
  return skin
}

export function shadePanel(skin: T.Material, board: Board, p: Part, displayTint = '#ffffff') {
  if (skin instanceof T.ShaderMaterial)
    updatePlate(skin, { ...board, ...panelSurfaceFields({ ...p, panel: panelOf(p) }) }, displayTint)
}
