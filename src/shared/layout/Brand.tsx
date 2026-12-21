import { Link } from 'react-router-dom'
import './brand.css'

type BrandProps = {
  admin?: boolean
  linked?: boolean
}

export function Brand({ admin = false, linked = true }: BrandProps) {
  const content = (
    <>
      <span className="brand-icon axin-mark" aria-hidden="true">
        <img className="brand-icon-light" src="/brand/ecafe-mark-light-v9.svg" alt="" width="296" height="176" />
        <img className="brand-icon-dark" src="/brand/ecafe-mark-dark-v9.svg" alt="" width="296" height="176" />
      </span>
      <strong>{admin ? 'ECafe Admin' : 'ECafe'}</strong>
    </>
  )
  return linked
    ? <Link className="brand" to={admin ? '/admin' : '/'} aria-label={admin ? 'ECafe Admin' : 'ECafe'}>{content}</Link>
    : <div className="brand" aria-label={admin ? 'ECafe Admin' : 'ECafe'}>{content}</div>
}
