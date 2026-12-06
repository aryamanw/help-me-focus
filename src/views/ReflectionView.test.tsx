import { useEffect } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { AppProvider, useApp } from '../state/AppContext'
import ReflectionView from './ReflectionView'
import { renderOwned } from '../test/render'

const chime = vi.hoisted(() => vi.fn())
vi.mock('../lib/chime', () => ({ playChime: chime }))

let natural = false

function Harness() {
  const { state, dispatch } = useApp()
  useEffect(() => {
    const t = Date.now()
    const started = t - (natural ? 26 : 10) * 60_000
    dispatch({ type: 'START_SESSION', task: 'Write intro', playlistId: null, now: started })
    if (natural) dispatch({ type: 'TICK', now: t })
    else dispatch({ type: 'CONFIRM_END', now: t })
  }, [dispatch])
  if (state.view === 'reflection') return <ReflectionView />
  return <p>view: {state.view}</p>
}

async function setup() {
  await renderOwned(
    <AppProvider>
      <Harness />
    </AppProvider>,
  )
}

describe('ReflectionView', () => {
  beforeEach(() => {
    localStorage.clear()
    chime.mockClear()
    natural = false
  })

  it('chimes once on natural completion', async () => {
    natural = true
    await setup()
    expect(screen.getByText('How did that go?')).toBeInTheDocument()
    expect(chime).toHaveBeenCalledTimes(1)
  })

  it('does not chime after an early end', async () => {
    await setup()
    expect(chime).not.toHaveBeenCalled()
  })

  it('a rating button records the reflection and starts the break', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'Drifted a bit' }))
    expect(screen.getByText('view: break')).toBeInTheDocument()
    expect(JSON.stringify(Object.values(localStorage))).toContain('drifted-bit')
  })

  it('skip records no reflection', async () => {
    const user = userEvent.setup()
    await setup()
    await user.click(screen.getByRole('button', { name: 'skip' }))
    expect(screen.getByText('view: break')).toBeInTheDocument()
    expect(JSON.stringify(Object.values(localStorage))).toContain('\\"reflection\\":null')
  })
})
