import { useLang } from '../hooks/useLang.ts'

interface Props {
  onGuide: () => void
  onAbout: () => void
  onDonate: () => void
}

/** "Hướng dẫn", "Giới thiệu và nguồn" and "Ủng hộ", at the bottom of every page (pushed down on short pages). */
export function SiteFooter({ onGuide, onAbout, onDonate }: Props) {
  const { m } = useLang()
  return (
    <nav className="site-footer" aria-label={m.footer.nav}>
      <button className="btn link" onClick={onGuide}>
        {m.footer.guide}
      </button>
      <button className="btn link" onClick={onAbout}>
        {m.footer.about}
      </button>
      <button className="btn" onClick={onDonate}>
        {m.footer.donate}
      </button>
    </nav>
  )
}
