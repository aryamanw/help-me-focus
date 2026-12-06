import { act, render } from '@testing-library/react'

// The storage gate acquires its lock asynchronously; settle it before asserting.
export async function renderOwned(ui: Parameters<typeof render>[0]) {
  const result = render(ui)
  await act(async () => {})
  return result
}
