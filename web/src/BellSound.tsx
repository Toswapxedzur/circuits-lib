import { t } from './i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { actuated } from './partState'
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

function BellControl({ ids, runtime }: { ids: string[]; runtime?: PhysicalState }) {
  const previous = useRef(runtime)
  const [audio, setAudio] = useState<AudioContext>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    return () => {
      void audio?.close()
    }
  }, [audio])
  useEffect(() => {
    if (audio?.state === 'running' && bellStrike(ids, previous.current, runtime)) ring(audio)
    previous.current = runtime
  }, [audio, ids, runtime])

  function toggle() {
    if (audio) return setAudio(undefined)
    try {
      // Only a local click can open the device. Loading a board stays silent.
      const context = new AudioContext()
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
      label={failed ? t('Bell sound unavailable', '无法播放电铃声') : t('Bell sound', '电铃声')}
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
  return ids.length ? <BellControl ids={ids} runtime={runtime} /> : null
}
