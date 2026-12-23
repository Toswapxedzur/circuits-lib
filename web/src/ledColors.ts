import type { BoardFinish } from './baseboard'
import hues from './geometry/led.json'

// A single source for the baked lens ramps, picker and optical rays.
// Keep both legacy ids, including the original bare "led" for red.
export const ledModels = Object.keys(hues)
export function isColorLed(model: string): model is keyof typeof hues {
  return Object.hasOwn(hues, model)
}
const hue = (model: string) => (isColorLed(model) ? hues[model] : hues.led)
export const ledFinish = (model: string) => hue(model).finish as BoardFinish
export const ledChinese = (model: string) => hue(model).zh
export const ledRGB = (model: string) => hue(model).rgb
export const ledColor = (model: string) =>
  '#' +
  ledRGB(model)
    .map((v) =>
      Math.round(255 * v)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

// A legacy tint is a pure-channel override and can be cleared at any time.
export function ledLens(model: string, tint?: string) {
  return tint && isColorLed(model) ? (tint === 'red' ? 'led' : 'led_' + tint) : model
}
