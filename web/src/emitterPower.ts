import { isColorLed } from './ledColors'
import type { Reading } from './types'

// Normalized circuit models. V*I measures the actual dissipated watts at the
// terminals, including drops in a series resistor. These reference loads match
// the electrical catalog (50, 30 and 60 ohms). Keep WebCircuit.drive in sync.
export function drive(model: string | undefined, r?: Reading) {
  if (!r || !Number.isFinite(r.current) || !Number.isFinite(r.voltage)) return 0
  const { current, voltage } = r
  if (!model) return 0
  if (model === 'laser') return Math.min(2, Math.max(0, (current - 0.004) / 0.016))
  if (isColorLed(model) || model === 'rgb' || model === 'signal')
    return Math.min(model === 'signal' ? 1 : 2, Math.max(0, current / 0.02))
  const watts = Math.abs(current * voltage)
  const rated = model === 'lamp_3v' ? 0.3 : model === 'lamp_6v' ? 0.6 : 0.5
  return Math.min(2, watts / rated)
}
