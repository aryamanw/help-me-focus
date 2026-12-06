import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { gsap, useGSAP } from '../lib/gsap'
import './Turntable.css'

interface TurntableProps {
  spinning: boolean
  coverUrl: string | null
  label: string
  /** Record diameter in px. Everything else scales with it. */
  size?: number
}

/** Degrees per second at full speed (one turn every 1.8 s). */
const RPS_DEG = 360 / 1.8
const ARM_DOWN = 28
const ARM_UP = 0

const reducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export default function Turntable({ spinning, coverUrl, label, size = 220 }: TurntableProps) {
  const root = useRef<HTMLDivElement>(null)
  const record = useRef<HTMLDivElement>(null)
  const arm = useRef<HTMLDivElement>(null)
  // Spin state lives outside React: angle accumulates, speed (0..1) is what gets tweened.
  const motion = useRef({ angle: 0, speed: 0, lift: 0, mounted: false })
  const tl = useRef<gsap.core.Timeline | null>(null)
  const spinningRef = useRef(spinning)
  useEffect(() => {
    spinningRef.current = spinning
  }, [spinning])

  // Drive the record's rotation from `speed`, so it spins up and coasts to a stop in place.
  useGSAP(
    () => {
      const m = motion.current
      const tick = (_t: number, deltaMs: number) => {
        if (m.speed <= 0) return
        m.angle = (m.angle + m.speed * RPS_DEG * (deltaMs / 1000)) % 360
        gsap.set(record.current, { rotation: m.angle })
      }
      gsap.ticker.add(tick)
      return () => gsap.ticker.remove(tick)
    },
    { scope: root },
  )

  // If reduced motion is switched on mid-session, stop everything where it is.
  useGSAP(
    () => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
      const onChange = () => {
        if (!mq.matches) return
        const m = motion.current
        tl.current?.kill()
        m.speed = 0
        m.lift = 0
        arm.current?.style.setProperty('--lift', '0')
        gsap.set(arm.current, { rotation: spinningRef.current ? ARM_DOWN : ARM_UP })
      }
      mq.addEventListener?.('change', onChange)
      return () => mq.removeEventListener?.('change', onChange)
    },
    { scope: root },
  )

  // Needle drop / lift. Interruptible: each change tweens from wherever things are now.
  useGSAP(
    () => {
      const m = motion.current
      const armEl = arm.current
      const setLift = () => armEl?.style.setProperty('--lift', String(m.lift))
      tl.current?.kill()

      // First render and reduced motion: snap to the state, no choreography, no spin.
      if (!m.mounted || reducedMotion()) {
        m.mounted = true
        const reduced = reducedMotion()
        m.speed = spinning && !reduced ? 1 : 0
        m.lift = 0
        setLift()
        gsap.set(armEl, { rotation: spinning ? ARM_DOWN : ARM_UP })
        return
      }

      const t = gsap.timeline({ onUpdate: setLift })
      if (spinning) {
        // Lift, swing in, drop onto the groove with a small settle, then the platter spins up.
        // The swing starts once the arm is mostly up; the record answers the moment the stylus lands.
        t.to(m, { lift: 1, duration: 0.16, ease: 'power2.out' })
          .to(armEl, { rotation: ARM_DOWN + 1.8, duration: 0.5, ease: 'power2.inOut' }, '<0.11')
          .to(m, { lift: 0, duration: 0.14, ease: 'power3.in' })
          .to(armEl, { rotation: ARM_DOWN, duration: 0.35, ease: 'expo.out' }, '<')
          .to(m, { speed: 1, duration: 0.9, ease: 'power2.out' }, '<-0.05')
      } else {
        // Platter coasts down while the arm lifts and swings home.
        t.to(m, { speed: 0, duration: 1.4, ease: 'power2.out' }, 0)
          .to(m, { lift: 1, duration: 0.14, ease: 'power2.out' }, 0)
          .to(armEl, { rotation: ARM_UP, duration: 0.55, ease: 'power2.inOut' }, 0.1)
          // Set down as the arm reaches its rest (home at ~0.65 s), not when the record stops.
          .to(m, { lift: 0, duration: 0.2, ease: 'power2.in' }, 0.5)
      }
      tl.current = t
    },
    { dependencies: [spinning], scope: root },
  )

  return (
    <div
      ref={root}
      className="turntable"
      role="img"
      aria-label={`Turntable, ${spinning ? 'playing' : 'stopped'}`}
      style={{ '--tt-size': `${size}px` } as CSSProperties}
    >
      <div className="platter">
        <div ref={record} className={`record${spinning ? ' record--spinning' : ''}`}>
          <div className="record__label">
            {coverUrl ? (
              <img className="record__cover" src={coverUrl} alt="" />
            ) : (
              <span className="record__text">{label}</span>
            )}
            <span className="record__spindle" />
          </div>
        </div>
      </div>
      <div ref={arm} className={`tonearm${spinning ? ' tonearm--down' : ''}`}>
        <div className="tonearm__pivot" />
        <div className="tonearm__arm" />
        <div className="tonearm__head" />
      </div>
    </div>
  )
}
