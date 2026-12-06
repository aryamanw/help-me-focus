import type { CSSProperties } from 'react'
import './Turntable.css'

interface TurntableProps {
  spinning: boolean
  coverUrl: string | null
  label: string
  /** Record diameter in px. Everything else scales with it. */
  size?: number
}

export default function Turntable({ spinning, coverUrl, label, size = 220 }: TurntableProps) {
  return (
    <div
      className="turntable"
      role="img"
      aria-label={`Turntable, ${spinning ? 'playing' : 'stopped'}`}
      style={{ '--tt-size': `${size}px` } as CSSProperties}
    >
      <div className="platter">
        <div className={`record${spinning ? ' record--spinning' : ''}`}>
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
      <div className={`tonearm${spinning ? ' tonearm--down' : ''}`}>
        <div className="tonearm__pivot" />
        <div className="tonearm__arm" />
        <div className="tonearm__head" />
      </div>
    </div>
  )
}
