import type { KeyboardEvent, RefObject } from 'react'

interface TaskLineProps {
  /** Idle: an editable input. Running: plain text, or nothing when empty. */
  idle: boolean
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  inputRef: RefObject<HTMLInputElement | null>
}

export default function TaskLine({ idle, value, onChange, onSubmit, inputRef }: TaskLineProps) {
  if (!idle) return <div className="focus__task">{value}</div>
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      onSubmit()
    }
  }
  return (
    <input
      ref={inputRef}
      className="focus__task focus__task--input"
      aria-label="Task"
      placeholder="what's this one for? (optional)"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
    />
  )
}
