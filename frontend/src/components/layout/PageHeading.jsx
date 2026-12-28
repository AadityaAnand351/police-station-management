import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { usePageMetaValue } from './PageMeta';

/** Breadcrumb, title and one line of guidance on a white band above the page content. */
export function PageHeading() {
  const { title, crumbs, text, aside } = usePageMetaValue();
  return (
    <div className="bg-white border-b border-line">
      <div className="mx-auto max-w-[1400px] px-4 lg:px-6 py-4">
        {crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1 mb-1 text-[13px] leading-5 text-ink-3">
            <Link to="/" className="link">Dashboard</Link>
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-x-1">
                <ChevronRight size={14} className="text-steel-200" aria-hidden />
                {c.to ? <Link to={c.to} className="link">{c.label}</Link> : <span aria-current="page">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
          <div>
            <h1 className="text-[24px] leading-8">{title}</h1>
            {text && <p className="mt-0.5 max-w-6xl text-ink-2">{text}</p>}
          </div>
          {aside && <p className="text-[13px] leading-5 text-ink-3">{aside}</p>}
        </div>
      </div>
    </div>
  );
}
