import { useRef, useState } from 'react'
import { applyExtras, exportProgressFile, readBackupFile } from '../lib/backupFile.ts'
import { useLang } from '../hooks/useLang.ts'
import type { Progress } from '../lib/progress.ts'
import { ABOUT, CONTACT_EMAIL, mailto } from '../lib/siteInfo.ts'
import { loadOfflineFavorites, saveOfflineFavorites } from '../lib/favoriteOffline.ts'

interface Props {
  onBack: () => void
  onDonate: () => void
  progress: Progress
  /** Replace the current progress with the imported one (already validated). */
  onImportProgress: (p: Progress) => void
}

const external = { target: '_blank', rel: 'noreferrer noopener' } as const

export function About({ onBack, onDonate, progress, onImportProgress }: Props) {
  const { m } = useLang()
  const b = m.backup
  const fileInput = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [offlineFavorites, setOfflineFavorites] = useState(loadOfflineFavorites)

  async function exportFile() {
    try {
      const outcome = await exportProgressFile(progress)
      if (outcome === 'downloaded') setMessage({ ok: true, text: b.exported })
      else if (outcome === 'shared') setMessage({ ok: true, text: b.shared })
    } catch {
      setMessage({ ok: false, text: m.about.exportFailed })
    }
  }

  async function importFile(file: File | undefined) {
    if (fileInput.current) fileInput.current.value = '' // allow choosing the same file again
    if (!file) return
    const result = await readBackupFile(file)
    if (!result.ok) return setMessage({ ok: false, text: result.code === 'readFailed' ? m.about.readFailed : b[result.code] })
    if (!window.confirm(b.confirmImport)) return
    onImportProgress(result.progress)
    if (result.extras) {
      // Stars, opened folders, listening options and theme are read when the page starts: reload to show them.
      applyExtras(result.extras)
      setMessage({ ok: true, text: b.importedReload })
      window.setTimeout(() => window.location.reload(), 900)
      return
    }
    setMessage({ ok: true, text: b.imported })
  }

  return (
    <div className="stack">
      <button className="btn link" onClick={onBack}>
        {m.about.back}
      </button>
      <h2>{m.about.title}</h2>
      <section className="card stack">
        <p>{m.about.intro}</p>
        <p>{m.about.nonProfit}</p>
      </section>
      <section className="card stack" aria-labelledby="sources-heading">
        <h3 id="sources-heading">{m.about.sourcesTitle}</h3>
        <p>
          {m.about.lessonSource}{' '}
          <a href={ABOUT.lessonSource.url} {...external}>
            {ABOUT.lessonSource.linkLabel}
          </a>
        </p>
        <p>
          {m.about.referencesText}{' '}
          {ABOUT.references.links.map((l, i) => (
            <span key={l.url}>
              {i > 0 && ', '}
              <a href={l.url} {...external}>
                {l.label}
              </a>
            </span>
          ))}{' '}
          {m.about.referencesMore}
        </p>
      </section>
      <section className="card stack" aria-labelledby="offline-heading">
        <h3 id="offline-heading">{m.about.offlineTitle}</h3>
        <label className="row switch-row">
          <input
            type="checkbox"
            checked={offlineFavorites}
            onChange={(e) => {
              setOfflineFavorites(e.target.checked)
              saveOfflineFavorites(e.target.checked)
            }}
          />
          <span>{m.about.offlineSwitch}</span>
        </label>
        <p className="muted">{m.about.offlineNote}</p>
      </section>
      <section className="card stack" aria-labelledby="backup-heading">
        <h3 id="backup-heading">{b.title}</h3>
        <div className="backup-actions">
          <button className="btn" onClick={() => void exportFile()}>
            {b.exportButton}
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()}>
            {b.importButton}
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void importFile(e.target.files?.[0])}
          />
        </div>
        {message && (
          <p className={message.ok ? 'status' : 'err'} role="status">
            {message.text}
          </p>
        )}
        <p className="muted">
          {b.note}
        </p>
        <p className="muted">
          {b.android}
          <br />
          {b.iphone}
        </p>
      </section>
      <p>
        {m.about.contact} <a href={mailto()}>{CONTACT_EMAIL}</a>
      </p>
      <div className="row">
        <button className="btn primary" onClick={onDonate}>
          {m.about.donate}
        </button>
      </div>
    </div>
  )
}
