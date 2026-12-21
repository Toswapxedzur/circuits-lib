// BC3b 3 × 1 part palettes in dark-to-light order. The translucent rim uses
// Design's clouded A moulding, with independent coverage per highlight.
export const palettes = {
  clear: '53657A85 788FA9A0 9BB0C67D B8D3E84D CDE4F872 E6F4FFAC F8FDFFDB',
  red: '941124 B51320 C51A1D D8201D E72D25 F13F30 FF6044',
  orange: 'A8430A CF5709 E46B0C F47C12 FA8C1B FF9B27 FFBA54',
  yellow: 'BD790B DE980C E9A810 F3B914 FAC522 FFCF30 FFE572',
  lime: '629704 79B509 8EC80C A2DD14 B2E81E C0F22B D9FF65',
  green: '0B501A 106515 127314 178314 21901B 2C9E21 4CB637',
  teal: '00765F 009A73 07B17E 10C58A 19D595 2AE4A5 56F4BB',
  cyan: '006783 00899E 049EAF 10BBCB 20CDDA 35DCE5 65F2F4',
  azure: '104DA0 1064C7 1176D9 1988EB 2498F4 36A9FF 69C5FF',
  blue: '1F209D 222CC5 2736DA 2B41EB 354FF6 435FFF 748BFF',
  violet: '431696 5317B6 6120C9 7127E0 8234EE 9344F8 B16AFF',
  purple: '821097 A012B5 B316C3 C81AD4 D928E2 E83AF1 F86BFB',
  pink: '9B145B BD116B D01575 E51982 EE298F FA3A9A FF6AB7',
  white: 'C1C6D4 D1D6E2 DFE3ED EAEDF6 F0F3FB F9FBFF FFFFFF',
  lgray: '747784 9296A3 A3A7B2 B6BAC4 C2C6CF CED2DB E6EAF3',
  dgray: '34353E 42444E 50515B 5B5D66 666873 72747F 898D98',
}
export type BoardFinish = keyof typeof palettes
export function isBoardFinish(value: unknown): value is BoardFinish {
  return typeof value === 'string' && Object.hasOwn(palettes, value)
}
export const finishes = Object.keys(palettes) as BoardFinish[]
export const boardSizes = [
  [8, 5],
  [12, 8],
  [16, 9],
  [24, 14],
] as const
export function validSize(cols: number, rows: number) {
  return [cols, rows].every((v) => Number.isInteger(v) && v >= 1 && v <= 4096) && cols * rows <= 100000
}
