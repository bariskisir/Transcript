import { LOCAL_TRANSCRIPTION_LANGUAGES } from '@shared/localTranscription'
import { ORDERED_OPENROUTER_TRANSCRIPTION_LANGUAGES } from '@shared/openrouter'
import { getActiveTranscriptionLanguage } from '@shared/transcription'
import { TRANSLATION_TARGET_LANGUAGES, type TranslationTargetLanguage } from '@shared/translation'
import type { AppSettingsPatch } from '@shared/types'
import { ChevronDown, Languages, Mic, MicOff, Radio, Square, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { type AudioDevice, captureService } from '@renderer/audio/AudioCaptureService'
import { useTranslation } from '@renderer/hooks/useTranslation'
import { useAppSelector } from '@renderer/state/useAppStore'
import { Button } from '@renderer/ui/Button'
import { FloatingMenu, type MenuItem } from '@renderer/ui/DropdownMenu'
import { Tooltip } from '@renderer/ui/Feedback'
import { SelectField, type SelectOption } from '@renderer/ui/SelectField'
import { Switch } from '@renderer/ui/Switch'
import { formatLanguageName } from '@renderer/utils/languageNames'
import styles from './ControlBar.module.css'

interface ControlBarProps {
  onSettingsChange: (patch: AppSettingsPatch) => Promise<void>
  onStart: () => Promise<void>
  onStop: () => Promise<void>
  onToggleMicrophone: () => Promise<void>
}

export const ControlBar = ({
  onSettingsChange,
  onStart,
  onStop,
  onToggleMicrophone,
}: ControlBarProps): React.JSX.Element => {
  const settings = useAppSelector((state) => state.settings)
  const platform = useAppSelector((state) => state.platform)
  const sessionState = useAppSelector((state) => state.session.state)
  const levels = useAppSelector((state) => state.levels)
  const deepgramModels = useAppSelector((state) => state.deepgramModels)
  const localModels = useAppSelector((state) => state.localModels)
  const [devices, setDevices] = useState<AudioDevice[]>([])
  const [deviceMenu, setDeviceMenu] = useState<{
    kind: 'microphone' | 'speaker'
    anchor: { x: number; y: number }
  } | null>(null)
  const { t, locale } = useTranslation()

  const busy = sessionState !== 'idle'
  const transitioning = sessionState === 'connecting' || sessionState === 'stopping'
  const stopping = sessionState === 'stopping'
  const canStop = sessionState === 'connecting' || sessionState === 'recording'
  const deepgramSettings = settings.transcriptionProviderSettings.deepgram
  const localSettings = settings.transcriptionProviderSettings.local
  const selectedLocalModel = localModels.find((model) => model.id === localSettings.modelId)

  useEffect(() => {
    const refreshDevices = (): void => {
      void captureService
        .listDevices(platform)
        .then(setDevices)
        .catch(() => setDevices([]))
    }
    refreshDevices()
    navigator.mediaDevices?.addEventListener?.('devicechange', refreshDevices)
    return () => navigator.mediaDevices?.removeEventListener?.('devicechange', refreshDevices)
  }, [platform])

  useEffect(() => {
    if (busy) setDeviceMenu(null)
  }, [busy])

  const microphones = devices.filter((device) => device.kind === 'microphone')
  const speakers = devices.filter((device) => device.kind === 'speaker')
  const microphoneDeviceId = microphones.some((device) => device.id === settings.microphoneDeviceId)
    ? settings.microphoneDeviceId
    : 'default'
  const speakerDeviceId = speakers.some((device) => device.id === settings.speakerDeviceId)
    ? settings.speakerDeviceId
    : 'default'
  const speakerSupported = platform === 'win32' || platform === 'linux'
  const speakerEnabled = settings.speakerEnabled && speakerSupported

  const activeMicrophoneLabel =
    microphoneDeviceId === 'default'
      ? t('controls.defaultDevice')
      : (microphones.find((device) => device.id === microphoneDeviceId)?.label ??
        t('controls.defaultDevice'))
  const activeSpeakerLabel =
    speakerDeviceId === 'default'
      ? t('controls.defaultSpeaker')
      : (speakers.find((device) => device.id === speakerDeviceId)?.label ??
        t('controls.defaultSpeaker'))

  const activeTranscriptionSettings =
    settings.transcriptionProviderSettings[settings.transcriptionProvider]
  const activeSpeechLanguage = getActiveTranscriptionLanguage(activeTranscriptionSettings)

  const speechLanguageOptions = useMemo<SelectOption<string>[]>(() => {
    const languages =
      settings.transcriptionProvider === 'deepgram'
        ? (deepgramModels.find((model) => model.id === deepgramSettings.model)?.languages ?? [
            deepgramSettings.language,
          ])
        : settings.transcriptionProvider === 'local'
          ? (selectedLocalModel?.languages ?? [...LOCAL_TRANSCRIPTION_LANGUAGES])
          : ORDERED_OPENROUTER_TRANSCRIPTION_LANGUAGES
    const supportsAuto =
      settings.transcriptionProvider === 'openrouter' ||
      (settings.transcriptionProvider === 'local' &&
        (selectedLocalModel?.supportsLanguageDetection ?? true))
    const uniqueLanguages = [...new Set(languages)]
    return [
      ...(supportsAuto
        ? [
            {
              value: settings.transcriptionProvider === 'local' ? 'auto' : '',
              label: t('settings.automaticLanguage'),
              searchText: t('settings.automaticLanguage'),
            },
          ]
        : []),
      ...uniqueLanguages.map((code) => {
        const label = formatLanguageName(code, locale, t('settings.automaticLanguage'))
        return { value: code, label, searchText: `${label} ${code}` }
      }),
    ]
  }, [
    deepgramModels,
    deepgramSettings.language,
    deepgramSettings.model,
    locale,
    selectedLocalModel,
    settings.transcriptionProvider,
    t,
  ])

  const translationLanguageOptions = useMemo<SelectOption<TranslationTargetLanguage>[]>(() => {
    const names = new Intl.DisplayNames([locale, 'en'], { type: 'language' })
    return TRANSLATION_TARGET_LANGUAGES.map((code) => {
      let label = code.toUpperCase()
      try {
        label = names.of(code) ?? label
      } catch {
        label = code.toUpperCase()
      }
      return { value: code, label, searchText: `${label} ${code}` }
    })
  }, [locale])

  const updateSpeechLanguage = (language: string): void => {
    if (settings.transcriptionProvider === 'deepgram') {
      void onSettingsChange({
        transcriptionProviderSettings: {
          deepgram: {
            language,
            ...(language.startsWith('en') ? {} : { redaction: 'none' as const }),
          },
        },
      })
      return
    }
    if (settings.transcriptionProvider === 'openrouter') {
      void onSettingsChange({
        transcriptionProviderSettings: { openrouter: { language } },
      })
      return
    }
    void onSettingsChange({ transcriptionProviderSettings: { local: { language } } })
  }

  const deviceMenuItems = useMemo<MenuItem[]>(() => {
    if (!deviceMenu) return []
    if (deviceMenu.kind === 'microphone') {
      return [
        {
          key: 'default',
          label: t('controls.defaultDevice'),
          checked: microphoneDeviceId === 'default',
          onSelect: () =>
            void onSettingsChange({ microphoneDeviceId: 'default', microphoneEnabled: true }),
        },
        ...microphones.map((device, index) => ({
          key: device.id,
          label: device.label || `${t('controls.microphone')} ${index + 1}`,
          checked: microphoneDeviceId === device.id,
          onSelect: () =>
            void onSettingsChange({ microphoneDeviceId: device.id, microphoneEnabled: true }),
        })),
      ]
    }
    return [
      {
        key: 'default',
        label: t('controls.defaultSpeaker'),
        checked: speakerDeviceId === 'default',
        onSelect: () => void onSettingsChange({ speakerDeviceId: 'default', speakerEnabled: true }),
      },
      ...speakers.map((device, index) => ({
        key: device.id,
        label: device.label || `${t('controls.speaker')} ${index + 1}`,
        checked: speakerDeviceId === device.id,
        onSelect: () => void onSettingsChange({ speakerDeviceId: device.id, speakerEnabled: true }),
      })),
    ]
  }, [deviceMenu, microphoneDeviceId, microphones, onSettingsChange, speakerDeviceId, speakers, t])

  const openDeviceMenu = (
    kind: 'microphone' | 'speaker',
    event: React.MouseEvent<HTMLButtonElement>,
  ): void => {
    const pillRect =
      event.currentTarget.parentElement?.getBoundingClientRect() ??
      event.currentTarget.getBoundingClientRect()
    setDeviceMenu((current) =>
      current?.kind === kind
        ? null
        : { kind, anchor: { x: pillRect.left, y: pillRect.bottom + 4 } },
    )
  }

  const micLevelPercent = settings.microphoneEnabled
    ? Math.min(100, Math.round(levels.microphone * 100))
    : 0
  const speakerLevelPercent = speakerEnabled ? Math.min(100, Math.round(levels.speaker * 100)) : 0

  return (
    <section className={styles.bar}>
      <Tooltip placement="bottom" title={canStop ? t('controls.stop') : t('controls.start')}>
        <Button
          size="sm"
          className={styles.recordButton}
          variant={canStop ? 'danger' : 'primary'}
          loading={stopping}
          disabled={stopping}
          aria-label={canStop ? t('controls.stop') : t('controls.start')}
          icon={canStop ? <Square size={11} fill="currentColor" /> : <Radio size={13} />}
          onClick={() => void (canStop ? onStop() : onStart())}
        >
          <span className={styles.recordLabel}>
            {canStop ? t('controls.stop') : t('controls.start')}
          </span>
        </Button>
      </Tooltip>

      <span className={styles.divider} aria-hidden="true" />

      <div className={styles.sources}>
        <div className={`${styles.pill} ${settings.microphoneEnabled ? styles.pillMicActive : ''}`}>
          <Tooltip
            placement="bottom"
            title={`${t('controls.microphone')}: ${activeMicrophoneLabel}`}
          >
            <button
              type="button"
              className={`${styles.pillMain} ${settings.microphoneEnabled ? styles.micOn : styles.sourceOff}`}
              disabled={transitioning}
              aria-pressed={settings.microphoneEnabled}
              aria-label={t('controls.microphone')}
              onClick={() => void onToggleMicrophone()}
            >
              {settings.microphoneEnabled ? <Mic size={14} /> : <MicOff size={14} />}
            </button>
          </Tooltip>
          <button
            type="button"
            className={styles.pillChevron}
            disabled={busy}
            aria-label={t('controls.microphone')}
            aria-expanded={deviceMenu?.kind === 'microphone'}
            onClick={(event) => openDeviceMenu('microphone', event)}
          >
            <ChevronDown size={11} />
          </button>
          <span
            className={`${styles.levelBar} ${styles.levelMic}`}
            style={{ width: `${micLevelPercent}%` }}
            aria-hidden="true"
          />
        </div>

        <div className={`${styles.pill} ${speakerEnabled ? styles.pillSpeakerActive : ''}`}>
          <Tooltip
            placement="bottom"
            title={
              speakerSupported
                ? `${t('controls.speaker')}: ${activeSpeakerLabel}`
                : t('controls.unavailable')
            }
          >
            <button
              type="button"
              className={`${styles.pillMain} ${speakerEnabled ? styles.speakerOn : styles.sourceOff}`}
              disabled={busy || !speakerSupported}
              aria-pressed={speakerEnabled}
              aria-label={t('controls.speaker')}
              onClick={() => void onSettingsChange({ speakerEnabled: !speakerEnabled })}
            >
              {speakerEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
            </button>
          </Tooltip>
          <button
            type="button"
            className={styles.pillChevron}
            disabled={busy || !speakerSupported}
            aria-label={t('controls.speaker')}
            aria-expanded={deviceMenu?.kind === 'speaker'}
            onClick={(event) => openDeviceMenu('speaker', event)}
          >
            <ChevronDown size={11} />
          </button>
          <span
            className={`${styles.levelBar} ${styles.levelSpeaker}`}
            style={{ width: `${speakerLevelPercent}%` }}
            aria-hidden="true"
          />
        </div>

        <div className={styles.languageGroup}>
          <Languages size={13} className={styles.groupIcon} />
          <Tooltip placement="bottom" title={t('controls.speechLanguage')}>
            <SelectField<string>
              className={styles.languageSelect}
              size="sm"
              searchable
              searchPlaceholder={t('settings.searchModels')}
              value={activeSpeechLanguage}
              disabled={busy}
              ariaLabel={t('controls.speechLanguage')}
              options={speechLanguageOptions}
              onChange={updateSpeechLanguage}
            />
          </Tooltip>
        </div>

        <div className={styles.translationGroup}>
          <Tooltip placement="bottom" title={t('controls.translateTo')}>
            <span className={styles.translationLabel}>
              <Languages size={13} className={styles.groupIcon} />
              {t('controls.translateTo')}
            </span>
          </Tooltip>
          <Switch
            size="sm"
            checked={settings.translationEnabled}
            disabled={transitioning}
            ariaLabel={t('controls.translateTo')}
            onChange={(translationEnabled) => void onSettingsChange({ translationEnabled })}
          />
          <SelectField<TranslationTargetLanguage>
            className={styles.translationSelect}
            size="sm"
            searchable
            searchPlaceholder={t('settings.searchModels')}
            value={settings.translationTargetLanguage}
            disabled={!settings.translationEnabled || transitioning}
            ariaLabel={t('settings.translateTo')}
            options={translationLanguageOptions}
            onChange={(translationTargetLanguage) =>
              void onSettingsChange({ translationTargetLanguage })
            }
          />
        </div>
      </div>

      <span className={styles.spacer} aria-hidden="true" />

      <FloatingMenu
        open={deviceMenu !== null}
        anchor={deviceMenu?.anchor ?? null}
        items={deviceMenuItems}
        onClose={() => setDeviceMenu(null)}
      />
    </section>
  )
}
