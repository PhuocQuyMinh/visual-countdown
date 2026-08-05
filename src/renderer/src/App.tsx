import type {
  ChangeEvent,
  PointerEvent as ReactPointerEvent
} from 'react'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from 'react'
import './assets/main.css'

import { useAudioTrack } from './hooks/useAudioTrack'
import { useCountdown } from './hooks/useCountdown'
import { useTickSound } from './hooks/useTickSound'
import { formatCountdown } from './utils/time'

type TimerStatus = 'idle' | 'running' | 'paused' | 'finished'
type QuestionTextAlign = 'left' | 'center' | 'right'
type AudioKind = 'tick' | 'background' | 'finish'

type CountdownBox = {
  left: number
  top: number
  width: number
  height: number
}

type QuestionBox = {
  left: number
  top: number
  width: number
}

type AppSettings = {
  minutes: number
  seconds: number

  questionText: string
  questionVisible: boolean
  questionFontSize: number
  questionFontFamily: string
  questionTextAlign: QuestionTextAlign
  questionTextColor: string
  questionBackgroundColor: string
  questionBackgroundOpacity: number
  questionBox: QuestionBox

  countdownBox: CountdownBox

  backgroundImage: string | null
  backgroundName: string
  backgroundDarkness: number
  backgroundBlur: number

  tickSound: string | null
  tickSoundName: string
  tickEnabled: boolean
  tickVolume: number

  backgroundMusic: string | null
  backgroundMusicName: string
  backgroundMusicEnabled: boolean
  backgroundMusicVolume: number

  finishSound: string | null
  finishSoundName: string
  finishSoundEnabled: boolean
  finishSoundVolume: number
}

type TimerSnapshot = {
  remainingTime: number
  status: TimerStatus
}

type ChannelMessage =
  | { type: 'SYNC_REQUEST' }
  | { type: 'SETTINGS_UPDATE'; settings: AppSettings }
  | { type: 'LAYOUT_UPDATE'; settings: AppSettings }
  | { type: 'TIMER_STATE'; snapshot: TimerSnapshot }
  | {
      type: 'COMMAND'
      command: 'start' | 'pause' | 'resume' | 'reset'
      duration?: number
    }
  | { type: 'PREVIEW_AUDIO'; kind: AudioKind }
  | { type: 'STOP_AUDIO'; kind: AudioKind }
  | { type: 'CENTER_COUNTDOWN' }

type CountdownInteraction = {
  mode: 'move' | 'resize'
  pointerId: number
  startX: number
  startY: number
  startBox: CountdownBox
}

type QuestionInteraction = {
  pointerId: number
  startX: number
  startY: number
  startBox: QuestionBox
}

const CHANNEL_NAME = 'visual-countdown-sync'
const DEFAULT_DURATION = 4 * 60 * 1000
const MIN_COUNTDOWN_WIDTH = 240
const MIN_COUNTDOWN_HEIGHT = 110
const MIN_QUESTION_WIDTH = 260

const QUESTION_FONTS = [
  { label: 'Inter', value: 'Inter, Arial, sans-serif' },
  { label: 'Arial', value: 'Arial, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Tahoma', value: 'Tahoma, sans-serif' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Impact', value: 'Impact, sans-serif' },
  { label: 'Arial Black', value: '"Arial Black", sans-serif' },
  { label: 'Courier New', value: '"Courier New", monospace' }
]

const DEFAULT_SETTINGS: AppSettings = {
  minutes: 4,
  seconds: 0,

  questionText: 'NỘI DUNG CÂU HỎI HIỂN THỊ TẠI ĐÂY',
  questionVisible: true,
  questionFontSize: 36,
  questionFontFamily: QUESTION_FONTS[0].value,
  questionTextAlign: 'center',
  questionTextColor: '#ffffff',
  questionBackgroundColor: '#000000',
  questionBackgroundOpacity: 35,
  questionBox: {
    left: 80,
    top: 34,
    width: 760
  },

  countdownBox: {
    left: 100,
    top: 180,
    width: 560,
    height: 230
  },

  backgroundImage: null,
  backgroundName: '',
  backgroundDarkness: 35,
  backgroundBlur: 0,

  tickSound: null,
  tickSoundName: '',
  tickEnabled: true,
  tickVolume: 65,

  backgroundMusic: null,
  backgroundMusicName: '',
  backgroundMusicEnabled: true,
  backgroundMusicVolume: 35,

  finishSound: null,
  finishSoundName: '',
  finishSoundEnabled: true,
  finishSoundVolume: 80
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), Math.max(min, max))
}

