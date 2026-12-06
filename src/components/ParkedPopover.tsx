import type { RefObject } from 'react'
import { useApp } from '../state/AppContext'
import Popover from './Popover'

interface ParkedPopoverProps {
  open: boolean
  onClose: () => void
  triggerRef?: RefObject<HTMLElement | null>
}

export default function ParkedPopover({ open, onClose, triggerRef }: ParkedPopoverProps) {
  const { state, dispatch } = useApp()
  const undone = state.data.parkedThoughts.filter((t) => !t.done)

  return (
    <Popover open={open} onClose={onClose} anchor="top-left" triggerRef={triggerRef} label="Parked thoughts">
      {undone.length === 0 ? (
        <p className="popover__empty">Nothing parked.</p>
      ) : (
        <ul className="popover__list">
          {undone.map((t) => (
            <li key={t.id}>
              <label className="popover__thought">
                <input
                  type="checkbox"
                  checked={t.done}
                  onChange={() => dispatch({ type: 'TOGGLE_THOUGHT', id: t.id })}
                />
                {t.text}
              </label>
            </li>
          ))}
        </ul>
      )}
    </Popover>
  )
}
