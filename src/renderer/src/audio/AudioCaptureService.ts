import { PCM_WORKLET_SOURCE } from '@shared/pcmWorkletSource'
import type { AudioSource, DesktopPlatform } from '@shared/types'

interface CaptureBinding {
  stream: MediaStream
  context: AudioContext
  sourceNode: MediaStreamAudioSourceNode
  workletNode: AudioWorkletNode
  sinkNode: GainNode
  diagnosticTimer: ReturnType<typeof setInterval>
}

interface StartOptions {
  sources: AudioSource[]
  microphoneDeviceId: string
  speakerDeviceId: string
  platform: DesktopPlatform
  onFrame: (source: AudioSource, samples: ArrayBuffer) => void
  onLevel: (source: AudioSource, level: number) => void
  onDiagnostic?: (message: string, details: Record<string, unknown>) => void
}

export interface AudioDevice {
  id: string
  label: string
  kind: 'microphone' | 'speaker'
}

const PSEUDO_DEVICE_IDS = new Set(['default', 'communications'])
const PCM_CHUNK_SAMPLES = 1_600
const WORKLET_FLUSH_TIMEOUT_MS = 150

const isPhysicalDeviceId = (deviceId: string): boolean =>
  Boolean(deviceId) && !PSEUDO_DEVICE_IDS.has(deviceId)

const buildOutputGroupIds = (devices: MediaDeviceInfo[]): Set<string> => {
  const groupIds = new Set<string>()
  for (const device of devices) {
    if (device.kind === 'audiooutput' && isPhysicalDeviceId(device.deviceId) && device.groupId) {
      groupIds.add(device.groupId)
    }
  }
  return groupIds
}

const hasMonitorLabel = (label: string): boolean => /\bmonitor\b/i.test(label)

export class AudioCaptureService {
  private readonly bindings = new Map<AudioSource, CaptureBinding>()
  private activeOptions: StartOptions | null = null
  private currentPlatform: DesktopPlatform = 'win32'

  public async listDevices(platform?: DesktopPlatform): Promise<AudioDevice[]> {
    const effectivePlatform = platform ?? this.currentPlatform
    const devices = await navigator.mediaDevices.enumerateDevices()
    const endpoints = new Map<string, AudioDevice>()
    devices.forEach((device) => {
      if (
        (device.kind !== 'audioinput' && device.kind !== 'audiooutput') ||
        !isPhysicalDeviceId(device.deviceId)
      ) {
        return
      }
      const kind = device.kind === 'audioinput' ? 'microphone' : 'speaker'
      const endpointKey = `${kind}:${device.groupId || device.deviceId}`
      if (effectivePlatform === 'linux') {
        if (device.kind === 'audioinput' && hasMonitorLabel(device.label)) {
          endpoints.set(`speaker:${device.groupId || device.deviceId}`, {
            id: device.deviceId,
            label: device.label,
            kind: 'speaker',
          })
          return
        }
        if (device.kind === 'audiooutput') return
      }
      if (!endpoints.has(endpointKey)) {
        endpoints.set(endpointKey, { id: device.deviceId, label: device.label, kind })
      }
    })
    return [...endpoints.values()]
  }

  public async start(options: StartOptions): Promise<void> {
    if (this.activeOptions !== null || this.bindings.size > 0) {
      throw new Error('Audio capture is already active.')
    }
    this.activeOptions = options
    this.currentPlatform = options.platform
    try {
      for (const source of options.sources) {
        const stream =
          source === 'microphone'
            ? await this.createMicrophoneStream(options.microphoneDeviceId)
            : await this.createSpeakerStream(options.speakerDeviceId)
        await this.attachStream(source, stream, options)
      }
    } catch (error) {
      await this.stop()
      throw error
    }
  }

  public async enableMicrophone(deviceId: string): Promise<void> {
    const options = this.activeOptions
    if (!options || this.bindings.has('microphone')) return
    const nextOptions: StartOptions = { ...options, microphoneDeviceId: deviceId }
    this.activeOptions = nextOptions
    const stream = await this.createMicrophoneStream(deviceId)
    if (this.activeOptions !== nextOptions) {
      this.stopStreamTracks(stream)
      return
    }
    await this.attachStream('microphone', stream, nextOptions)
  }

  public async disableSource(source: AudioSource): Promise<void> {
    const binding = this.bindings.get(source)
    if (!binding) return
    this.bindings.delete(source)
    await this.releaseBinding(binding, true)
  }

  public async stop(): Promise<void> {
    this.activeOptions = null
    const bindings = [...this.bindings.values()]
    this.bindings.clear()
    await Promise.allSettled(
      bindings.map(async (binding) => {
        await this.releaseBinding(binding, true)
      }),
    )
  }

