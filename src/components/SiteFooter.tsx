import { useLang } from '../hooks/useLang.ts'

interface Props {
  onAbout: () => void
  onDonate: () => void
}

/** "Giới thiệu và nguồn" and "Ủng hộ", at the bottom of every page (pushed down on short pages). */
export function SiteFooter({ onAbout, onDonate }: Props) {
  const { m } = useLang()
  return (
    <nav className="site-footer" aria-label={m.footer.nav}>
      <button className="btn link" onClick={onAbout}>
        {m.footer.about}
      </button>
      <button className="btn" onClick={onDonate}>
        {m.footer.donate}
      </button>
    </nav>
  )
}
