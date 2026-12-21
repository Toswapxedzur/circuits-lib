import { catalog } from './board'
import { fibreEnds } from './kit'
import { standWidths } from './stands'

// Model identifiers remain stable in saved designs, regardless of the language used to find them.
const english: Record<string, string> = {
  ...Object.fromEntries(catalog.map(({ model, label }) => [model, label])),
  '': 'Cursor',
  junction: 'Junction',
  tee_blue: 'Tee',
  wire_2: 'Wire #2',
  base_yellow: 'Blank plate',
  led: 'Red LED',
  resistor: 'Resistor',
  varres_bar: 'Slider',
  varres_clock: 'Dial',
  capacitor_small: 'Capacitor S',
  capacitor_medium: 'Capacitor M',
  capacitor_big: 'Capacitor L',
  battery_cell: 'Cell',
  press: 'Push button',
  solar_panel: 'Solar panel',
  transistor_npn: 'NPN',
  transistor_pnp: 'PNP',
}

const chinese: Record<string, string> = {
  '': '指针',
  junction: '连接点',
  tee_blue: '三通导线',
  resistor: '电阻',
  varres_bar: '滑动变阻器',
  varres_clock: '旋钮变阻器',
  capacitor_small: '小电容',
  capacitor_medium: '中电容',
  capacitor_big: '大电容',
  diode: '二极管',
  led: '红色 LED',
  lamp: '灯泡',
  switch: '开关',
  press: '按钮开关',
  battery: '电池组',
  battery_cell: '单节电池',
  solar_panel: '太阳能电池板',
  speaker: '扬声器',
  motor: '电动机',
  transistor_npn: 'NPN 三极管',
  transistor_pnp: 'PNP 三极管',
  ic: '集成电路',
  fan: '风扇',
  slowmotor: '低速电动机',
  generator: '手摇发电机',
  mic: '麦克风',
  battery_3v: '电池组 · 3 V',
  laser: '激光器',
  rgb: '彩色 LED',
  led_green: '绿色 LED',
  spotlight: '聚光灯',
  lamp_3v: '灯泡 · 3 V',
  lamp_6v: '灯泡 · 6 V',
  vibration: '振动开关',
  touch: '触摸板',
  reed: '干簧开关',
  tilt: '倾斜开关',
  ir: '红外接收器',
  film20: '薄膜电容 · 0.02 µF',
  film100: '薄膜电容 · 0.1 µF',
  capacitor_small_10: '电容 · 10 µF',
  capacitor_medium_100: '电容 · 100 µF',
  capacitor_big_470: '电容 · 470 µF',
  ammeter: '电流表',
  voltmeter: '电压表',
  varres_tee: 'T 形电位器',
  photo: '光敏电阻',
  piezo: '压电蜂鸣器',
  resistor_1k: '电阻 · 1 kΩ',
  resistor_5k1: '电阻 · 5.1 kΩ',
  resistor_10k: '电阻 · 10 kΩ',
  resistor_100k: '电阻 · 100 kΩ',
  photodiode: '光电二极管',
  digit: '数码管',
  radio: '调频收音机',
  recording: '录音电路',
  music: '音乐电路',
  alarm: '报警电路',
  space: '太空大战音效',
  amp: '功率放大器',
  base_yellow: '空白底板',
  probe: '迷宫探针',
  jumper: '跳线',
  audio: '音频线',
  wire: '金属丝',
  fiber: '光纤',
  tree: '光纤树',
  holder: '光纤树底座',
  guide: '导光棒',
  adapters: '光纤转接头',
  hooks: '金属钩',
  magnet: '磁铁',
  cover: '电池盖',
  rotor: '荧光转子',
  mirror: '反射镜',
  splitter: '分光镜',
  lens: '聚焦透镜',
  relay: '继电器',
  electromagnet: '电磁铁',
  solenoid: '推拉式电磁铁',
  transformer: '变压器',
  fuse: '保险丝',
  breaker: '断路器',
  signal: '交通信号灯',
  gate: '升降道闸',
  bell: '电铃',
  knife: '闸刀开关',
  limit: '限位开关',
  rocker: '翘板开关',
  selector: '旋转选择开关',
  coin: '纽扣电池',
  jack: '直流电源插座',
  inductor: '电感器',
  trim: '可变电容',
  bridge: '整流桥',
  crystal: '石英晶体',
  fork: '槽型光电开关',
  motion: '红外运动传感器',
  range: '超声波传感器',
  wet: '水浸传感器',
  servo_b: '舵机 B',
  servo_f: '舵机 F',
  pump: '水泵',
  winch: '绞盘',
  scope: '示波器',
  wave: '信号发生器',
  counter: '脉冲计数器',
  compass: '指南针',
  collimator: '准直器',
}
for (let n = 1; n <= 7; n++) chinese['wire_' + n] = '导线 #' + n
for (const width of standWidths) {
  const size = ' · ' + width + ' px'
  chinese['panel_h_' + width] = '水平转动玻璃板' + size
  chinese['panel_v_' + width] = '俯仰玻璃板' + size
  chinese['panel_dual_' + width] = '双轴玻璃板' + size
  chinese['tube_' + width] = '透镜筒' + size
}

export function partName(model: string, locale: 'en' | 'zh-CN') {
  if (locale === 'zh-CN' && Object.hasOwn(chinese, model)) return chinese[model]
  return Object.hasOwn(english, model) ? english[model] : model
}

export function drawerName(model: string, locale: 'en' | 'zh-CN') {
  if (model === 'fiber') return locale === 'zh-CN' ? '固定光纤' : 'Fixed fibre'
  if (model === 'adapters') return locale === 'zh-CN' ? '固定转接头' : 'Fixed adapters'
  return partName(model, locale)
}

const aliases: Record<string, string> = {
  led: '红色发光二极管',
  led_green: '绿色发光二极管',
  rgb: '彩色发光二极管',
  motor: '马达 电机',
  slowmotor: '低速马达 低速电机',
  varres_bar: '滑动电阻 可变电阻',
  varres_clock: '旋钮电阻 可变电阻',
  varres_tee: 'T形电阻',
  transistor_npn: 'NPN晶体管',
  transistor_pnp: 'PNP晶体管',
  speaker: '喇叭',
  signal: '红绿灯',
  solenoid: '螺线管',
  servo_b: '伺服电机 B',
  servo_f: '伺服电机 F',
  bridge: '桥式整流器',
  crystal: '晶振',
  splitter: '分束器',
  fork: '光电传感器',
  motion: '人体感应传感器',
}

const fibreSearch = new Set([
  'fibre',
  'clearfibre',
  'opticalfibre',
  'fibreoptic',
  'fibrecable',
  'cable',
  'adapter',
  'adapters',
  '光纤',
  '透明光纤',
  '光纤线',
  '光缆',
  '转接头',
  '适配器',
])
const normalize = (s: string) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[µμ]/g, 'u')
    .replace(/[ _#·-]/g, '')
    .replaceAll('fiber', 'fibre')

// Search both languages even if the UI switches with the drawer open.
const searchNames = new Map(
  Object.keys(english).map((model) => [
    model,
    [
      model,
      english[model],
      partName(model, 'zh-CN'),
      drawerName(model, 'en'),
      drawerName(model, 'zh-CN'),
      aliases[model] ?? '',
    ].map(normalize),
  ]),
)

export function matchesPart(model: string, query: string, flat: boolean) {
  if (!query) return true
  const term = normalize(query)
  if (!flat && fibreEnds.includes(model) && fibreSearch.has(term)) return true
  return searchNames.get(model)?.some((s) => s.includes(term)) ?? false
}
