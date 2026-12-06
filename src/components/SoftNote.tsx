import { useEffect, useState } from 'react'
import './SoftNote.css'

interface SoftNoteProps {
  text: string
  durationMs?: number
}

/** A quiet, button-free note that fades in and hides itself. Out of flow, so it never shifts layout. */
export default function SoftNote({ text, durationMs = 4000 }: SoftNoteProps) {
  const [visible, setVisible] = useState(true)

  useEffect(() => {
    const id = window.setTimeout(() => setVisible(false), durationMs)
    return () => window.clearTimeout(id)
  }, [durationMs])

  if (!visible) return null
  return (
    <div className="soft-note" role="status">
      {text}
    </div>
  )
}
