import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import Turntable from './Turntable'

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
})
