import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach } from 'vitest'
import { cleanup } from '@testing-library/react'

// jsdom has no Web Locks. This deterministic double grants exclusive locks in
// request order and honours ifAvailable, so tests are the owning tab by default.
export function createLockManager() {
  const held = new Set<string>()
  const waiting = new Map<string, Array<() => void>>()
  const run = async (name: string, callback: (lock: unknown) => unknown) => {
    held.add(name)
    try {
      return await callback({ name, mode: 'exclusive' })
    } finally {
      // Real lock managers release asynchronously; model a few ticks of delay.
      for (let i = 0; i < 3; i++) await Promise.resolve()
      held.delete(name)
      waiting.get(name)?.shift()?.()
    }
  }
  return {
    request(
      name: string,
      options: { ifAvailable?: boolean },
      callback: (lock: unknown) => unknown,
    ) {
      return new Promise((resolve, reject) => {
        queueMicrotask(() => {
          if (!held.has(name)) {
            run(name, callback).then(resolve, reject)
          } else if (options.ifAvailable) {
            Promise.resolve(callback(null)).then(resolve, reject)
          } else {
            const queue = waiting.get(name) ?? []
            queue.push(() => run(name, callback).then(resolve, reject))
            waiting.set(name, queue)
          }
        })
      })
    },
  }
}

beforeEach(() => {
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: createLockManager(),
  })
})

afterEach(cleanup)
