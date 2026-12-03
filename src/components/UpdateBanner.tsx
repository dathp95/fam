import { useEffect, useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { applyUpdate, hasWaitingUpdate, onUpdateAvailable } from '../lib/pwa.ts'

/** Small non-blocking notice when a new version is ready. Reloads only after the learner taps "Tải lại". */
export function UpdateBanner() {
  const { m } = useLang()
  const [available, setAvailable] = useState(hasWaitingUpdate)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => onUpdateAvailable(() => setAvailable(true)), [])

  if (!available || dismissed) return null
  return (
    <div className="update-banner" role="status">
      <span>{m.update.newVersion}</span>
      <button className="btn primary" onClick={applyUpdate}>
        {m.update.reload}
      </button>
      <button className="btn link" onClick={() => setDismissed(true)} aria-label={m.update.later}>
        ✕
      </button>
    </div>
  )
}
