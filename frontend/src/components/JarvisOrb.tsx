import { useEffect, useRef } from 'react'
import { useThemeMode } from '../context/ThemeModeContext'

// Fibonacci-sphere particle field, precomputed once for the orb's lifetime.
const POINT_COUNT = 520
const POINTS: { x: number; y: number; z: number; phase: number }[] = []
for (let i = 0; i < POINT_COUNT; i++) {
  const y = 1 - (i / (POINT_COUNT - 1)) * 2
  const radius = Math.sqrt(Math.max(0, 1 - y * y))
  const theta = i * 2.399963 // golden angle
  POINTS.push({
    x: Math.cos(theta) * radius,
    y,
    z: Math.sin(theta) * radius,
    phase: theta,
  })
}

interface JarvisOrbProps {
  size?: number
  speaking?: boolean
  listening?: boolean
  muted?: boolean
}

/**
 * Canvas particle orb in the Jarvis idiom: a rotating sphere of dots with
 * orbit rings and a reactive pulse. Amplitude/speed follow the conversation
 * state; colours come from the active theme's CSS variables so the orb
 * matches light and dark modes without a second implementation.
 */
export function JarvisOrb({
  size = 320,
  speaking = false,
  listening = false,
  muted = false,
}: JarvisOrbProps) {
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
    canvas.width = size * dpr
    canvas.height = size * dpr
    context.scale(dpr, dpr)

    const css = getComputedStyle(document.documentElement)
    const bright = css.getPropertyValue('--es-spruce-bright').trim() || '#7c5cff'
    const spruce = css.getPropertyValue('--es-spruce').trim() || '#5b3df5'
    const brand = css.getPropertyValue('--es-brand').trim() || '#ff5a1f'

    const center = size / 2
    const radius = size * 0.3
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let rotationY = 0
    let frameId = 0

    const draw = (now: number) => {
      const t = now / 1000
      const { speaking: isSpeaking, listening: isListening, muted: isMuted } = stateRef.current
      const speed = isSpeaking ? 1.7 : isListening ? 1.25 : 1
      rotationY += 0.0035 * speed
      const rotationX = 0.38 + Math.sin(t * 0.35) * 0.14
      const baseAmp = isMuted ? 0.012 : isSpeaking ? 0.11 : isListening ? 0.07 : 0.03
      const amp = baseAmp * (1 + 0.25 * Math.sin(t * 4.1))

      context.clearRect(0, 0, size, size)

      // Outer glow
      const glow = context.createRadialGradient(center, center, 0, center, center, radius * 1.9)
      glow.addColorStop(0, bright + (isSpeaking || isListening ? '3d' : '26'))
      glow.addColorStop(1, bright + '00')
      context.fillStyle = glow
      context.fillRect(0, 0, size, size)

      // Orbit rings
      context.save()
      context.translate(center, center)
      context.strokeStyle = spruce
      context.globalAlpha = isSpeaking ? 0.75 : 0.5
      context.lineWidth = 1.2
      context.beginPath()
      context.ellipse(0, 0, radius * 1.22, radius * 0.44, rotationY * 0.6, 0, Math.PI * 2)
      context.stroke()
      context.globalAlpha = 0.32
      context.beginPath()
      context.ellipse(0, 0, radius * 1.38, radius * 0.52, -rotationY * 0.45 + 0.7, 0, Math.PI * 2)
      context.stroke()
      context.restore()
      context.globalAlpha = 1

      // Core
      const core = context.createRadialGradient(center, center, 0, center, center, radius * 0.55)
      core.addColorStop(0, bright + (isSpeaking ? '59' : '30'))
      core.addColorStop(1, bright + '00')
      context.fillStyle = core
      context.beginPath()
      context.arc(center, center, radius * 0.55, 0, Math.PI * 2)
      context.fill()

      // Sphere particles
      const cosY = Math.cos(rotationY)
      const sinY = Math.sin(rotationY)
      const cosX = Math.cos(rotationX)
      const sinX = Math.sin(rotationX)
      for (let i = 0; i < POINTS.length; i++) {
        const point = POINTS[i]
        const pulse = 1 + amp * Math.sin(t * 2.8 + point.phase * 3 + point.y * 5)
        const x1 = point.x * pulse
        const z1 = point.z * pulse
        const y1 = point.y * pulse
        // Rotate around Y, then tilt around X.
        const rx = x1 * cosY + z1 * sinY
        const rz = -x1 * sinY + z1 * cosY
        const ry = y1 * cosX - rz * sinX
        const depth = (rz * sinX + y1 * cosX + 1) / 2 // 0 back .. 1 front
        const screenX = center + rx * radius
        const screenY = center + ry * radius
        context.globalAlpha = 0.18 + depth * 0.72
        context.fillStyle = i % 47 === 0 ? brand : bright
        context.beginPath()
        context.arc(
          screenX,
          screenY,
          (isSpeaking ? 1.9 : 1.5) * (0.65 + depth * 0.6),
          0,
          Math.PI * 2,
        )
        context.fill()
      }
      context.globalAlpha = 1

      if (!reducedMotion) frameId = requestAnimationFrame(draw)
    }

    frameId = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frameId)
  }, [mode, size])

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={
        muted
          ? 'Jarvis voice orb, microphone muted'
          : speaking
            ? 'Jarvis voice orb, speaking'
            : listening
              ? 'Jarvis voice orb, listening'
              : 'Jarvis voice orb, ready'
      }
      style={{ width: '100%', maxWidth: size, height: 'auto', display: 'block' }}
    />
  )
}