function hexWithOpacity(hex: string, opacity: number): string {
  const alpha = Math.round((clamp(opacity, 0, 100) / 100) * 255)
    .toString(16)
    .padStart(2, '0')

  return `${hex}${alpha}`
}

function getMode(): 'settings' | 'presentation' {
  return new URLSearchParams(window.location.search).get('mode') === 'settings'
    ? 'settings'
    : 'presentation'
}

function SettingsWindow(): React.JSX.Element {
  const channelRef = useRef<BroadcastChannel | null>(null)
  const hasMountedRef = useRef(false)
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS)

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [timerSnapshot, setTimerSnapshot] = useState<TimerSnapshot>({
    remainingTime: DEFAULT_DURATION,
    status: 'idle'
  })

  const [backgroundError, setBackgroundError] = useState('')
  const [tickError, setTickError] = useState('')
  const [musicError, setMusicError] = useState('')
  const [finishError, setFinishError] = useState('')

  const selectedDuration = useMemo(() => {
    return (
      Math.max(0, settings.minutes) * 60 +
      clamp(settings.seconds, 0, 59)
    ) * 1000
  }, [settings.minutes, settings.seconds])

  const patchSettings = useCallback(
    (patch: Partial<AppSettings>): void => {
      setSettings((current) => {
        const nextSettings = {
          ...current,
          ...patch
        }

        settingsRef.current = nextSettings
        return nextSettings
      })
    },
    []
  )

  const postMessage = useCallback((message: ChannelMessage): void => {
    channelRef.current?.postMessage(message)
  }, [])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    channelRef.current = channel

    channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data

      if (message.type === 'SYNC_REQUEST') {
        channel.postMessage({
          type: 'SETTINGS_UPDATE',
          settings: settingsRef.current
        } satisfies ChannelMessage)
      }

      if (message.type === 'TIMER_STATE') {
        setTimerSnapshot(message.snapshot)
      }

      if (message.type === 'LAYOUT_UPDATE') {
        settingsRef.current = message.settings
        setSettings(message.settings)
      }
    }

    channel.postMessage({
      type: 'SETTINGS_UPDATE',
      settings: settingsRef.current
    } satisfies ChannelMessage)

    return () => {
      channel.close()
      channelRef.current = null
    }
  }, [])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      return
    }

    postMessage({
      type: 'SETTINGS_UPDATE',
      settings
    })
  }, [postMessage, settings])

  const selectBackground = async (): Promise<void> => {
    try {
      setBackgroundError('')
      const file = await window.countdownAPI.selectBackgroundImage()

      if (file) {
        patchSettings({
          backgroundImage: file.dataUrl,
          backgroundName: file.name
        })
      }
    } catch (error) {
      console.error(error)
      setBackgroundError('Không thể đọc ảnh background.')
    }
  }

  const selectAudio = async (kind: AudioKind): Promise<void> => {
    try {
      const file = await window.countdownAPI.selectAudioFile()

      if (!file) {
        return
      }

      if (kind === 'tick') {
        setTickError('')
        patchSettings({
          tickSound: file.dataUrl,
          tickSoundName: file.name
        })
      }

      if (kind === 'background') {
        setMusicError('')
        patchSettings({
          backgroundMusic: file.dataUrl,
          backgroundMusicName: file.name
        })
      }

      if (kind === 'finish') {
        setFinishError('')
        patchSettings({
          finishSound: file.dataUrl,
          finishSoundName: file.name
        })
      }
    } catch (error) {
      console.error(error)

      if (kind === 'tick') {
        setTickError('Không thể đọc tick sound.')
      }

      if (kind === 'background') {
        setMusicError('Không thể đọc nhạc nền.')
      }

      if (kind === 'finish') {
        setFinishError('Không thể đọc âm báo hết giờ.')
      }
    }
  }

  const sendCommand = (
    command: 'start' | 'pause' | 'resume' | 'reset'
  ): void => {
    postMessage({
      type: 'COMMAND',
      command,
      duration: selectedDuration
    })
  }

  return (
    <main className="settings-app">
      <header className="settings-header">
        <div>
          <h1>Visual Countdown</h1>
          <p>Popup điều khiển</p>
        </div>

        <span className={`status-badge status-${timerSnapshot.status}`}>
          {timerSnapshot.status}
        </span>
      </header>

      <section className="settings-toolbar">
        <button
          type="button"
          onClick={() => {
            void window.countdownAPI.focusPresentation()
          }}
        >
          Mở màn hình chiếu
        </button>

        <button
          type="button"
          onClick={() => {
            void window.countdownAPI.togglePresentationFullscreen()
          }}
        >
          Toàn màn hình
        </button>
      </section>

      <section className="setting-section">
        <div className="section-title-row">
          <h2>Câu hỏi</h2>

          <label className="switch-control">
            <input
              type="checkbox"
              checked={settings.questionVisible}
              onChange={(event) => {
                patchSettings({ questionVisible: event.target.checked })
              }}
            />
            <span className="switch-slider" />
          </label>
        </div>

        <textarea
          className="question-input"
          rows={4}
          value={settings.questionText}
          placeholder="Nhập nội dung câu hỏi..."
          onChange={(event) => {
            patchSettings({ questionText: event.target.value })
          }}
        />

        <label className="select-setting">
          <span>Font chữ</span>

          <select
            value={settings.questionFontFamily}
            onChange={(event) => {
              patchSettings({ questionFontFamily: event.target.value })
            }}
          >
            {QUESTION_FONTS.map((font) => (
              <option key={font.label} value={font.value}>
                {font.label}
              </option>
            ))}
          </select>
        </label>

        <div className="text-align-setting">
          <span>Căn chữ trong khung</span>

          <div className="text-align-buttons">
            {(['left', 'center', 'right'] as QuestionTextAlign[]).map(
              (alignment) => (
                <button
                  key={alignment}
                  type="button"
                  className={
                    settings.questionTextAlign === alignment
                      ? 'active'
                      : ''
                  }
                  onClick={() => {
                    patchSettings({ questionTextAlign: alignment })
                  }}
                >
                  {alignment === 'left' && 'Trái'}
                  {alignment === 'center' && 'Giữa'}
                  {alignment === 'right' && 'Phải'}
                </button>
              )
            )}
          </div>
        </div>

        <div className="color-settings">
          <label>
            <span>Màu chữ</span>
            <input
              type="color"
              value={settings.questionTextColor}
              onChange={(event) => {
                patchSettings({ questionTextColor: event.target.value })
              }}
            />
          </label>

          <label>
            <span>Màu nền khung</span>
            <input
              type="color"
              value={settings.questionBackgroundColor}
              onChange={(event) => {
                patchSettings({
                  questionBackgroundColor: event.target.value
                })
              }}
            />
          </label>
        </div>

        <RangeSetting
          id="question-font-size"
          label="Cỡ chữ"
          value={settings.questionFontSize}
          min={18}
          max={100}
          suffix="px"
          onChange={(value) => {
            patchSettings({ questionFontSize: value })
          }}
        />

        <RangeSetting
          id="question-opacity"
          label="Độ trong nền khung"
          value={settings.questionBackgroundOpacity}
          min={0}
          max={100}
          suffix="%"
          onChange={(value) => {
            patchSettings({ questionBackgroundOpacity: value })
          }}
        />

        <RangeSetting
          id="question-width"
          label="Chiều rộng khung"
          value={settings.questionBox.width}
          min={260}
          max={3000}
          step={10}
          suffix="px"
          onChange={(value) => {
            patchSettings({
              questionBox: {
                ...settings.questionBox,
                width: value
              }
            })
          }}
        />
      </section>

      <section className="setting-section">
        <h2>Thời gian</h2>

        <div className="time-inputs">
          <label>
            Phút
            <input
              type="number"
              min="0"
              value={settings.minutes}
              disabled={timerSnapshot.status === 'running'}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                patchSettings({
                  minutes: Math.max(
                    0,
                    Math.floor(Number(event.target.value) || 0)
                  )
                })
              }}
            />
          </label>

          <label>
            Giây
            <input
              type="number"
              min="0"
              max="59"
              value={settings.seconds}
              disabled={timerSnapshot.status === 'running'}
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                patchSettings({
                  seconds: clamp(
                    Math.floor(Number(event.target.value) || 0),
                    0,
                    59
                  )
                })
              }}
            />
          </label>
        </div>

        <div className="selected-time-preview">
          Thời gian đã chọn:
          <strong>{formatCountdown(selectedDuration)}</strong>
        </div>

        <button
          type="button"
          className="layout-button"
          onClick={() => {
            postMessage({ type: 'CENTER_COUNTDOWN' })
          }}
        >
          Căn bộ đếm ra chính giữa
        </button>
      </section>

      <section className="setting-section">
        <h2>Background</h2>

        <div className="two-buttons">
          <button
            type="button"
            className="secondary-button"
            onClick={() => {
              void selectBackground()
            }}
          >
            Chọn ảnh
          </button>

          <button
            type="button"
            disabled={!settings.backgroundImage}
            onClick={() => {
              patchSettings({
                backgroundImage: null,
                backgroundName: ''
              })
            }}
          >
            Xóa ảnh
          </button>
        </div>

        <FileInformation
          label="Ảnh hiện tại"
          name={settings.backgroundName}
          fallback="Chưa chọn ảnh"
        />

        <RangeSetting
          id="background-darkness"
          label="Độ tối"
          value={settings.backgroundDarkness}
          min={0}
          max={90}
          suffix="%"
          onChange={(value) => {
            patchSettings({ backgroundDarkness: value })
          }}
        />

        <RangeSetting
          id="background-blur"
          label="Độ mờ"
          value={settings.backgroundBlur}
          min={0}
          max={20}
          suffix="px"
          onChange={(value) => {
            patchSettings({ backgroundBlur: value })
          }}
        />

        {backgroundError && (
          <p className="setting-error">{backgroundError}</p>
        )}
      </section>

      <AudioSettings
        title="Tick-tock sound"
        enabled={settings.tickEnabled}
        fileName={settings.tickSoundName}
        hasFile={Boolean(settings.tickSound)}
        volume={settings.tickVolume}
        description="Phát mỗi giây trong toàn bộ quá trình đếm ngược."
        onEnabledChange={(value) => {
          patchSettings({ tickEnabled: value })
        }}
        onSelect={() => {
          void selectAudio('tick')
        }}
        onPreview={() => {
          postMessage({ type: 'PREVIEW_AUDIO', kind: 'tick' })
        }}
        onStop={() => {
          postMessage({ type: 'STOP_AUDIO', kind: 'tick' })
        }}
        onRemove={() => {
          patchSettings({ tickSound: null, tickSoundName: '' })
        }}
        onVolumeChange={(value) => {
          patchSettings({ tickVolume: value })
        }}
        error={tickError}
      />

      <AudioSettings
        title="Nhạc nền"
        enabled={settings.backgroundMusicEnabled}
        fileName={settings.backgroundMusicName}
        hasFile={Boolean(settings.backgroundMusic)}
        volume={settings.backgroundMusicVolume}
        description="Phát lặp trong khi đếm và nhỏ dần khi hết giờ."
        onEnabledChange={(value) => {
          patchSettings({ backgroundMusicEnabled: value })
        }}
        onSelect={() => {
          void selectAudio('background')
        }}
        onPreview={() => {
          postMessage({ type: 'PREVIEW_AUDIO', kind: 'background' })
        }}
        onStop={() => {
          postMessage({ type: 'STOP_AUDIO', kind: 'background' })
        }}
        onRemove={() => {
          patchSettings({
            backgroundMusic: null,
            backgroundMusicName: ''
          })
        }}
        onVolumeChange={(value) => {
          patchSettings({ backgroundMusicVolume: value })
        }}
        error={musicError}
      />

      <AudioSettings
        title="Âm báo hết giờ"
        enabled={settings.finishSoundEnabled}
        fileName={settings.finishSoundName}
        hasFile={Boolean(settings.finishSound)}
        volume={settings.finishSoundVolume}
        description="Phát một lần sau khi đồng hồ về 00:00."
        onEnabledChange={(value) => {
          patchSettings({ finishSoundEnabled: value })
        }}
        onSelect={() => {
          void selectAudio('finish')
        }}
        onPreview={() => {
          postMessage({ type: 'PREVIEW_AUDIO', kind: 'finish' })
        }}
        onStop={() => {
          postMessage({ type: 'STOP_AUDIO', kind: 'finish' })
        }}
        onRemove={() => {
          patchSettings({ finishSound: null, finishSoundName: '' })
        }}
        onVolumeChange={(value) => {
          patchSettings({ finishSoundVolume: value })
        }}
        error={finishError}
      />

      <section className="setting-section sticky-controls">
        <h2>Điều khiển</h2>

        <div className="actions">
          <button
            type="button"
            className="primary-button"
            disabled={
              selectedDuration <= 0 ||
              timerSnapshot.status === 'running' ||
              timerSnapshot.status === 'paused'
            }
            onClick={() => {
              sendCommand('start')
            }}
          >
            Bắt đầu
          </button>

          <button
            type="button"
            disabled={
              timerSnapshot.status !== 'running' &&
              timerSnapshot.status !== 'paused'
            }
            onClick={() => {
              sendCommand(
                timerSnapshot.status === 'paused' ? 'resume' : 'pause'
              )
            }}
          >
            {timerSnapshot.status === 'paused'
              ? 'Tiếp tục'
              : 'Tạm dừng'}
          </button>

          <button
            type="button"
            onClick={() => {
              sendCommand('reset')
            }}
          >
            Đặt lại
          </button>
        </div>

        <div className="timer-information">
          <div>
            <span>Còn lại</span>
            <strong>
              {formatCountdown(timerSnapshot.remainingTime)}
            </strong>
          </div>
        </div>
      </section>
    </main>
  )
}

