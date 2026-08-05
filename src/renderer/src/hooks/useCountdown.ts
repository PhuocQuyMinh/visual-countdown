import { useCallback, useEffect, useRef, useState } from 'react'
import type { TimerStatus } from '../types/timer'

type UseCountdownOptions = {
  initialDuration?: number
  onFinished?: () => void
}

type UseCountdownReturn = {
  remainingTime: number
  status: TimerStatus
  start: (duration?: number) => void
  pause: () => void
  resume: () => void
  reset: (duration?: number) => void
}

export function useCountdown({
  initialDuration = 240_000,
  onFinished
}: UseCountdownOptions = {}): UseCountdownReturn {
  const [remainingTime, setRemainingTime] = useState(initialDuration)
  const [status, setStatus] = useState<TimerStatus>('idle')

  const endTimestampRef = useRef<number | null>(null)
  const remainingTimeRef = useRef(initialDuration)
  const animationFrameRef = useRef<number | null>(null)
  const hasFinishedRef = useRef(false)

  const updateRemainingTime = useCallback(
  function updateTimer(): void {
    if (endTimestampRef.current === null) {
      return
    }

    const nextRemainingTime = Math.max(
      0,
      endTimestampRef.current - Date.now()
    )

    remainingTimeRef.current = nextRemainingTime
    setRemainingTime(nextRemainingTime)

    if (nextRemainingTime <= 0) {
      endTimestampRef.current = null
      animationFrameRef.current = null
      setStatus('finished')

      if (!hasFinishedRef.current) {
        hasFinishedRef.current = true
        onFinished?.()
      }

      return
    }

    animationFrameRef.current = requestAnimationFrame(updateTimer)
  },
  [onFinished]
)

  const cancelCurrentAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current)
      animationFrameRef.current = null
    }
  }, [])

  const start = useCallback(
    (duration?: number) => {
      cancelCurrentAnimation()

      const nextDuration =
        duration !== undefined ? Math.max(0, duration) : remainingTimeRef.current

      if (nextDuration <= 0) {
        remainingTimeRef.current = 0
        setRemainingTime(0)
        setStatus('finished')
        return
      }

      hasFinishedRef.current = false
      remainingTimeRef.current = nextDuration
      setRemainingTime(nextDuration)

      endTimestampRef.current = Date.now() + nextDuration
      setStatus('running')

      animationFrameRef.current = requestAnimationFrame(updateRemainingTime)
    },
    [cancelCurrentAnimation, updateRemainingTime]
  )

  const pause = useCallback(() => {
    if (status !== 'running' || endTimestampRef.current === null) {
      return
    }

    const nextRemainingTime = Math.max(
      0,
      endTimestampRef.current - Date.now()
    )

    cancelCurrentAnimation()

    endTimestampRef.current = null
    remainingTimeRef.current = nextRemainingTime
    setRemainingTime(nextRemainingTime)
    setStatus(nextRemainingTime > 0 ? 'paused' : 'finished')
  }, [cancelCurrentAnimation, status])

  const resume = useCallback(() => {
    if (status !== 'paused' || remainingTimeRef.current <= 0) {
      return
    }

    cancelCurrentAnimation()

    hasFinishedRef.current = false
    endTimestampRef.current = Date.now() + remainingTimeRef.current
    setStatus('running')

    animationFrameRef.current = requestAnimationFrame(updateRemainingTime)
  }, [cancelCurrentAnimation, status, updateRemainingTime])

  const reset = useCallback(
    (duration = initialDuration) => {
      cancelCurrentAnimation()

      const nextDuration = Math.max(0, duration)

      endTimestampRef.current = null
      remainingTimeRef.current = nextDuration
      hasFinishedRef.current = false

      setRemainingTime(nextDuration)
      setStatus('idle')
    },
    [cancelCurrentAnimation, initialDuration]
  )

  useEffect(() => {
    return () => {
      cancelCurrentAnimation()
    }
  }, [cancelCurrentAnimation])

  return {
    remainingTime,
    status,
    start,
    pause,
    resume,
    reset
  }
}