  private async createMicrophoneStream(deviceId: string): Promise<MediaStream> {
    const devices = await this.listDevices()
    const selectedDeviceId = devices.some(
      (device) => device.kind === 'microphone' && device.id === deviceId,
    )
      ? deviceId
      : 'default'
    return navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        ...(isPhysicalDeviceId(selectedDeviceId) ? { deviceId: { exact: selectedDeviceId } } : {}),
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    })
  }

  private async createSpeakerStream(deviceId: string): Promise<MediaStream> {
    if (this.currentPlatform === 'linux') {
      return this.createLinuxSpeakerStream(deviceId)
    }
    const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true })
    stream.getVideoTracks().forEach((track) => {
      track.stop()
    })
    if (stream.getAudioTracks().length === 0) {
      stream.getTracks().forEach((track) => {
        track.stop()
      })
      throw new Error('The selected speaker did not provide loopback audio.')
    }
    return stream
  }

  private async createLinuxSpeakerStream(deviceId: string): Promise<MediaStream> {
    const devices = await navigator.mediaDevices.enumerateDevices()
    const monitorSources = this.findLinuxMonitorSources(devices)
    const selected = monitorSources.find((device) => device.deviceId === deviceId)
    const fallback = selected ?? monitorSources[0]
    if (!fallback) {
      throw new Error(
        'No monitor source found for speaker loopback. Ensure PulseAudio or PipeWire is running.',
      )
    }
    return navigator.mediaDevices.getUserMedia({
      video: false,
      audio: {
        deviceId: { exact: fallback.deviceId },
        channelCount: 1,
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
    })
  }

  private findLinuxMonitorSources(devices: MediaDeviceInfo[]): MediaDeviceInfo[] {
    const outputGroupIds = buildOutputGroupIds(devices)
    const labelMatches: MediaDeviceInfo[] = []
    const groupMatches: MediaDeviceInfo[] = []

    for (const device of devices) {
      if (device.kind !== 'audioinput' || !isPhysicalDeviceId(device.deviceId)) continue
      if (hasMonitorLabel(device.label) || /\.monitor$/i.test(device.deviceId)) {
        labelMatches.push(device)
      } else if (device.groupId && outputGroupIds.has(device.groupId)) {
        groupMatches.push(device)
      }
    }

    return labelMatches.length > 0 ? labelMatches : groupMatches
  }

  private async attachStream(
    source: AudioSource,
    stream: MediaStream,
    options: StartOptions,
  ): Promise<void> {
    const context = new AudioContext({ latencyHint: 'interactive' })
    let diagnosticTimer: ReturnType<typeof setInterval> | null = null
    try {
      const moduleUrl = URL.createObjectURL(
        new Blob([PCM_WORKLET_SOURCE], { type: 'text/javascript' }),
      )
      try {
        await context.audioWorklet.addModule(moduleUrl)
      } finally {
        URL.revokeObjectURL(moduleUrl)
      }
      const sourceNode = context.createMediaStreamSource(stream)
      const workletNode = new AudioWorkletNode(context, 'transcript-pcm-processor', {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        processorOptions: { targetRate: 16_000, chunkSize: PCM_CHUNK_SAMPLES },
      })
      const sinkNode = context.createGain()
      sinkNode.gain.value = 0
      let pcmFrames = 0
      let pcmBytes = 0
      let peakLevel = 0
      workletNode.port.onmessage = (
        event: MessageEvent<{ type: string; buffer?: ArrayBuffer; value?: number }>,
      ) => {
        if (event.data.type === 'pcm' && event.data.buffer) {
          pcmFrames += 1
          pcmBytes += event.data.buffer.byteLength
          options.onFrame(source, event.data.buffer)
        }
        if (event.data.type === 'level') {
          const level = event.data.value ?? 0
          peakLevel = Math.max(peakLevel, level)
          options.onLevel(source, level)
        }
      }
      sourceNode.connect(workletNode)
      workletNode.connect(sinkNode)
      sinkNode.connect(context.destination)
      const audioTrack = stream.getAudioTracks()[0]
      const trackSettings = audioTrack?.getSettings()
      options.onDiagnostic?.('Audio source attached.', {
        source,
        label: audioTrack?.label ?? 'Unknown audio endpoint',
        sampleRate: trackSettings?.sampleRate ?? context.sampleRate,
        channelCount: trackSettings?.channelCount ?? 0,
        contextSampleRate: context.sampleRate,
      })
      diagnosticTimer = setInterval(() => {
        options.onDiagnostic?.('Audio capture health.', {
          source,
          pcmFrames,
          pcmBytes,
          peakLevel: Number(peakLevel.toFixed(4)),
        })
        pcmFrames = 0
        pcmBytes = 0
        peakLevel = 0
      }, 5_000)
      if (context.state === 'suspended') await context.resume()
      this.bindings.set(source, {
        stream,
        context,
        sourceNode,
        workletNode,
        sinkNode,
        diagnosticTimer,
      })
    } catch (error) {
      if (diagnosticTimer) clearInterval(diagnosticTimer)
      this.stopStreamTracks(stream)
      await context.close().catch(() => undefined)
      throw error
    }
  }

  private async releaseBinding(binding: CaptureBinding, flush: boolean): Promise<void> {
    clearInterval(binding.diagnosticTimer)
    this.stopStreamTracks(binding.stream)
    try {
      if (flush) await this.flushWorklet(binding.workletNode)
    } finally {
      binding.workletNode.port.onmessage = null
      binding.sourceNode.disconnect()
      binding.workletNode.disconnect()
      binding.sinkNode.disconnect()
      await binding.context.close()
    }
  }

  private stopStreamTracks(stream: MediaStream): void {
    stream.getTracks().forEach((track) => {
      track.stop()
    })
  }

  private async flushWorklet(workletNode: AudioWorkletNode): Promise<void> {
    await new Promise<void>((resolve) => {
      let settled = false
      const finish = (): void => {
        if (settled) return
        settled = true
        clearTimeout(timeout)
        workletNode.port.removeEventListener('message', onMessage)
        resolve()
      }
      const onMessage = (event: MessageEvent<{ type?: string }>): void => {
        if (event.data.type === 'flushed') finish()
      }
      const timeout = setTimeout(finish, WORKLET_FLUSH_TIMEOUT_MS)
      workletNode.port.addEventListener('message', onMessage)
      workletNode.port.postMessage({ type: 'flush' })
    })
  }
}

export const captureService = new AudioCaptureService()
