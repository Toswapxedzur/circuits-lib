import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { boardSizes, finishes, isBoardFinish, palettes, validSize, type BoardFinish } from './baseboard'
import { t } from './i18n'
import { Thumbnail } from './Thumbnail'
import { world } from './worlds'
import type { Board } from './types'
import './boardFields.css'

const names: Record<BoardFinish, [string, string]> = {
  clear: ['Translucent', '半透明'],
  red: ['Red', '红色'],
  orange: ['Orange', '橙色'],
  yellow: ['Yellow', '黄色'],
  lime: ['Lime', '青柠绿'],
  green: ['Green', '绿色'],
  teal: ['Teal', '青绿色'],
  cyan: ['Cyan', '青色'],
  azure: ['Azure', '天蓝色'],
  blue: ['Blue', '蓝色'],
  violet: ['Violet', '蓝紫色'],
  purple: ['Purple', '紫色'],
  pink: ['Pink', '粉色'],
  white: ['White', '白色'],
  lgray: ['Light gray', '浅灰色'],
  dgray: ['Dark gray', '深灰色'],
}
export const finishName = (id: BoardFinish) => t(...names[id])

export function boardValues(form: FormData) {
  const finish = form.get('finish')
  return {
    cols: Number(form.get('cols')),
    rows: Number(form.get('rows')),
    finish: isBoardFinish(finish) ? finish : ('clear' as const),
  }
}

export function BoardFields({ board, onResize }: { board?: Board; onResize?: () => void }) {
  const [columns, setColumns] = useState(String(board?.cols ?? 12))
  const [lines, setLines] = useState(String(board?.rows ?? 8))
  const [finish, select] = useState<BoardFinish>(board?.finish ?? 'clear')
  const cols = Number(columns),
    rows = Number(lines)
  const preview = useMemo(
    () =>
      validSize(cols, rows) ? world({ mode: '3d', title: 'Baseboard', cols, rows, finish, parts: [] }) : null,
    [cols, rows, finish],
  )
  return (
    <div className="board-fields">
      <div className="board-sample">
        {preview ? (
          <Thumbnail world={preview} />
        ) : (
          <span role="alert">
            {t(
              'Use 1–4,096 per side and up to 100,000 posts.',
              '每边可设置 1 至 4096 个接点，总计最多 10 万个。',
            )}
          </span>
        )}
      </div>
      <div className="sizes" role="group" aria-label={t('Board size', '底板尺寸')}>
        {boardSizes.map(([x, y]) => (
          <button
            key={x}
            type="button"
            aria-pressed={cols === x && rows === y}
            onClick={() => {
              onResize?.()
              setColumns(String(x))
              setLines(String(y))
            }}
          >
            {x} × {y}
          </button>
        ))}
      </div>
      <div className="row">
        <label>
          {t('Columns', '列数')}
          <input
            type="number"
            name="cols"
            required
            min={1}
            max={4096}
            value={columns}
            onChange={(e) => setColumns(e.target.value)}
          />
        </label>
        <label>
          {t('Rows', '行数')}
          <input
            type="number"
            name="rows"
            required
            min={1}
            max={4096}
            value={lines}
            onChange={(e) => setLines(e.target.value)}
          />
        </label>
      </div>
      <div className="board-caption">
        <span>{t('Baseboard', '底板')}</span>
        <strong>{finishName(finish)}</strong>
      </div>
      <input type="hidden" name="finish" value={finish} />
      <div className="swatches" role="group" aria-label={t('Baseboard finish', '底板材质与颜色')}>
        {finishes.map((id) => {
          const colors = palettes[id].split(' ')
          return (
            <button
              key={id}
              type="button"
              aria-pressed={finish === id}
              aria-label={finishName(id)}
              title={finishName(id)}
              onClick={() => select(id)}
            >
              <span
                style={
                  id === 'clear'
                    ? undefined
                    : {
                        background:
                          'linear-gradient(140deg,#' +
                          colors[5] +
                          ',#' +
                          colors[3] +
                          ' 52%,#' +
                          colors[1] +
                          ')',
                      }
                }
              >
                {finish === id && <Check />}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