function PresentationWindow(): React.JSX.Element {
  const screenRef = useRef<HTMLElement | null>(null)
  const channelRef = useRef<BroadcastChannel | null>(null)
  const countdownInteractionRef =
    useRef<CountdownInteraction | null>(null)
  const questionInteractionRef =
    useRef<QuestionInteraction | null>(null)
  const finishSequenceRef = useRef(0)
  const previousStatusRef = useRef<TimerStatus>('idle')
  const settingsRef = useRef<AppSettings>(DEFAULT_SETTINGS)
  const commandHandlersRef = useRef<{
    start: (duration: number) => void
    pause: () => void
    resume: () => void
    reset: (duration: number) => void
    preview: (kind: AudioKind) => void
    stop: (kind: AudioKind) => void
  } | null>(null)

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)

  const {
    remainingTime,
    status,
    start,
    pause,
    resume,
    reset
  } = useCountdown({
    initialDuration: DEFAULT_DURATION
  })

  const {
    preview: previewTick,
    stop: stopTick
  } = useTickSound({
    source: settings.tickSound,
    enabled: settings.tickEnabled,
    volume: settings.tickVolume,
    remainingTime,
    status
  })

  const {
    play: playBackground,
    pause: pauseBackground,
    stop: stopBackground,
    preview: previewBackground,
    fadeOutAndStop: fadeOutBackground
  } = useAudioTrack({
    source: settings.backgroundMusic,
    volume: settings.backgroundMusicVolume,
    loop: true
  })

  const {
    play: playFinish,
    stop: stopFinish,
    preview: previewFinish
  } = useAudioTrack({
    source: settings.finishSound,
    volume: settings.finishSoundVolume,
    loop: false
  })

  const postMessage = useCallback((message: ChannelMessage): void => {
    channelRef.current?.postMessage(message)
  }, [])

  useEffect(() => {
    settingsRef.current = settings
  }, [settings])

  commandHandlersRef.current = {
    start: (duration: number): void => {
      const currentSettings = settingsRef.current

      finishSequenceRef.current += 1
      stopTick()
      stopFinish()
      stopBackground()
      start(duration)

      if (
        currentSettings.backgroundMusicEnabled &&
        currentSettings.backgroundMusic
      ) {
        void playBackground()
      }
    },

    pause: (): void => {
      pause()
      pauseBackground()
    },

    resume: (): void => {
      const currentSettings = settingsRef.current

      resume()

      if (
        currentSettings.backgroundMusicEnabled &&
        currentSettings.backgroundMusic
      ) {
        void playBackground()
      }
    },

    reset: (duration: number): void => {
      finishSequenceRef.current += 1
      stopTick()
      stopBackground()
      stopFinish()
      reset(duration)
    },

    preview: (kind: AudioKind): void => {
      if (kind === 'tick') {
        void previewTick()
      }

      if (kind === 'background') {
        void previewBackground()
      }

      if (kind === 'finish') {
        void previewFinish()
      }
    },

    stop: (kind: AudioKind): void => {
      if (kind === 'tick') {
        stopTick()
      }

      if (kind === 'background') {
        stopBackground()
      }

      if (kind === 'finish') {
        stopFinish()
      }
    }
  }

  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL_NAME)
    channelRef.current = channel

    channel.onmessage = (event: MessageEvent<ChannelMessage>) => {
      const message = event.data

      if (message.type === 'SETTINGS_UPDATE') {
        settingsRef.current = message.settings
        setSettings(message.settings)
        return
      }

      if (message.type === 'COMMAND') {
        const currentSettings = settingsRef.current
        const duration =
          message.duration ??
          (
            currentSettings.minutes * 60 +
            currentSettings.seconds
          ) * 1000

        if (message.command === 'start') {
          commandHandlersRef.current?.start(duration)
        }

        if (message.command === 'pause') {
          commandHandlersRef.current?.pause()
        }

        if (message.command === 'resume') {
          commandHandlersRef.current?.resume()
        }

        if (message.command === 'reset') {
          commandHandlersRef.current?.reset(duration)
        }

        return
      }

      if (message.type === 'PREVIEW_AUDIO') {
        commandHandlersRef.current?.preview(message.kind)
        return
      }

      if (message.type === 'STOP_AUDIO') {
        commandHandlersRef.current?.stop(message.kind)
        return
      }

      if (message.type === 'CENTER_COUNTDOWN') {
        const screen = screenRef.current
        const currentSettings = settingsRef.current

        if (!screen) {
          return
        }

        const rect = screen.getBoundingClientRect()
        const centeredSettings = {
          ...currentSettings,
          countdownBox: {
            ...currentSettings.countdownBox,
            left: clamp(
              (rect.width - currentSettings.countdownBox.width) / 2,
              0,
              rect.width - currentSettings.countdownBox.width
            ),
            top: clamp(
              (rect.height - currentSettings.countdownBox.height) / 2,
              0,
              rect.height - currentSettings.countdownBox.height
            )
          }
        }

        settingsRef.current = centeredSettings
        setSettings(centeredSettings)
        channel.postMessage({
          type: 'LAYOUT_UPDATE',
          settings: centeredSettings
        } satisfies ChannelMessage)
      }
    }

    channel.postMessage({ type: 'SYNC_REQUEST' } satisfies ChannelMessage)

    return () => {
      channel.close()
      channelRef.current = null
    }
  }, [])

  useEffect(() => {
    postMessage({
      type: 'TIMER_STATE',
      snapshot: {
        remainingTime,
        status
      }
    })
  }, [postMessage, remainingTime, status])

  useEffect(() => {
    const previousStatus = previousStatusRef.current

    if (
      previousStatus !== 'finished' &&
      status === 'finished'
    ) {
      stopTick()

      const sequenceId = finishSequenceRef.current + 1
      finishSequenceRef.current = sequenceId

      void fadeOutBackground(700).then(() => {
        if (
          finishSequenceRef.current === sequenceId &&
          settings.finishSoundEnabled &&
          settings.finishSound
        ) {
          void playFinish()
        }
      })
    }

    previousStatusRef.current = status
  }, [
    fadeOutBackground,
    playFinish,
    settings.finishSound,
    settings.finishSoundEnabled,
    status,
    stopTick
  ])

  useEffect(() => {
    if (!settings.backgroundMusicEnabled) {
      stopBackground()
    }
  }, [settings.backgroundMusicEnabled, stopBackground])

  useEffect(() => {
    if (!settings.finishSoundEnabled) {
      stopFinish()
    }
  }, [settings.finishSoundEnabled, stopFinish])

  const updateLayout = (nextSettings: AppSettings): void => {
    setSettings(nextSettings)
    postMessage({
      type: 'LAYOUT_UPDATE',
      settings: nextSettings
    })
  }

  const beginCountdownInteraction = (
    event: ReactPointerEvent<HTMLDivElement>,
    mode: 'move' | 'resize'
  ): void => {
    event.preventDefault()
    event.stopPropagation()

    countdownInteractionRef.current = {
      mode,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startBox: settings.countdownBox
    }

    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const moveCountdown = (
    event: ReactPointerEvent<HTMLDivElement>
  ): void => {
    const interaction = countdownInteractionRef.current
    const screen = screenRef.current

    if (
      !interaction ||
      interaction.pointerId !== event.pointerId ||
      !screen
    ) {
      return
    }

    const rect = screen.getBoundingClientRect()
    const deltaX = event.clientX - interaction.startX
    const deltaY = event.clientY - interaction.startY
    let nextBox = interaction.startBox

    if (interaction.mode === 'move') {
      nextBox = {
        ...interaction.startBox,
        left: clamp(
          interaction.startBox.left + deltaX,
          0,
          rect.width - interaction.startBox.width
        ),
        top: clamp(
          interaction.startBox.top + deltaY,
          0,
          rect.height - interaction.startBox.height
        )
      }
    } else {
      nextBox = {
        ...interaction.startBox,
        width: clamp(
          interaction.startBox.width + deltaX,
          MIN_COUNTDOWN_WIDTH,
          rect.width - interaction.startBox.left
        ),
        height: clamp(
          interaction.startBox.height + deltaY,
          MIN_COUNTDOWN_HEIGHT,
          rect.height - interaction.startBox.top
        )
      }
    }

    updateLayout({
      ...settings,
      countdownBox: nextBox
    })
  }

  const endCountdownInteraction = (
    event: ReactPointerEvent<HTMLDivElement>
  ): void => {
    countdownInteractionRef.current = null

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const beginQuestionInteraction = (
    event: ReactPointerEvent<HTMLDivElement>
  ): void => {
    event.preventDefault()
    event.stopPropagation()

    questionInteractionRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startBox: settings.questionBox
    }

    event.currentTarget.setPointerCapture(event.pointerId)
  }

  const moveQuestion = (
    event: ReactPointerEvent<HTMLDivElement>
  ): void => {
    const interaction = questionInteractionRef.current
    const screen = screenRef.current

    if (
      !interaction ||
      interaction.pointerId !== event.pointerId ||
      !screen
    ) {
      return
    }

    const rect = screen.getBoundingClientRect()
    const deltaX = event.clientX - interaction.startX
    const deltaY = event.clientY - interaction.startY
    const estimatedHeight = Math.max(
      80,
      settings.questionFontSize * 2.5
    )

    updateLayout({
      ...settings,
      questionBox: {
        ...interaction.startBox,
        left: clamp(
          interaction.startBox.left + deltaX,
          0,
          rect.width - interaction.startBox.width
        ),
        top: clamp(
          interaction.startBox.top + deltaY,
          0,
          rect.height - estimatedHeight
        )
      }
    })
  }

  const endQuestionInteraction = (
    event: ReactPointerEvent<HTMLDivElement>
  ): void => {
    questionInteractionRef.current = null

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  const totalRemainingSeconds = Math.ceil(remainingTime / 1000)
  const isDanger =
    status === 'running' &&
    totalRemainingSeconds > 0 &&
    totalRemainingSeconds <= 10
  const isFinished = status === 'finished'

  const countdownFontSize = Math.max(
    64,
    Math.min(
      settings.countdownBox.height * 0.72,
      settings.countdownBox.width * 0.34
    )
  )

  return (
    <main
      ref={screenRef}
      className={`presentation-app ${
        isFinished ? 'countdown-screen-finished' : ''
      }`}
    >
      <button
        type="button"
        className="presentation-settings-button"
        onClick={() => {
          void window.countdownAPI.openSettings()
        }}
      >
        Mở cài đặt
      </button>
      {settings.backgroundImage && (
        <img
          className="background-image"
          src={settings.backgroundImage}
          alt=""
          aria-hidden="true"
          style={{
            filter: `blur(${settings.backgroundBlur}px)`,
            transform: `scale(${1 + settings.backgroundBlur / 100})`
          }}
        />
      )}

      <div
        className="background-darkness"
        style={{
          backgroundColor:
            `rgb(0 0 0 / ${settings.backgroundDarkness}%)`
        }}
      />

      {settings.questionVisible &&
        settings.questionText.trim() && (
          <div
            className="question-box"
            style={{
              left: `${settings.questionBox.left}px`,
              top: `${settings.questionBox.top}px`,
              width: `${settings.questionBox.width}px`,
              color: settings.questionTextColor,
              fontFamily: settings.questionFontFamily,
              fontSize: `${settings.questionFontSize}px`,
              textAlign: settings.questionTextAlign,
              backgroundColor: hexWithOpacity(
                settings.questionBackgroundColor,
                settings.questionBackgroundOpacity
              )
            }}
            onPointerDown={beginQuestionInteraction}
            onPointerMove={moveQuestion}
            onPointerUp={endQuestionInteraction}
            onPointerCancel={endQuestionInteraction}
          >
            <div className="question-display">
              {settings.questionText}
            </div>
          </div>
        )}

      <div
        className="countdown-box"
        style={{
          left: `${settings.countdownBox.left}px`,
          top: `${settings.countdownBox.top}px`,
          width: `${settings.countdownBox.width}px`,
          height: `${settings.countdownBox.height}px`
        }}
        onPointerDown={(event) => {
          beginCountdownInteraction(event, 'move')
        }}
        onPointerMove={moveCountdown}
        onPointerUp={endCountdownInteraction}
        onPointerCancel={endCountdownInteraction}
      >
        <div
          className={[
            'countdown',
            isDanger ? 'danger' : '',
            isFinished ? 'finished' : ''
          ]
            .filter(Boolean)
            .join(' ')}
          style={{ fontSize: `${countdownFontSize}px` }}
        >
          {formatCountdown(remainingTime)}
        </div>

        <div
          className="countdown-resize-handle"
          onPointerDown={(event) => {
            beginCountdownInteraction(event, 'resize')
          }}
        />
      </div>
    </main>
  )
}

type RangeSettingProps = {
  id: string
  label: string
  value: number
  min: number
  max: number
  step?: number
  suffix: string
  onChange: (value: number) => void
}

function RangeSetting({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange
}: RangeSettingProps): React.JSX.Element {
  return (
    <div className="range-setting">
      <div className="range-header">
        <label htmlFor={id}>{label}</label>
        <span>
          {Math.round(value)}
          {suffix}
        </span>
      </div>

      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => {
          onChange(Number(event.target.value))
        }}
      />
    </div>
  )
}

