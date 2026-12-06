import { useLayoutEffect, useRef } from 'react'
import { gsap } from '../lib/gsap'
import './RollingClock.css'

interface RollingClockProps {
  /** The time text, e.g. "24:59". */
  text: string
  /**
   * Changes when a session starts or the screen returns to idle. The next digit change after it
   * (or one in the same render) rolls; every other tick updates in place, so the clock stays still
   * while you work.
   */
  rollKey: string
  className?: string
}

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Lands with the needle when a session starts music (stylus touches down at ~0.6 s). */
const ROLL_DELAY = 0.45

export default function RollingClock({ text, rollKey, className }: RollingClockProps) {
  const root = useRef<HTMLDivElement>(null)
  const prevText = useRef(text)
  const prevKey = useRef(rollKey)
  const tweens = useRef<gsap.core.Tween[]>([])

  const finish = () => {
    tweens.current.forEach((t) => t.progress(1).kill())
    tweens.current = []
  }

  // Finish any roll in flight on unmount.
  useLayoutEffect(() => finish, [])

  useLayoutEffect(() => {
    const before = prevText.current
    prevText.current = text
    if (rollKey === prevKey.current) return // ordinary tick: update in place
    prevKey.current = rollKey
    finish()
    if (reducedMotion() || !root.current) return

    // A new session (or the return to idle) rolls the whole readout into place, digits that
    // stayed the same included. Ticks that land mid-roll just update the incoming digit.
    const cells = root.current.querySelectorAll<HTMLElement>('[data-cell]')
    cells.forEach((cell, i) => {
      if (text[i] === ':') return
      const was = before[before.length - text.length + i] ?? text[i]
      const incoming = cell.querySelector<HTMLElement>('[data-now]')
      const outgoing = cell.querySelector<HTMLElement>('[data-was]')
      if (!incoming || !outgoing) return
      outgoing.textContent = was
      const delay = ROLL_DELAY + (cells.length - 1 - i) * 0.04 // the seconds lead, minutes follow
      tweens.current.push(
        gsap.fromTo(
          outgoing,
          { yPercent: 0, opacity: 1, filter: 'blur(0px)' },
          {
            yPercent: -55,
            opacity: 0,
            filter: 'blur(4px)',
            duration: 0.36,
            delay,
            ease: 'power2.in',
            onComplete: () => {
              outgoing.textContent = ''
            },
          },
        ),
        gsap.fromTo(
          incoming,
          { yPercent: 55, opacity: 0, filter: 'blur(4px)' },
          {
            yPercent: 0,
            opacity: 1,
            filter: 'blur(0px)',
            duration: 0.56,
            delay: delay + 0.1,
            ease: 'expo.out',
            immediateRender: true,
          },
        ),
      )
    })
  }, [text, rollKey])

  return (
    <div ref={root} className={`rclock ${className ?? ''}`} role="timer">
      <span className="rclock__sr">{text}</span>
      {[...text].map((ch, i) => (
        <span key={i} data-cell className={`rclock__cell${ch === ':' ? ' rclock__cell--sep' : ''}`} aria-hidden>
          <span data-now className="rclock__now">
            {ch}
          </span>
          <span data-was className="rclock__was" />
        </span>
      ))}
    </div>
  )
}
