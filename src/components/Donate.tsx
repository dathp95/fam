import { useState } from 'react'
import { useLang } from '../hooks/useLang.ts'
import { assetUrl } from '../lib/catalog.ts'
import { copyText } from '../lib/clipboard.ts'
import { ACCOUNT_NUMBER, BANK_NAME, CONTACT_EMAIL, mailto, OWNER_NAME, QR_IMAGE, TRANSFER_NOTE } from '../lib/siteInfo.ts'

export function Donate({ onBack }: { onBack: () => void }) {
  const { m } = useLang()
  const d = m.donate
  const [qrFailed, setQrFailed] = useState(false)
  const [copied, setCopied] = useState(false)

  async function copyNote() {
    if (await copyText(TRANSFER_NOTE)) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <div className="stack">
      <button className="btn link" onClick={onBack}>
        {d.back}
      </button>
      <h2>{d.title}</h2>
      <p>{d.text}</p>
      {qrFailed ? (
        <p className="muted donate-center">
          {d.qrMissing}
        </p>
      ) : (
        <img className="donate-qr" src={assetUrl(QR_IMAGE)} alt={d.qrAlt} onError={() => setQrFailed(true)} />
      )}
      <div className="stack donate-center">
        <DetailLines lines={d.details(OWNER_NAME, BANK_NAME, ACCOUNT_NUMBER, TRANSFER_NOTE)} />
        <div className="row donate-center">
          <button className="btn" onClick={() => void copyNote()}>
            {d.copy}
          </button>
          {copied && (
            <span className="status" role="status">
              {d.copied}
            </span>
          )}
        </div>
      </div>
      <p>
        {d.contact} <a href={mailto()}>{CONTACT_EMAIL}</a>
      </p>
    </div>
  )
}

/** Each line on its own row. */
function DetailLines({ lines, lang, muted }: { lines: readonly string[]; lang?: string; muted?: boolean }) {
  return (
    <p lang={lang} className={muted ? 'muted' : undefined}>
      {lines.map((line, i) => (
        <span key={i} style={{ display: 'block' }}>
          {line}
        </span>
      ))}
    </p>
  )
}
