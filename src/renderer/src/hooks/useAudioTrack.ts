import { useCallback, useEffect, useRef } from 'react'

type UseAudioTrackOptions = {
  source: string | null
  volume: number
  loop?: boolean
}

type UseAudioTrackReturn = {
  play: () => Promise<void>
  pause: () => void
  stop: () => void
  preview: () => Promise<void>
  fadeOutAndStop: (duration?: number) => Promise<void>
}

export function useAudioTrack({
  source,
  volume,
  loop = false
}: UseAudioTrackOptions): UseAudioTrackReturn {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const fadeIntervalRef = useRef<number | null>(null)

  const clearFadeInterval = useCallback((): void => {
    if (fadeIntervalRef.current !== null) {
      window.clearInterval(fadeIntervalRef.current)
      fadeIntervalRef.current = null
    }
  }, [])

  useEffect(() => {
    clearFadeInterval()

    const previousAudio = audioRef.current

    if (previousAudio) {
      previousAudio.pause()
      previousAudio.currentTime = 0
      previousAudio.removeAttribute('src')
      previousAudio.load()
    }

    if (!source) {
      audioRef.current = null
      return
    }

    const audio = new Audio()

    audio.src = source
    audio.preload = 'auto'
    audio.loop = loop
    audio.volume = Math.min(1, Math.max(0, volume / 100))

    audioRef.current = audio

    return () => {
      clearFadeInterval()

      audio.pause()
      audio.currentTime = 0
      audio.removeAttribute('src')
      audio.load()

      if (audioRef.current === audio) {
        audioRef.current = null
      }
    }
  }, [clearFadeInterval, loop, source])

  useEffect(() => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    audio.volume = Math.min(1, Math.max(0, volume / 100))
  }, [volume])

  const play = useCallback(async (): Promise<void> => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    clearFadeInterval()
    audio.volume = Math.min(1, Math.max(0, volume / 100))

    try {
      await audio.play()
    } catch (error) {
      console.error('Không thể phát âm thanh:', error)
    }
  }, [clearFadeInterval, volume])

  const pause = useCallback((): void => {
    clearFadeInterval()
    audioRef.current?.pause()
  }, [clearFadeInterval])

  const stop = useCallback((): void => {
    clearFadeInterval()

    const audio = audioRef.current

    if (!audio) {
      return
    }

    audio.pause()
    audio.currentTime = 0
    audio.volume = Math.min(1, Math.max(0, volume / 100))
  }, [clearFadeInterval, volume])

  const preview = useCallback(async (): Promise<void> => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    clearFadeInterval()

    audio.pause()
    audio.currentTime = 0
    audio.volume = Math.min(1, Math.max(0, volume / 100))

    try {
      await audio.play()
    } catch (error) {
      console.error('Không thể nghe thử âm thanh:', error)
    }
  }, [clearFadeInterval, volume])

  const fadeOutAndStop = useCallback(
    async (duration = 700): Promise<void> => {
      const audio = audioRef.current

      if (!audio || audio.paused) {
        stop()
        return
      }

      clearFadeInterval()

      const startingVolume = audio.volume
      const frameDuration = 50
      const steps = Math.max(1, Math.ceil(duration / frameDuration))
      let currentStep = 0

      await new Promise<void>((resolve) => {
        fadeIntervalRef.current = window.setInterval(() => {
          currentStep += 1

          const progress = currentStep / steps
          audio.volume = Math.max(
            0,
            startingVolume * (1 - progress)
          )

          if (currentStep >= steps) {
            clearFadeInterval()

            audio.pause()
            audio.currentTime = 0
            audio.volume = Math.min(
              1,
              Math.max(0, volume / 100)
            )

            resolve()
          }
        }, frameDuration)
      })
    },
    [clearFadeInterval, stop, volume]
  )

  return {
    play,
    pause,
    stop,
    preview,
    fadeOutAndStop
  }
}