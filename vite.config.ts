/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import type { Plugin } from 'vite'

// Chrome origin-trial token for WebMCP (https://developer.chrome.com/origintrials).
// Tokens are public and origin-bound; the tag is only emitted when one is set.
function originTrial(token: string | undefined): Plugin {
  return {
    name: 'origin-trial',
    transformIndexHtml() {
      const t = token?.trim()
      return t
        ? [{ tag: 'meta', attrs: { 'http-equiv': 'origin-trial', content: t }, injectTo: 'head-prepend' }]
        : []
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  base: '/help-me-focus/',
  plugins: [react(), originTrial(loadEnv(mode, process.cwd(), '').WEBMCP_ORIGIN_TRIAL_TOKEN)],
  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
  },
}))
