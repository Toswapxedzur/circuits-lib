import { t } from './i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { actuated } from './partState'
import { soundModel } from './functional'
import type { Board, PhysicalState } from './types'
import { Button } from './ui'

// A short attack and independently decaying, inharmonic partials of a metal gong.
function ring(audio: AudioContext) {
  const start = audio.currentTime
  for (const [hz, peak, decay] of [
    [820, 0.065, 0.58],
    [1316, 0.04, 0.34],
    [2180, 0.023, 0.18],
  ]) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = hz
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(peak, start + 0.003)
    volume.gain.exponentialRampToValueAtTime(0.00001, start + decay)
    tone.connect(volume).connect(audio.destination)
    tone.start(start)
    tone.stop(start + decay)
  }
}

export function bellStrike(ids: string[], previous?: PhysicalState, current?: PhysicalState) {
  // Coalesce simultaneous hits so volume stays bounded regardless of board size.
  return ids.some((id) => actuated(current, id) && !actuated(previous, id))
}

export function monitorTones(ids: string[], previous?: PhysicalState, current?: PhysicalState) {
  const tones: { hz: number; level: number; click: boolean }[] = []
  for (const id of ids) {
    const sample = current?.instruments?.[id]
    const last = previous?.instruments?.[id]
    if (!sample?.tone || current?.tripped?.[id]) continue
    const click = sample.voltage !== undefined
    if (click ? sample.voltage === last?.voltage : sample.tick === last?.tick) continue
    const hz = Math.max(80, Math.min(2000, sample.tone))
    const level = Math.max(0, Math.min(1, sample.level ?? 1))
    if (level > 0 && !tones.some((tone) => tone.hz === hz)) tones.push({ hz, level, click })
    if (tones.length === 6) break
  }
  return tones
}

// Short grains stop even if the simulation pauses, disconnects or sleeps.
function play(audio: AudioContext, tones: ReturnType<typeof monitorTones>) {
  for (const { hz, level, click } of tones) {
    const start = audio.currentTime
    const end = start + (click ? 0.021 : 0.063)
    const oscillator = audio.createOscillator()
    const volume = audio.createGain()
    oscillator.frequency.value = hz
    const peak = (0.035 * level) / tones.length
    volume.gain.setValueAtTime(0, start)
    volume.gain.linearRampToValueAtTime(peak, start + 0.003)
    if (!click) volume.gain.setValueAtTime(peak, end - 0.015)
    volume.gain.linearRampToValueAtTime(0, end)
    oscillator.connect(volume).connect(audio.destination)
    oscillator.start(start)
    oscillator.stop(end)
  }
}

function BellControl({
  ids,
  monitors,
  runtime,
}: {
  ids: string[]
  monitors: string[]
  runtime?: PhysicalState
}) {
  const previous = useRef(runtime)
  const lastPlay = useRef(-1)
  const [audio, setAudio] = useState<AudioContext>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    return () => {
      void audio?.close()
    }
  }, [audio])
  useEffect(() => {
    if (audio?.state === 'running') {
      if (bellStrike(ids, previous.current, runtime)) ring(audio)
      if (audio.currentTime >= lastPlay.current + 0.025) {
        const tones = monitorTones(monitors, previous.current, runtime)
        if (tones.length) {
          play(audio, tones)
          lastPlay.current = audio.currentTime
        }
      }
    }
    previous.current = runtime
  }, [audio, ids, monitors, runtime])

  function toggle() {
    if (audio) return setAudio(undefined)
    try {
      // Only a local click can open the device. Loading a board stays silent.
      const context = new AudioContext()
      lastPlay.current = -1
      setAudio(context)
      void context.resume().catch(() => {
        if (context.state === 'closed') return
        setAudio(undefined)
        setFailed(true)
      })
    } catch {
      setFailed(true)
    }
  }

  return (
    <Button
      label={
        failed
          ? t('Sound unavailable', '无法播放声音')
          : monitors.length
            ? t('Circuit sound', '电路声音')
            : t('Bell sound', '电铃声')
      }
      disabled={failed}
      aria-pressed={!!audio}
      onClick={toggle}
    >
      {audio ? <Volume2 /> : <VolumeX />}
    </Button>
  )
}

export function BellSound({ board, runtime }: { board: Board; runtime?: PhysicalState }) {
  const ids = useMemo(() => board.parts.filter((p) => p.model === 'bell').map((p) => p.id), [board.parts])
  const monitors = useMemo(
    () => board.parts.filter((p) => !p.loose && soundModel(p.model)).map((p) => p.id),
    [board.parts],
  )
  return board.mode === '3d' && (ids.length || monitors.length) ? (
    <BellControl ids={ids} monitors={monitors} runtime={runtime} />
  ) : null
}
