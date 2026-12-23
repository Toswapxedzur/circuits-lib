import { useLayoutEffect, useRef, useState } from 'react'
import { Group, Ungroup, Lock, LockOpen, PackagePlus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import type { SceneProps } from './viewport'
import { visualBounds } from './board'
import { Button, label } from './ui'
import { Vector3 } from 'three'
import { poseOf } from './worldModel'
import { attachments, descendants, siteLabels } from './mounts'
import { Inspector } from './Inspector'
import { t, language } from './i18n'
import { drawerName } from './partNames'
import { caseVoltage } from './cells'
import { terminalInfo, potentials } from './probes'
import type { Part } from './types'
import { moduleParts, storeItem, shelf } from './modules'
import { uid } from './worlds'

export type Target = { kind: 'body' | 'object' | 'terminal'; pin: number }
type Props = {
  part: Part
  group: Part[]
  target: Target
  editor: SceneProps
  rotate: () => void
  remove: () => void
  bundle: (split: boolean) => void
  tick: number
  rotateKey: string
  adjust: () => void
  project: (x: number, y: number, z: number) => [number, number] | null
}

export function Context({
  part,
  group,
  target,
  editor,
  rotate,
  remove,
  bundle,
  tick,
  rotateKey,
  adjust,
  project,
}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [save, saving] = useState(false)
  const { board, readings, runtime, notice } = editor
  const locked = group.some((p) => p.locked)
  const fixed = locked || group.some((p) => p.loose)
  const close = () => editor.select(null)
  // Project every frame so the popover also follows orbit, zoom and free motion.
  useLayoutEffect(() => {
    let id = 0
    const el = ref.current!
    const hide = (e: KeyboardEvent) => {
      if (['Meta', 'Control'].includes(e.key) && !(e.target instanceof HTMLInputElement)) el.hidden = true
    }
    const reveal = () => {
      el.hidden = false
    }
    window.addEventListener('keydown', hide)
    window.addEventListener('keyup', reveal)
    window.addEventListener('blur', reveal)
    function position() {
      const bounds = visualBounds(part)
      const [x, y, z] =
        part.mount || part.boardId
          ? poseOf({ ...board, runtime }, part).elements.slice(12, 15)
          : (runtime?.bodies[part.id]?.position ?? [part.x, (bounds[1] + bounds[4]) / 2, part.z])
      const center = project(x, y, z)
      el.style.visibility = center ? 'visible' : 'hidden'
      if (center) {
        const [cx, cy] = center,
          w = el.offsetWidth,
          h = el.offsetHeight
        const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, hi))
        let east = cx + 32,
          west = cx - 32
        for (const q of group) {
          const pose = q.boardId || q.mount || q.loose ? poseOf({ ...board, runtime }, q) : undefined
          const extent = visualBounds(pose ? { ...q, x: 0, y: 0, z: 0, turn: 0 } : q)
          for (const ex of [extent[0], extent[3]])
            for (const ey of [extent[1], extent[4]])
              for (const ez of [extent[2], extent[5]]) {
                const edge = pose
                  ? project(...new Vector3(ex, ey, ez).applyMatrix4(pose).toArray())
                  : project(ex, ey, ez)
                if (edge) {
                  east = Math.max(east, edge[0] + 10)
                  west = Math.min(west, edge[0] - 10)
                }
              }
        }
        const right = east + w + 10 < innerWidth,
          left = west - w > 10
        const top = innerHeight > 520 ? (innerWidth < 780 ? 112 : 76) : 8,
          bottom = innerHeight > 520 ? (innerWidth <= 1000 ? 140 : 98) : 8
        const px = right ? east : left ? west - w : cx - w / 2
        const py = right || left ? cy - h / 2 : innerHeight - bottom - cy > cy - top ? cy + 48 : cy - h - 48
        el.style.left = Math.round(clamp(px, 8, innerWidth - w - 8)) + 'px'
        el.style.top = Math.round(clamp(py, top, innerHeight - h - bottom)) + 'px'
      }
      id = requestAnimationFrame(position)
    }
    position()
    return () => {
      cancelAnimationFrame(id)
      window.removeEventListener('keydown', hide)
      window.removeEventListener('keyup', reveal)
      window.removeEventListener('blur', reveal)
    }
  }, [part, runtime, target, group.length])
  function saveGroup(name: string) {
    try {
      if (!name.trim()) return
      if (shelf('3d').some((m) => m.kind === 'module' && m.name.toLowerCase() === name.trim().toLowerCase()))
        return notice(t('Name already used', '名称已被使用'))
      const parts = moduleParts(board, new Set(descendants(board, group).map((p) => p.id)))
      storeItem({ kind: 'module', mode: '3d', id: uid(), name: name.trim(), parts })
      saving(false)
      notice(t('Saved in Modules', '已存入模块'))
    } catch (err) {
      notice((err as Error).message)
    }
  }
  return (
    <div className="part-context" ref={ref}>
      {target.kind === 'object' ? (
        <Inspector
          editor={editor}
          part={part}
          left={false}
          tick={tick}
          rotate={rotate}
          rotateKey={rotateKey}
          endIndex={group.length === 1 ? target.pin : undefined}
          remove={remove}
        />
      ) : (
        <div className="surface context-body">
          {target.kind === 'terminal' && (
            <output>
              {terminalInfo(part, target.pin, board, potentials({ ...board, runtime }, readings))}
            </output>
          )}
          <div className="row">
            <strong>
              {group.length > 1
                ? t(group.length + ' selected', '选中 ' + group.length + ' 个')
                : part.caseCells
                  ? drawerName(part.model, language()) + ' · ' + caseVoltage(board, part) + ' V'
                  : part.model === 'battery_cell' && (part.mount || part.free)
                    ? drawerName(part.model, language())
                    : label(part.model)}
            </strong>
            <Button label={t('Close', '关闭')} onClick={close}>
              <X />
            </Button>
          </div>
          <div className="bar">
            {group.length > 1 &&
              (part.group && group.every((q) => q.group === part.group) ? (
                <Button label={t('Ungroup', '取消组合')} onClick={() => bundle(true)}>
                  <Ungroup />
                </Button>
              ) : (
                <Button label={t('Group', '组合')} onClick={() => bundle(false)}>
                  <Group />
                </Button>
              ))}
            <Button
              label={locked ? t('Unlock', '解锁') : t('Lock', '锁定')}
              onClick={() =>
                editor.change({
                  ...board,
                  parts: board.parts.map((q) => (group.includes(q) ? { ...q, locked: !locked } : q)),
                })
              }
            >
              {locked ? <Lock /> : <LockOpen />}
            </Button>
            {group.length === 1 &&
              ![
                'spotlight',
                'laser',
                'mirror',
                'splitter',
                'lens',
                'varres_clock',
                'varres_bar',
                'varres_tee',
              ].includes(part.model) && (
                <Button label={t('Properties', '属性')} onClick={adjust}>
                  <SlidersHorizontal />
                </Button>
              )}
            <Button label={t('Save module', '保存模块')} onClick={() => saving(!save)}>
              <PackagePlus />
            </Button>
            <Button label={t('Delete', '删除')} className="danger" onClick={remove} disabled={locked}>
              <Trash2 />
            </Button>
          </div>
          {group.length === 1 && (
            <>
              {part.mount && <small>{siteLabels[part.mount.port]()}</small>}
              <div className="mount-options">
                {attachments(board, part).map((model) => (
                  <button key={model} onClick={() => editor.setTool(model)}>
                    + {drawerName(model, language())}
                  </button>
                ))}
              </div>
            </>
          )}
          {save && (
            <form
              className="row"
              onSubmit={(e) => {
                e.preventDefault()
                saveGroup(String(new FormData(e.currentTarget).get('name')))
              }}
            >
              <input
                name="name"
                placeholder={t('Module name', '模块名称')}
                autoFocus
                maxLength={64}
                required
              />
              <button className="primary">{t('Save', '保存')}</button>
            </form>
          )}
        </div>
      )}
    </div>
  )
}
