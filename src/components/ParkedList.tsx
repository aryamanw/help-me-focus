import { useApp } from '../state/AppContext'

export default function ParkedList() {
  const { state, dispatch } = useApp()
  const open = state.data.parkedThoughts.filter((t) => !t.done)
  return (
    <details className="parked">
      <summary>Parked thoughts ({open.length})</summary>
      <ul>
        {open.map((t) => (
          <li key={t.id}>
            <label>
              <input
                type="checkbox"
                checked={t.done}
                onChange={() => dispatch({ type: 'TOGGLE_THOUGHT', id: t.id })}
              />{' '}
              {t.text}
            </label>
          </li>
        ))}
      </ul>
    </details>
  )
}
