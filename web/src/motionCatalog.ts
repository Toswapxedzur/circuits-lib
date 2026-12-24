import type kit from './motionKit.json'
import type { Language } from './i18n'

// Keep one short installation hint in the drawer footer. English names come
// from the same baked metadata as the board inspector.
type Entry = [chinese: string, aliases: string, hint: string, chineseHint: string]
const parts: Record<keyof typeof kit, Entry> = {
  motion_frame1: [
    '底板支脚',
    '板脚|基座|pillar base',
    'Snap the foot to the board, then fit a pillar.',
    '将支脚扣到底板上，再插入支柱。',
  ],
  motion_frame0: [
    '支柱或横梁',
    '立柱|支架|post|column|bar',
    'Seat a square end in a board foot or joint.',
    '将方形端头插入底板支脚或接头。',
  ],
  motion_frame2: [
    '直角接头',
    '弯头|角接头|corner',
    'Connect two beams at a right angle.',
    '将两根横梁垂直连接。',
  ],
  motion_frame3: [
    '固定三通',
    '固定T形接头|tee',
    'Fit a rigid side branch to a pillar.',
    '在支柱侧面固定一根横梁。',
  ],
  motion_frame4: [
    '旋转三通',
    '旋转T形接头|swivel tee',
    'Fit to a pillar so the side branch can swivel.',
    '装在支柱上，让侧梁绕支柱转动。',
  ],
  motion_15: [
    '十字接头',
    '四通|four way',
    'Fit to a beam to join up to four ends.',
    '装在横梁上，最多可连接四个端头。',
  ],
  motion_12: [
    '铰链',
    '合页|pivot',
    'Fit between two beams for rotation about one pin.',
    '连接两根横梁，使其能绕销轴转动。',
  ],
  motion_13: [
    '球头关节',
    '球铰|万向球|ball and socket',
    'Snap the base to a board, then add a pillar.',
    '将底座扣到底板上，再装上支柱。',
  ],
  motion_14: [
    '机械转台',
    '旋转平台|rotating platform',
    'Fit four pillars in a square, two studs apart.',
    '四根立柱围成边长两格的方形。',
  ],

  motion_axle: [
    '方轴',
    '转轴|传动轴|axle',
    'Slide through a bearing to transmit torque.',
    '将方轴穿过轴承以传递扭矩。',
  ],
  motion_bearing: [
    '轴承',
    '轴承座|journal|carrier',
    'Support a shaft or rotor with a bearing.',
    '先装轴承，再安装方轴或转子。',
  ],
  motion_hub: [
    '轮毂',
    '轮芯|wheel mount',
    'Fit to a pillar or bogie, then add a wheel.',
    '装到支柱或转向架上，再装车轮。',
  ],
  motion_shaft0: [
    '联轴器',
    '连轴器|轴套|coupler',
    'Fit to a pillar to join aligned shaft ends.',
    '装到支柱上，连接两根同轴的方轴。',
  ],
  motion_6: [
    '万向节',
    '万向联轴器|cardan|u joint',
    'Use two pillars four studs apart to link shafts.',
    '在相隔四格的两根支柱上安装，连接两根方轴。',
  ],
  motion_18: [
    '电机转接头',
    '马达转接器|motor adaptor',
    'Fit to a pillar facing the geared motor pin.',
    '装到支柱上，朝向减速电机的输出端。',
  ],
  motion_gear: [
    '齿轮',
    '正齿轮|直齿轮|spur gear|cog',
    'Fit to a pillar. Space parallel gears six studs apart.',
    '装到支柱上，平行的齿轮轴心相隔六格。',
  ],
  motion_3: [
    '齿条',
    '直齿条|rack and pinion',
    'Fit to a pillar and align the rack with a gear.',
    '装到支柱上，让齿条与齿轮啮合。',
  ],
  motion_2: [
    '蜗杆',
    '螺杆|worm gear',
    'Fit to two pillars four studs apart beside a gear.',
    '装到齿轮旁相隔四格的两根支柱上。',
  ],
  motion_pulley: [
    '带轮',
    '皮带轮|滑轮|belt drive',
    'Fit to a pillar. Space pulleys five studs apart.',
    '装到支柱上，两个带轮的轴心相隔五格。',
  ],
  motion_belt: [
    '平皮带',
    '传动带|皮带|drive belt',
    'Loop around two aligned pulleys five studs apart.',
    '套在相隔五格且对齐的两个带轮上。',
  ],
  motion_shaft1: [
    '飞轮',
    '惯性轮|inertia',
    'Fit to a pillar to store rotational energy.',
    '装到支柱上，储存转动能量。',
  ],
  motion_5: [
    '电磁离合器',
    '离合器|coupling',
    'Snap to the board. Power the coil to link shafts.',
    '扣到底板上，给线圈通电以接合两根轴。',
  ],
  motion_shaft2: [
    '盘式制动器',
    '刹车|碟刹|disk brake',
    'Snap to the board. Power the coil to brake.',
    '扣到底板上，给线圈通电以制动。',
  ],
  motion_crank: [
    '曲柄',
    '摇臂|拐臂',
    'Fit to a bearing and attach a rod to the offset pin.',
    '装到轴承上，将连杆接到偏心销上。',
  ],
  motion_rod: [
    '连杆',
    '拉杆|linkage',
    'Fit a crank to a bearing. Place the slide three studs right and one forward.',
    '将曲柄装到轴承上，滑台向右三格、向前一格。',
  ],
  motion_slide: [
    '直线滑台',
    '滑块|滑轨|linear guide',
    'Snap to the board and connect a rod to the carriage.',
    '扣到底板上，将连杆接到滑块上。',
  ],

  motion_16: [
    '减速电机',
    '齿轮电机|减速马达|gear motor',
    'Reverse the motor leads to reverse rotation.',
    '对调两根电机引线可反转。',
  ],
  motion_39: [
    '直线执行器',
    '电动推杆|推杆电机|piston',
    'Reverse the supply to extend or retract the rod.',
    '切换电源极性，控制推杆伸缩。',
  ],
  motion_31: [
    '电机驱动器',
    '马达驱动器|H bridge|driver',
    'Connect CMD to the program board and share GND.',
    '将 CMD 接到程序板输出，并共用 GND。',
  ],
  motion_73: [
    '程序板',
    '编程板|控制板|controller|programmable',
    'Connect OUT1 and OUT2 to separate motor drivers.',
    '将 OUT1 和 OUT2 分别接到两个电机驱动器。',
  ],
  motion_32: [
    '轴编码器',
    '旋转编码器|rotary encoder',
    'Align the bore with a supported shaft. Read A and B.',
    '将轴孔对准有支撑的方轴，读取 A、B 两路信号。',
  ],
  motion_33: [
    '循迹传感器',
    '巡线传感器|寻线|line follower',
    'Face the three optical sensors toward the line.',
    '将三个光学探头朝向引导线。',
  ],
  motion_34: [
    '碰撞开关',
    '防撞开关|接触开关|contact switch',
    'Press the front bar to close the contact.',
    '按下前方横杆，接点闭合。',
  ],
  motion_35: [
    '惯性传感器',
    '加速度计|陀螺仪|IMU|accelerometer|gyroscope',
    'Connect CLK and DATA to the program board.',
    '将 CLK 和 DATA 接到程序板。',
  ],
  motion_36: [
    '霍尔传感器',
    '磁场传感器|hall effect',
    'Place near a magnet and read the FIELD output.',
    '靠近磁铁放置，读取 FIELD 输出。',
  ],
  motion_77: [
    '称重传感器',
    '测力计|压力传感器|weight sensor|force sensor',
    'Fix the base and load the top plate.',
    '固定底座，在顶板上施加载荷。',
  ],
  motion_78: [
    '风向标',
    '风向传感器|weather vane',
    'Keep the vane clear so it can turn with the wind.',
    '为风向标留出随风转动的空间。',
  ],
  motion_79: [
    '雨量计',
    '降雨传感器|rain sensor',
    'Keep the funnel clear. Set rainfall in part settings.',
    '保持漏斗畅通，可在元件设置中调整降雨量。',
  ],

  motion_road: [
    '汽车轮',
    '车轮|轮胎|tyre|tire|car wheel',
    'Fit to a hub on a movable chassis.',
    '装到可移动底盘的轮毂上。',
  ],
  motion_29: [
    '万向脚轮',
    '万向轮|脚轮|castor',
    'Fit to two adjacent sockets under a raised part.',
    '装到架高元件底面相邻的两个插口上。',
  ],
  motion_kart1: [
    '防撞保险杠',
    '防撞杆|缓冲板|car bumper',
    'Snap to the edge of a vehicle board.',
    '扣在车辆底板边缘。',
  ],
  motion_rail: [
    '火车轮',
    '轨道轮|列车轮|rail wheel',
    'Fit to a hub with the flange facing inward.',
    '装到轮毂上，轮缘朝内。',
  ],
  motion_21: [
    '转向架',
    '轮架|列车底盘|train truck',
    'Fit beneath a pillar and add hubs for train wheels.',
    '装到支柱下方，再安装轮毂和火车轮。',
  ],
  motion_22: [
    '磁性车钩',
    '磁力车钩|列车连接器|train coupler',
    'Fit to a pillar facing a second magnetic coupler.',
    '装到支柱上，朝向另一个磁性车钩。',
  ],
  motion_23: [
    '挡车器',
    '车挡|止挡|track stop',
    'Place beyond the last sleeper, facing the train.',
    '放在最后一根枕木外侧，朝向列车。',
  ],
  motion_railway1: [
    '轨道支架',
    '轨道支柱|rail support',
    'Snap to the board before fitting a track section.',
    '先扣到底板上，再安装轨道。',
  ],
  motion_railway0: [
    '直轨',
    '直线轨道|铁轨|straight rail',
    'Fit the middle sleepers to a track stand.',
    '将中间的枕木装到轨道支架上。',
  ],
  motion_41: [
    '弯轨',
    '弧形轨道|曲线轨道|curved rail',
    'Center the curve on a track stand.',
    '将弯轨中部装到轨道支架上。',
  ],
  motion_44: [
    '坡道轨',
    '斜轨|坡道|斜坡轨道|ramp|sloped track',
    'Seat the middle foot on a track stand.',
    '将中部支脚装到轨道支架上。',
  ],
  motion_42: [
    '道岔',
    '岔道|分轨器|rail switch|track switch',
    'Fit to a track stand. Switch routes when clear.',
    '装到轨道支架上，待列车通过后再切换路线。',
  ],
  motion_43: [
    '交叉轨',
    '十字轨道|diamond crossing',
    'Fit the crossing to a track stand.',
    '将交叉轨装到轨道支架上。',
  ],
  motion_48: [
    '铁路转盘',
    '轨道转台|列车转盘|train turntable',
    'Snap to the board. Stop the train before turning.',
    '扣到底板上，停车后再旋转。',
  ],
  motion_27: [
    '转辙机',
    '道岔电机|switch motor|turnout motor',
    'Fit to a turnout and power the coil to switch tracks.',
    '装到道岔上，给线圈通电以切换轨道。',
  ],
  motion_28: [
    '计轴器',
    '车轴计数器|train detector',
    'Align with straight track to count passing axles.',
    '对准直轨，检测通过的车轴。',
  ],
}

export function motionHint(model: string, locale: Language) {
  if (!Object.hasOwn(parts, model)) return
  return parts[model as keyof typeof parts][locale === 'zh-CN' ? 3 : 2]
}

export const motionChinese = Object.fromEntries(Object.entries(parts).map(([id, [name]]) => [id, name]))
export const motionAliases = Object.fromEntries(
  Object.entries(parts).map(([id, [, aliases]]) => [id, aliases.split('|')]),
)
