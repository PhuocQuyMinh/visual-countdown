import { useCallback, useEffect, useRef } from 'react'
import type { TimerStatus } from '../types/timer'

type UseTickSoundOptions = {
  source: string | null
  enabled: boolean
  volume: number
  remainingTime: number
  status: TimerStatus
}

type UseTickSoundReturn = {
  preview: () => Promise<void>
  stop: () => void
}

export function useTickSound({
  source,
  enabled,
  volume,
  remainingTime,
  status
}: UseTickSoundOptions): UseTickSoundReturn {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const lastTickSecondRef = useRef<number | null>(null)

  useEffect(() => {
    lastTickSecondRef.current = null

    if (!source) {
      const currentAudio = audioRef.current

      if (currentAudio) {
        currentAudio.pause()
        currentAudio.currentTime = 0
      }

      audioRef.current = null
      return
    }

    const audio = new Audio()
    audio.preload = 'auto'
    audio.volume = Math.min(1, Math.max(0, volume / 100))
    audio.src = source

    audioRef.current = audio

    return () => {
      audio.pause()
      audio.currentTime = 0
      audio.removeAttribute('src')
      audio.load()

      if (audioRef.current === audio) {
        audioRef.current = null
      }
    }
  }, [source])

  useEffect(() => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    audio.volume = Math.min(1, Math.max(0, volume / 100))
  }, [volume])

  const stop = useCallback((): void => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    audio.pause()
    audio.currentTime = 0
  }, [])

  const playFromBeginning = useCallback(async (): Promise<void> => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    try {
      audio.pause()
      audio.currentTime = 0
      await audio.play()
    } catch (error) {
      console.error('Không thể phát tick sound:', error)
    }
  }, [])

  const preview = useCallback(async (): Promise<void> => {
    await playFromBeginning()
  }, [playFromBeginning])

  useEffect(() => {
    if (
      status !== 'running' ||
      !enabled ||
      !source
    ) {
      lastTickSecondRef.current = null
      stop()
      return
    }

    const currentSecond = Math.ceil(remainingTime / 1000)

    if (currentSecond <= 0) {
      stop()
      return
    }

    if (currentSecond === lastTickSecondRef.current) {
      return
    }

    lastTickSecondRef.current = currentSecond
    void playFromBeginning()
  }, [
    enabled,
    playFromBeginning,
    remainingTime,
    source,
    status,
    stop
  ])

  return {
    preview,
    stop
  }
}