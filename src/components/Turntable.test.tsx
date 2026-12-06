import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import Turntable from './Turntable'
import { gsap } from '../lib/gsap'

describe('Turntable', () => {
  it('adds spinning classes when spinning', () => {
    const { container } = render(<Turntable spinning coverUrl={null} label="LOFI" />)
    expect(container.querySelector('.record')).toHaveClass('record--spinning')
    expect(container.querySelector('.tonearm')).toHaveClass('tonearm--down')
    expect(screen.getByRole('img', { name: 'Turntable, playing' })).toBeInTheDocument()
  })

  it('is stopped with the arm up when not spinning', () => {
    const { container } = render(<Turntable spinning={false} coverUrl={null} label="LOFI" />)
    expect(container.querySelector('.record')).not.toHaveClass('record--spinning')
    expect(container.querySelector('.tonearm')).not.toHaveClass('tonearm--down')
    expect(screen.getByRole('img', { name: 'Turntable, stopped' })).toBeInTheDocument()
  })

  it('shows label text when no cover', () => {
    const { container } = render(<Turntable spinning={false} coverUrl={null} label="LOFI" />)
    expect(screen.getByText('LOFI')).toBeInTheDocument()
    expect(container.querySelector('.record__cover')).toBeNull()
  })

  it('renders cover image when coverUrl given', () => {
    const { container } = render(
      <Turntable spinning={false} coverUrl="https://example.com/c.jpg" label="LOFI" />,
    )
    expect(container.querySelector('img.record__cover')).toHaveAttribute('src', 'https://example.com/c.jpg')
    expect(screen.queryByText('LOFI')).toBeNull()
  })

  describe('motion', () => {
    const armRotation = (c: HTMLElement) => Number(gsap.getProperty(c.querySelector('.tonearm'), 'rotation'))

    afterEach(() => vi.unstubAllGlobals())

    it('mounts with the arm already in the groove when playing (no needle drop on load)', () => {
      const { container } = render(<Turntable spinning coverUrl={null} label="LOFI" />)
      expect(armRotation(container)).toBe(28)
    })

    it('under reduced motion, snaps the arm to the new state instead of choreographing it', () => {
      vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), media: q, addEventListener() {}, removeEventListener() {} }))
      const { container, rerender } = render(<Turntable spinning={false} coverUrl={null} label="LOFI" />)
      expect(armRotation(container)).toBe(0)
      rerender(<Turntable spinning coverUrl={null} label="LOFI" />)
      expect(armRotation(container)).toBe(28)
    })
  })
})
