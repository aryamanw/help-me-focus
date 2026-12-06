import { useRef, useState } from 'react'
import { useApp } from '../state/AppContext'
import ParkedPopover from './ParkedPopover'

/** Bottom-left "● n parked" chip; hidden when nothing is parked. */
export default function ParkedChip() {
  const { state } = useApp()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLButtonElement>(null)
  const n = state.data.parkedThoughts.filter((t) => !t.done).length
  if (n === 0) return null
  return (
    <div className="focus__parked">
      <button ref={ref} type="button" className="focus__chip" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">●</span> {n} parked
      </button>
      <ParkedPopover open={open} onClose={() => setOpen(false)} triggerRef={ref} />
    </div>
  )
}
