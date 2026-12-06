import { useApp } from '../state/AppContext'

// Minimal stand-ins; Tasks 11-13 replace these.
function Placeholder({ title }: { title: string }) {
  const { dispatch } = useApp()
  return (
    <main className="placeholder">
      <h1>{title}</h1>
      <button type="button" onClick={() => dispatch({ type: 'NAVIGATE', view: 'start' })}>
        Back
      </button>
    </main>
  )
}

export const ReflectionPlaceholder = () => <Placeholder title="How did that go?" />
export const BreakPlaceholder = () => <Placeholder title="Break" />
export const HistoryPlaceholder = () => <Placeholder title="History" />
export const SettingsPlaceholder = () => <Placeholder title="Settings" />
