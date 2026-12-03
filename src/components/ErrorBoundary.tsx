import { Component, type ErrorInfo, type ReactNode } from 'react'
import { loadUiLang } from '../lib/i18n.ts'
import { MESSAGES } from '../lib/messages.ts'

interface Props {
  children: ReactNode
}

interface State {
  error: Error | null
}

/** Shows a message instead of a blank screen when rendering fails. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Render error:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    // Outside the language provider: read the saved language directly.
    const m = MESSAGES[loadUiLang()].error
    return (
      <div className="wrap stack" role="alert">
        <h2>{m.title}</h2>
        <p className="muted">{m.body}</p>
        <pre className="muted" style={{ whiteSpace: 'pre-wrap' }}>
          {error.message}
        </pre>
        <button className="btn primary" onClick={() => window.location.reload()}>
          {m.reload}
        </button>
      </div>
    )
  }
}
