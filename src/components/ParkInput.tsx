import { useState } from 'react'
import type { KeyboardEvent } from 'react'

interface ParkInputProps {
  onSave: (text: string) => void
  onClose: () => void
}

/** One-line overlay for parking a thought. Fixed-position so it never moves the layout. */
export default function ParkInput({ onSave, onClose }: ParkInputProps) {
  const [text, setText] = useState('')

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      if (text.trim()) onSave(text)
      onClose()
    } else if (e.key === 'Escape') {
      onClose()
    }
  }

  return (
    <div className="park-input">
      <input
        autoFocus
        aria-label="Park a thought"
        placeholder="Park a thought, Enter to save"
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
      />
    </div>
  )
}
