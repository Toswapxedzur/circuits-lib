import { defaults } from './viewSettings'
import { t } from './i18n'
import { useEffect, useRef, useState } from 'react'
import type { World } from './worlds'
import type { Readings } from './types'
import { preview } from './thumbnails/queue'
import { Schematic } from './thumbnails/Schematic'

export function Thumbnail({ world, live = false }: { world: World; live?: boolean }) {
  const container = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [visible, setVisible] = useState(false)
  const [motion, setMotion] = useState(false)
  const [readings, setReadings] = useState<Readings>({})
  const [failed, setFailed] = useState(false)
  const flat = world.board.mode === '2d'
  const animate = live && motion

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(container.current!)
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const change = () => setMotion(!preference.matches)
    change()
    preference.addEventListener('change', change)
    return () => {
      observer.disconnect()
      preference.removeEventListener('change', change)
    }
  }, [])

  useEffect(() => {
    if (!visible) return
    const element = container.current!
    let stop: (() => void) | undefined
    const update = () => {
      stop?.()
      const { clientWidth, clientHeight } = element
      if (!clientWidth || !clientHeight) return
      setFailed(false)
      const target = canvas.current
      if (target) {
        // Supersample small cards, but bound the cost of the shared MSAA pass.
        const scale = Math.min(2, 800 / Math.max(clientWidth, clientHeight))
        const width = Math.max(1, Math.round(clientWidth * scale))
        const height = Math.max(1, Math.round(clientHeight * scale))
        if (target.width !== width) target.width = width
        if (target.height !== height) target.height = height
      }
      stop = preview({
        world,
        canvas: target,
        live: animate,
        schematic: setReadings,
        failed: () => setFailed(true),
      })
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => {
      observer.disconnect()
      stop?.()
    }
  }, [visible, world, animate])

  return (
    <span
      ref={container}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeItems: 'center',
        pointerEvents: 'none',
        background: flat ? '#1c202a' : defaults.background,
      }}
    >
      {!flat && visible && (
        <canvas
          key={world.id}
          ref={canvas}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
        />
      )}
      {flat && visible && <Schematic board={world.board} readings={readings} live={animate} />}
      {failed && <span>{t('Preview unavailable', '无法预览')}</span>}
    </span>
  )
}
