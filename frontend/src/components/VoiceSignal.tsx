import { useEffect, useRef } from 'react'
import { useThemeMode } from '../context/ThemeModeContext'

interface VoiceSignalProps {
  speaking?: boolean
  listening?: boolean
  muted?: boolean
}

const WIDTH = 360
const HEIGHT = 140
const BAR_COUNT = 31
const BAR_WIDTH = 5
const SIDE_PADDING = 20
const GAP = (WIDTH - SIDE_PADDING * 2 - BAR_COUNT * BAR_WIDTH) / (BAR_COUNT - 1)

function roundedBar(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

/**
 * Enterprise voice waveform indicator: calm mirrored signal bars that breathe
 * with the session state (idle / listening / speaking / muted). Deliberately
 * static geometry — no rotating globe, particles or orbit rings — so it reads
 * like a product instrument rather than a sci-fi ornament.
 */
export function VoiceSignal({
  speaking = false,
  listening = false,
  muted = false,
}: VoiceSignalProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stateRef = useRef({ speaking, listening, muted })
  const { mode } = useThemeMode()

  useEffect(() => {
    stateRef.current = { speaking, listening, muted }
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const context = canvas.getContext('2d')
    if (!context) return

    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = WIDTH * dpr
    canvas.height = HEIGHT * dpr
    context.setTransform(dpr, 0, 0, dpr, 0, 0)

    const css = getComputedStyle(document.documentElement)
    const bright = css.getPropertyValue('--es-spruce-bright').trim() || '#3b82f6'
    const spruce = css.getPropertyValue('--es-spruce').trim() || '#1d4ed8'
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let frameId = 0

    const draw = (now: number) => {
      const t = now / 1000
      const { speaking: isSpeaking, listening: isListening, muted: isMuted } = stateRef.current
      const amplitude = isMuted ? 0 : isSpeaking ? 58 : isListening ? 42 : 18
      const phaseSpeed = isSpeaking ? 1.7 : isListening ? 1.1 : 0.55

      context.clearRect(0, 0, WIDTH, HEIGHT)

      const gradient = context.createLinearGradient(SIDE_PADDING, 0, WIDTH - SIDE_PADDING, 0)
      gradient.addColorStop(0, spruce)
      gradient.addColorStop(0.5, bright)
      gradient.addColorStop(1, spruce)

      // Quiet centre baseline so idle state still reads as an instrument.
      context.globalAlpha = 0.2
      context.fillStyle = gradient
      context.fillRect(SIDE_PADDING, HEIGHT / 2 - 0.5, WIDTH - SIDE_PADDING * 2, 1)
      context.globalAlpha = 1
      context.fillStyle = gradient

      for (let index = 0; index < BAR_COUNT; index++) {
        const norm = index / (BAR_COUNT - 1)
        const envelope = Math.pow(Math.sin(norm * Math.PI), 0.85)
        const wave = Math.abs(
          Math.sin(index * 0.53 + t * phaseSpeed) * Math.cos(index * 0.21 - t * 0.7),
        )
        const shimmer = 0.78 + 0.22 * Math.sin(t * 2.1 + index * 0.4)
        const reach = isMuted ? 0 : amplitude * envelope * (0.28 + 0.72 * wave) * shimmer
        const barHeight = isMuted ? 4 : Math.max(4, 4 + reach)
        const x = SIDE_PADDING + index * (BAR_WIDTH + GAP)
        const y = HEIGHT / 2 - barHeight / 2
        context.globalAlpha = 0.32 + 0.68 * envelope
        roundedBar(context, x, y, BAR_WIDTH, barHeight, BAR_WIDTH / 2)
        context.fill()
      }
      context.globalAlpha = 1

      if (!reducedMotion) frameId = requestAnimationFrame(draw)
    }

    frameId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frameId)
  }, [mode])

  const stateLabel = muted
    ? 'microphone muted'
    : speaking
      ? 'speaking'
      : listening
        ? 'listening'
        : 'ready'

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={'Voice signal indicator, ' + stateLabel}
      style={{ width: '100%', maxWidth: WIDTH, height: 'auto', display: 'block' }}
    />
  )
}
