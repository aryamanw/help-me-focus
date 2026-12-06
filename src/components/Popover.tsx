import { useEffect, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import './popovers.css'

interface PopoverProps {
  open: boolean
  onClose: () => void
  anchor: 'right' | 'left' | 'top-left'
  triggerRef?: RefObject<HTMLElement | null>
  label: string
  children: ReactNode
}

export default function Popover({ open, onClose, anchor, label, triggerRef, children }: PopoverProps) {
  const ref = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  useEffect(() => {
    onCloseRef.current = onClose
  })

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    ref.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        e.preventDefault()
        onCloseRef.current()
        return
      }
      // Shortcut keys typed while the panel itself is focused must not reach the window handler.
      if (e.target === ref.current && (e.key === ' ' || e.key === 'n' || e.key === 't')) {
        e.stopPropagation()
        e.preventDefault()
      }
    }
    const onPointer = (e: PointerEvent) => {
      const t = e.target as Node
      if (ref.current?.contains(t) || triggerRef?.current?.contains(t)) return
      onCloseRef.current()
    }
    // Document (not window) so stopPropagation keeps Escape from the window shortcut handler.
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
      if (previous?.isConnected) previous.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