function FileInformation({
  label,
  name,
  fallback
}: {
  label: string
  name: string
  fallback: string
}): React.JSX.Element {
  return (
    <div className="selected-file">
      <span>{label}</span>
      <strong title={name}>{name || fallback}</strong>
    </div>
  )
}

type AudioSettingsProps = {
  title: string
  enabled: boolean
  fileName: string
  hasFile: boolean
  volume: number
  description: string
  error: string
  onEnabledChange: (value: boolean) => void
  onSelect: () => void
  onPreview: () => void
  onStop: () => void
  onRemove: () => void
  onVolumeChange: (value: number) => void
}

function AudioSettings({
  title,
  enabled,
  fileName,
  hasFile,
  volume,
  description,
  error,
  onEnabledChange,
  onSelect,
  onPreview,
  onStop,
  onRemove,
  onVolumeChange
}: AudioSettingsProps): React.JSX.Element {
  return (
    <section className="setting-section">
      <div className="section-title-row">
        <h2>{title}</h2>

        <label className="switch-control">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => {
              onEnabledChange(event.target.checked)
            }}
          />
          <span className="switch-slider" />
        </label>
      </div>

      <div className="audio-actions">
        <button
          type="button"
          className="secondary-button"
          onClick={onSelect}
        >
          Chọn file
        </button>

        <button
          type="button"
          disabled={!hasFile}
          onClick={onPreview}
        >
          Nghe thử
        </button>

        <button
          type="button"
          disabled={!hasFile}
          onClick={onStop}
        >
          Dừng
        </button>
      </div>

      <div className="selected-audio">
        <FileInformation
          label="File hiện tại"
          name={fileName}
          fallback="Chưa chọn file"
        />

        {hasFile && (
          <button
            type="button"
            className="small-remove-button"
            onClick={onRemove}
          >
            Xóa
          </button>
        )}
      </div>

      <RangeSetting
        id={`${title}-volume`}
        label="Âm lượng"
        value={volume}
        min={0}
        max={100}
        suffix="%"
        onChange={onVolumeChange}
      />

      <p className="setting-description">{description}</p>

      {error && <p className="setting-error">{error}</p>}
    </section>
  )
}

function App(): React.JSX.Element {
  return getMode() === 'settings'
    ? <SettingsWindow />
    : <PresentationWindow />
}

export default App
