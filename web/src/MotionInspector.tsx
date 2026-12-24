import { t } from './i18n'
import { PlacementFields } from './PlacementFields'
import type { Part } from './types'

type Props = { p: Part; state?: Record<string, number>; update: (patch: Partial<Part>) => void }

function programHint(p: Part) {
  switch (p.program) {
    case 'inputs':
      return t(
        'IN1 and IN2 set the two speeds. Raise IN3 above half the supply to stop both.',
        'IN1 和 IN2 分别控制转速。IN3 超过电源电压一半时，两路都停止。',
      )
    case 'line':
      return t(
        'Wire left, center and right to IN1, IN2 and IN3. The wheels stop when all three see light.',
        '将左、中、右分别接到 IN1、IN2 和 IN3。三路都亮时停车。',
      )
    case 'avoid':
      return t(
        'Connect the rangefinder to IN1 and bumpers to IN2 and IN3.',
        '测距仪接 IN1，两侧碰撞开关接 IN2 和 IN3。',
      )
    default:
      return t(
        'Negative values reverse the drive. Connect each OUT to a driver’s CMD and share ground.',
        '负值表示反转。将各路 OUT 接到驱动器的 CMD 并共地。',
      )
  }
}

export function MotionInspector({ p, state, update }: Props) {
  const program = p.model === 'motion_73'
  const values: string[] = []
  function read(keys: string, unit = '', scale = 1) {
    for (const k of keys.split(' ')) {
      const v = state?.[k]
      if (v !== undefined) values.push(k.toUpperCase() + ' ' + +(v * scale).toFixed(2) + unit)
    }
  }
  switch (p.model) {
    case 'motion_73':
      read('in1 in2 in3 bus', ' V')
      read('ax ay az', ' px/s²')
      read('wx wy wz', ' rad/s')
      read('out1 out2', '%', 100)
      break
    case 'motion_31':
      read('command', '%', 100)
      break
    case 'motion_32':
      read('a b')
      break
    case 'motion_33':
      read('left center right', '%', 100)
      break
    case 'motion_35':
      read('ax ay az', ' px/s²')
      read('wx wy wz', ' rad/s')
      break
    case 'motion_36':
      read('field')
      break
    case 'motion_28':
      read('count pulse')
      break
    case 'motion_77':
      read('load')
      break
    case 'motion_78':
      read('heading', '°')
      break
    case 'motion_79':
      read('rain', ' mm/h')
      break
    case 'motion_42':
      if (state)
        values.push(
          state.pose >= 0.5
            ? t('Route · straight', '当前路线 · 直行')
            : t('Route · branch', '当前路线 · 岔道'),
        )
      break
    case 'motion_5':
      if (state) values.push(state.pose ? t('Engaged', '已接合') : t('Disengaged', '已分离'))
      break
  }
  return (
    <>
      {(program || p.model === 'motion_79') && (
        <PlacementFields
          part={p}
          change={(next) =>
            update(
              program
                ? { program: next.program, out1: next.out1, out2: next.out2 }
                : { control: next.control },
            )
          }
        />
      )}
      {program && <p>{programHint(p)}</p>}
      {p.model === 'motion_31' && (
        <p>
          {t(
            'Supply V+ and GND. Connect CMD to a controller output and M1 and M2 to the motor.',
            '接通 V+ 和 GND。CMD 接控制器输出，M1 和 M2 接电机。',
          )}
        </p>
      )}
      {state?.active === 0 && (program || values.length > 0) ? (
        <p>{t('Check supply power', '请检查供电')}</p>
      ) : (
        values.length > 0 && <p>{values.join(' · ')}</p>
      )}
    </>
  )
}
