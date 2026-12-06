import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import './popovers.css'

interface PopoverProps {
  open: boolean
  onClose: () => void
  anchor: 'right' | 'top-left'
  label: string
  children: ReactNode
}

export default function Popover({ open, onClose, anchor, label, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      e.preventDefault()
      onCloseRef.current()
    }
    const onPointer = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onCloseRef.current()
    }
    // Document (not window) so stopPropagation keeps Escape from the window shortcut handler.
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [open])

  if (!open) return null
  return (
    <div
      ref={ref}
      className={`popover popover--${anchor}`}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
    >
      {children}
    </div>
  )
}
