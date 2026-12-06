import { useState } from 'react'
import { useApp } from '../state/AppContext'
import { useShortcuts } from '../hooks/useShortcuts'
import { exportData, importData } from '../lib/storage'
import type { Settings } from '../lib/types'
import './views.css'

type NumberKey = 'workMin' | 'shortBreakMin' | 'longBreakMin' | 'longBreakEvery'

const NUMBER_FIELDS: { key: NumberKey; label: string; min: number; max: number }[] = [
  { key: 'workMin', label: 'Work (min)', min: 1, max: 120 },
  { key: 'shortBreakMin', label: 'Short break (min)', min: 1, max: 120 },
  { key: 'longBreakMin', label: 'Long break (min)', min: 1, max: 120 },
  { key: 'longBreakEvery', label: 'Long break every (sessions)', min: 2, max: 8 },
]

function localDate(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export default function SettingsView() {
  const { state, dispatch } = useApp()
  useShortcuts({ Escape: () => dispatch({ type: 'NAVIGATE', view: 'start' }) }, true)
  const { settings, playlists } = state.data
  const [drafts, setDrafts] = useState<Partial<Record<NumberKey, string>>>({})
  const [importError, setImportError] = useState<string | null>(null)

  const update = (patch: Partial<Settings>) => dispatch({ type: 'UPDATE_SETTINGS', patch })

  const commitNumber = (f: (typeof NUMBER_FIELDS)[number]) => {
    const text = drafts[f.key]
    if (text === undefined) return
    const n = Number(text)
    if (text.trim() !== '' && Number.isInteger(n) && n >= f.min && n <= f.max) {
      update({ [f.key]: n })
    }
    setDrafts((d) => {
      const { [f.key]: _drop, ...rest } = d
      return rest
    })
  }

  const onExport = () => {
    const blob = new Blob([exportData(state.data)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `help-me-focus-${localDate(new Date())}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }

  const onImport = async (file: File | undefined) => {
    if (!file) return
    setImportError(null)
    const result = importData(await file.text())
    if (!result.ok) {
      setImportError(result.error)
      return
    }
    if (window.confirm('Replace all current data?')) {
      dispatch({ type: 'IMPORT', data: result.data })
    }
  }

  return (
    <main className="settings">
      <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', view: 'start' })}>
        ← Back
      </button>
      <h1>Settings</h1>

      <section className="settings__section">
        {NUMBER_FIELDS.map((f) => (
          <label className="settings__row" key={f.key}>
            <span>{f.label}</span>
            <input
              type="number"
              min={f.min}
              max={f.max}
              value={drafts[f.key] ?? String(settings[f.key])}
              onChange={(e) => setDrafts((d) => ({ ...d, [f.key]: e.target.value }))}
              onBlur={() => commitNumber(f)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
            />
          </label>
        ))}
        <label className="settings__row">
          <span>Halfway check-in</span>
          <input
            type="checkbox"
            checked={settings.checkInEnabled}
            onChange={(e) => update({ checkInEnabled: e.target.checked })}
          />
        </label>
        <label className="settings__row">
          <span>Notice when I leave the tab</span>
          <input
            type="checkbox"
            checked={settings.awayTrackingEnabled}
            onChange={(e) => update({ awayTrackingEnabled: e.target.checked })}
          />
        </label>
      </section>

      <section className="settings__section">
        <h2>Saved playlists</h2>
        {playlists.length === 0 ? (
          <p className="settings__empty">No saved playlists.</p>
        ) : (
          <ul className="settings__list">
            {playlists.map((p) => (
              <li key={p.id}>
                <span>{p.title}</span>
                <button type="button" onClick={() => dispatch({ type: 'REMOVE_PLAYLIST', id: p.id })}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="settings__section">
        <h2>Your data</h2>
        <div className="settings__actions">
          <button type="button" onClick={onExport}>
            Export data
          </button>
          <input
            id="import-file"
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              void onImport(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <label htmlFor="import-file" className="settings__import-btn">
            Import data
          </label>
        </div>
        {importError && (
          <p role="alert" className="settings__error">
            {importError}
          </p>
        )}
      </section>
    </main>
  )
}
