import { motion } from 'framer-motion'
import type { CSSProperties, ReactNode } from 'react'

// Enterprise ("productive") motion tokens, after IBM Carbon: opacity-led,
// 120-180ms, ease-out, no travel/bounce/stagger. Motion here only signals
// that content has arrived or state has changed — it never decorates.
export const EASE_OUT: [number, number, number, number] = [0.2, 0, 0, 1]
export const MOTION_STANDARD_MS = 0.18
export const MOTION_FAST_MS = 0.12

interface RevealProps {
  children: ReactNode
  style?: CSSProperties
}

/**
 * One-shot opacity settle for dashboard panels as they enter the viewport.
 * Deliberately travel-free: opacity 0 -> 1 in 180ms, nothing moves.
 */
export function Reveal({ children, style }: RevealProps) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      whileInView={{ opacity: 1 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: MOTION_STANDARD_MS, ease: EASE_OUT }}
      style={style}
    >
      {children}
    </motion.div>
  )
}
