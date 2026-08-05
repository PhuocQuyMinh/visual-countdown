import type { ChangeEvent } from 'react'
import { useEffect, useMemo, useRef, useState } from 'react'
import './assets/main.css'

import { useAudioTrack } from './hooks/useAudioTrack'
import { useCountdown } from './hooks/useCountdown'
import { useTickSound } from './hooks/useTickSound'
import { formatCountdown } from './utils/time'

const DEFAULT_MINUTES = 4
const DEFAULT_SECONDS = 0

function App(): React.JSX.Element {
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES)
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS)

  const [backgroundImage, setBackgroundImage] = useState<string | null>(null)
  const [backgroundName, setBackgroundName] = useState('')
  const [backgroundDarkness, setBackgroundDarkness] = useState(35)
  const [backgroundBlur, setBackgroundBlur] = useState(0)
  const [backgroundError, setBackgroundError] = useState('')

  const [tickSound, setTickSound] = useState<string | null>(null)
  const [tickSoundName, setTickSoundName] = useState('')
  const [tickEnabled, setTickEnabled] = useState(true)
  const [tickVolume, setTickVolume] = useState(65)
  const [audioError, setAudioError] = useState('')

  const [backgroundMusic, setBackgroundMusic] = useState<string | null>(null)
  const [backgroundMusicName, setBackgroundMusicName] = useState('')
  const [backgroundMusicEnabled, setBackgroundMusicEnabled] = useState(true)
  const [backgroundMusicVolume, setBackgroundMusicVolume] = useState(35)
  const [musicError, setMusicError] = useState('')

  const [finishSound, setFinishSound] = useState<string | null>(null)
  const [finishSoundName, setFinishSoundName] = useState('')
  const [finishSoundEnabled, setFinishSoundEnabled] = useState(true)
  const [finishSoundVolume, setFinishSoundVolume] = useState(80)
  const [finishSoundError, setFinishSoundError] = useState('')

  const selectedDuration = useMemo(() => {
    const safeMinutes = Math.max(0, minutes)
    const safeSeconds = Math.min(59, Math.max(0, seconds))

    return (safeMinutes * 60 + safeSeconds) * 1000
  }, [minutes, seconds])

  const {
    remainingTime,
    status,
    start,
    pause,
    resume,
    reset
  } = useCountdown({
    initialDuration:
      (DEFAULT_MINUTES * 60 + DEFAULT_SECONDS) * 1000
  })

  const {
    preview: previewTickSound,
    stop: stopTickSound
  } = useTickSound({
    source: tickSound,
    enabled: tickEnabled,
    volume: tickVolume,
    remainingTime,
    status
  })

  const {
    play: playBackgroundMusic,
    pause: pauseBackgroundMusic,
    stop: stopBackgroundMusic,
    preview: previewBackgroundMusic,
    fadeOutAndStop: fadeOutBackgroundMusic
  } = useAudioTrack({
    source: backgroundMusic,
    volume: backgroundMusicVolume,
    loop: true
  })

  const {
    play: playFinishSound,
    stop: stopFinishSound,
    preview: previewFinishSound
  } = useAudioTrack({
    source: finishSound,
    volume: finishSoundVolume,
    loop: false
  })

  const previousStatusRef = useRef(status)
  const finishSequenceRef = useRef(0)

  const totalRemainingSeconds = Math.ceil(remainingTime / 1000)

  const isDanger =
    status === 'running' &&
    totalRemainingSeconds > 0 &&
    totalRemainingSeconds <= 10

  const isFinished = status === 'finished'

  const countdownClassName = [
    'countdown',
    isDanger ? 'danger' : '',
    isFinished ? 'finished' : ''
  ]
    .filter(Boolean)
    .join(' ')

  useEffect(() => {
    const previousStatus = previousStatusRef.current

    if (
      previousStatus !== 'finished' &&
      status === 'finished'
    ) {
      stopTickSound()

      const sequenceId = finishSequenceRef.current + 1
      finishSequenceRef.current = sequenceId

      void fadeOutBackgroundMusic(700).then(() => {
        const sequenceIsStillValid =
          finishSequenceRef.current === sequenceId

        if (
          sequenceIsStillValid &&
          finishSoundEnabled &&
          finishSound
        ) {
          void playFinishSound()
        }
      })
    }

    previousStatusRef.current = status
  }, [
    fadeOutBackgroundMusic,
    finishSound,
    finishSoundEnabled,
    playFinishSound,
    status,
    stopTickSound
  ])

  useEffect(() => {
    if (!backgroundMusicEnabled) {
      stopBackgroundMusic()
    }
  }, [backgroundMusicEnabled, stopBackgroundMusic])

  useEffect(() => {
    if (!finishSoundEnabled) {
      stopFinishSound()
    }
  }, [finishSoundEnabled, stopFinishSound])

  const handleMinutesChange = (
    event: ChangeEvent<HTMLInputElement>
  ): void => {
    const nextValue = Number(event.target.value)

    setMinutes(
      Number.isFinite(nextValue)
        ? Math.max(0, Math.floor(nextValue))
        : 0
    )
  }

  const handleSecondsChange = (
    event: ChangeEvent<HTMLInputElement>
  ): void => {
    const nextValue = Number(event.target.value)

    setSeconds(
      Number.isFinite(nextValue)
        ? Math.min(59, Math.max(0, Math.floor(nextValue)))
        : 0
    )
  }

  const handleStart = (): void => {
    if (selectedDuration <= 0) {
      return
    }

    finishSequenceRef.current += 1

    stopTickSound()
    stopFinishSound()
    stopBackgroundMusic()

    start(selectedDuration)

    if (backgroundMusicEnabled && backgroundMusic) {
      void playBackgroundMusic()
    }
  }

  const handlePauseOrResume = (): void => {
    if (status === 'running') {
      pause()
      pauseBackgroundMusic()
      return
    }

    if (status === 'paused') {
      resume()

      if (backgroundMusicEnabled && backgroundMusic) {
        void playBackgroundMusic()
      }
    }
  }

  const handleReset = (): void => {
    finishSequenceRef.current += 1

    stopTickSound()
    stopBackgroundMusic()
    stopFinishSound()
    reset(selectedDuration)
  }

  const handleSelectBackground = async (): Promise<void> => {
    try {
      setBackgroundError('')

      const selectedImage =
        await window.countdownAPI.selectBackgroundImage()

      if (!selectedImage) {
        return
      }

      setBackgroundImage(selectedImage.dataUrl)
      setBackgroundName(selectedImage.name)
    } catch (error) {
      console.error('Không thể chọn background:', error)
      setBackgroundError('Không thể mở hoặc đọc ảnh background.')
    }
  }

  const handleRemoveBackground = (): void => {
    setBackgroundImage(null)
    setBackgroundName('')
    setBackgroundError('')
  }

  const handleSelectTickSound = async (): Promise<void> => {
    try {
      setAudioError('')

      const selectedAudio =
        await window.countdownAPI.selectAudioFile()

      if (!selectedAudio) {
        return
      }

      stopTickSound()
      setTickSound(selectedAudio.dataUrl)
      setTickSoundName(selectedAudio.name)
    } catch (error) {
      console.error('Không thể chọn tick sound:', error)
      setAudioError('Không thể mở hoặc đọc file âm thanh tick-tock.')
    }
  }

  const handleRemoveTickSound = (): void => {
    stopTickSound()
    setTickSound(null)
    setTickSoundName('')
    setAudioError('')
  }

  const handleSelectBackgroundMusic = async (): Promise<void> => {
    try {
      setMusicError('')

      const selectedAudio =
        await window.countdownAPI.selectAudioFile()

      if (!selectedAudio) {
        return
      }

      stopBackgroundMusic()
      setBackgroundMusic(selectedAudio.dataUrl)
      setBackgroundMusicName(selectedAudio.name)
    } catch (error) {
      console.error('Không thể chọn nhạc nền:', error)
      setMusicError('Không thể mở hoặc đọc file nhạc nền.')
    }
  }

  const handleRemoveBackgroundMusic = (): void => {
    stopBackgroundMusic()
    setBackgroundMusic(null)
    setBackgroundMusicName('')
    setMusicError('')
  }

  const handleSelectFinishSound = async (): Promise<void> => {
    try {
      setFinishSoundError('')

      const selectedAudio =
        await window.countdownAPI.selectAudioFile()

      if (!selectedAudio) {
        return
      }

      stopFinishSound()
      setFinishSound(selectedAudio.dataUrl)
      setFinishSoundName(selectedAudio.name)
    } catch (error) {
      console.error('Không thể chọn âm báo hết giờ:', error)
      setFinishSoundError('Không thể mở hoặc đọc âm báo hết giờ.')
    }
  }

  const handleRemoveFinishSound = (): void => {
    stopFinishSound()
    setFinishSound(null)
    setFinishSoundName('')
    setFinishSoundError('')
  }

  return (
    <main className="app">
      <section
        className={`countdown-screen ${isFinished ? 'countdown-screen-finished' : ''
          }`}
      >
        {backgroundImage && (
          <img
            className="background-image"
            src={backgroundImage}
            alt=""
            aria-hidden="true"
            style={{
              filter: `blur(${backgroundBlur}px)`,
              transform: `scale(${1 + backgroundBlur / 100})`
            }}
          />
        )}

        <div
          className="background-darkness"
          style={{
            backgroundColor: `rgb(0 0 0 / ${backgroundDarkness}%)`
          }}
        />

        <div className={countdownClassName}>
          {formatCountdown(remainingTime)}
        </div>

        <div className="timer-status">
          {status === 'idle' && 'Sẵn sàng'}
          {status === 'running' && 'Đang đếm ngược'}
          {status === 'paused' && 'Đã tạm dừng'}
          {status === 'finished' && 'Hết giờ'}
        </div>
      </section>

      <aside className="control-panel">
        <header className="control-header">
          <div>
            <h1>Visual Countdown</h1>
            <p>
              Ứng dụng đếm ngược cho sự kiện và trình chiếu.
            </p>
          </div>

          <span className={`status-badge status-${status}`}>
            {status}
          </span>
        </header>

        <section className="setting-section">
          <h2>Thời gian</h2>

          <div className="time-inputs">
            <label>
              Phút
              <input
                type="number"
                min="0"
                value={minutes}
                disabled={status === 'running'}
                onChange={handleMinutesChange}
              />
            </label>

            <label>
              Giây
              <input
                type="number"
                min="0"
                max="59"
                value={seconds}
                disabled={status === 'running'}
                onChange={handleSecondsChange}
              />
            </label>
          </div>

          <div className="selected-time-preview">
            Thời gian đã chọn:
            <strong>{formatCountdown(selectedDuration)}</strong>
          </div>
        </section>

        <section className="setting-section">
          <h2>Background</h2>

          <div className="background-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleSelectBackground}
            >
              Chọn ảnh
            </button>

            <button
              type="button"
              disabled={!backgroundImage}
              onClick={handleRemoveBackground}
            >
              Xóa ảnh
            </button>
          </div>

          <div className="selected-background">
            <span>Ảnh hiện tại</span>
            <strong title={backgroundName}>
              {backgroundName || 'Chưa chọn ảnh'}
            </strong>
          </div>

          {backgroundImage && (
            <div className="background-thumbnail">
              <img
                src={backgroundImage}
                alt="Ảnh background đã chọn"
              />
            </div>
          )}

          <div className="range-setting">
            <div className="range-header">
              <label htmlFor="background-darkness">
                Độ tối
              </label>
              <span>{backgroundDarkness}%</span>
            </div>

            <input
              id="background-darkness"
              type="range"
              min="0"
              max="90"
              step="1"
              value={backgroundDarkness}
              onChange={(event) => {
                setBackgroundDarkness(Number(event.target.value))
              }}
            />
          </div>

          <div className="range-setting">
            <div className="range-header">
              <label htmlFor="background-blur">
                Độ mờ
              </label>
              <span>{backgroundBlur}px</span>
            </div>

            <input
              id="background-blur"
              type="range"
              min="0"
              max="20"
              step="1"
              value={backgroundBlur}
              onChange={(event) => {
                setBackgroundBlur(Number(event.target.value))
              }}
            />
          </div>

          {backgroundError && (
            <p className="setting-error">{backgroundError}</p>
          )}
        </section>

        <section className="setting-section">
          <div className="section-title-row">
            <h2>Tick-tock sound</h2>

            <label className="switch-control">
              <input
                type="checkbox"
                checked={tickEnabled}
                onChange={(event) => {
                  setTickEnabled(event.target.checked)
                }}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="audio-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleSelectTickSound}
            >
              Chọn âm thanh
            </button>

            <button
              type="button"
              disabled={!tickSound}
              onClick={() => {
                void previewTickSound()
              }}
            >
              Nghe thử
            </button>
          </div>

          <div className="selected-audio">
            <div className="audio-file-information">
              <span>File hiện tại</span>
              <strong title={tickSoundName}>
                {tickSoundName || 'Chưa chọn âm thanh'}
              </strong>
            </div>

            {tickSound && (
              <button
                type="button"
                className="small-remove-button"
                onClick={handleRemoveTickSound}
              >
                Xóa
              </button>
            )}
          </div>

          <div className="range-setting">
            <div className="range-header">
              <label htmlFor="tick-volume">
                Âm lượng
              </label>
              <span>{tickVolume}%</span>
            </div>

            <input
              id="tick-volume"
              type="range"
              min="0"
              max="100"
              step="1"
              value={tickVolume}
              onChange={(event) => {
                setTickVolume(Number(event.target.value))
              }}
            />
          </div>

          <p className="setting-description">
            Tick-tock phát mỗi giây trong toàn bộ quá trình đếm ngược.
          </p>

          {audioError && (
            <p className="setting-error">{audioError}</p>
          )}
        </section>

        <section className="setting-section">
          <div className="section-title-row">
            <h2>Nhạc nền</h2>

            <label className="switch-control">
              <input
                type="checkbox"
                checked={backgroundMusicEnabled}
                onChange={(event) => {
                  setBackgroundMusicEnabled(event.target.checked)
                }}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="audio-actions audio-actions-three">
            <button
              type="button"
              className="secondary-button"
              onClick={handleSelectBackgroundMusic}
            >
              Chọn nhạc
            </button>

            <button
              type="button"
              disabled={!backgroundMusic}
              onClick={() => {
                void previewBackgroundMusic()
              }}
            >
              Nghe thử
            </button>

            <button
              type="button"
              disabled={!backgroundMusic}
              onClick={stopBackgroundMusic}
            >
              Dừng
            </button>
          </div>

          <div className="selected-audio">
            <div className="audio-file-information">
              <span>File hiện tại</span>
              <strong title={backgroundMusicName}>
                {backgroundMusicName || 'Chưa chọn nhạc nền'}
              </strong>
            </div>

            {backgroundMusic && (
              <button
                type="button"
                className="small-remove-button"
                onClick={handleRemoveBackgroundMusic}
              >
                Xóa
              </button>
            )}
          </div>

          <div className="range-setting">
            <div className="range-header">
              <label htmlFor="background-music-volume">
                Âm lượng
              </label>
              <span>{backgroundMusicVolume}%</span>
            </div>

            <input
              id="background-music-volume"
              type="range"
              min="0"
              max="100"
              step="1"
              value={backgroundMusicVolume}
              onChange={(event) => {
                setBackgroundMusicVolume(Number(event.target.value))
              }}
            />
          </div>

          <p className="setting-description">
            Nhạc nền phát lặp trong khi đếm ngược và nhỏ dần khi hết giờ.
          </p>

          {musicError && (
            <p className="setting-error">{musicError}</p>
          )}
        </section>

        <section className="setting-section">
          <div className="section-title-row">
            <h2>Âm báo hết giờ</h2>

            <label className="switch-control">
              <input
                type="checkbox"
                checked={finishSoundEnabled}
                onChange={(event) => {
                  setFinishSoundEnabled(event.target.checked)
                }}
              />
              <span className="switch-slider" />
            </label>
          </div>

          <div className="audio-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={handleSelectFinishSound}
            >
              Chọn âm báo
            </button>

            <button
              type="button"
              disabled={!finishSound}
              onClick={() => {
                void previewFinishSound()
              }}
            >
              Nghe thử
            </button>
          </div>

          <div className="selected-audio">
            <div className="audio-file-information">
              <span>File hiện tại</span>
              <strong title={finishSoundName}>
                {finishSoundName || 'Chưa chọn âm báo'}
              </strong>
            </div>

            {finishSound && (
              <button
                type="button"
                className="small-remove-button"
                onClick={handleRemoveFinishSound}
              >
                Xóa
              </button>
            )}
          </div>

          <div className="range-setting">
            <div className="range-header">
              <label htmlFor="finish-sound-volume">
                Âm lượng
              </label>
              <span>{finishSoundVolume}%</span>
            </div>

            <input
              id="finish-sound-volume"
              type="range"
              min="0"
              max="100"
              step="1"
              value={finishSoundVolume}
              onChange={(event) => {
                setFinishSoundVolume(Number(event.target.value))
              }}
            />
          </div>

          <p className="setting-description">
            Âm báo phát một lần sau khi đồng hồ về 00:00.
          </p>

          {finishSoundError && (
            <p className="setting-error">{finishSoundError}</p>
          )}
        </section>

        <section className="setting-section">
          <h2>Điều khiển</h2>

          <div className="actions">
            <button
              type="button"
              className="primary-button"
              disabled={
                selectedDuration <= 0 ||
                status === 'running' ||
                status === 'paused'
              }
              onClick={handleStart}
            >
              Bắt đầu
            </button>

            <button
              type="button"
              disabled={
                status !== 'running' &&
                status !== 'paused'
              }
              onClick={handlePauseOrResume}
            >
              {status === 'paused' ? 'Tiếp tục' : 'Tạm dừng'}
            </button>

            <button
              type="button"
              onClick={handleReset}
            >
              Đặt lại
            </button>
          </div>
        </section>

        <section className="setting-section">
          <h2>Trạng thái hiện tại</h2>

          <div className="timer-information">
            <div>
              <span>Thời gian còn lại</span>
              <strong>{formatCountdown(remainingTime)}</strong>
            </div>

            <div>
              <span>Trạng thái</span>
              <strong>{status}</strong>
            </div>
          </div>
        </section>
      </aside>
    </main>
  )
}

export default App
