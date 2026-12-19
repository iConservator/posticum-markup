import { blankPreview } from "../enrich";
import type { Preview } from "../types";
import { Rich } from "./rich";

/** Картка посилання: спільнота, магазин або будь-яка сторінка. Без preview показує лише адресу. */
export function LinkCard({ url, title, preview }: { url: string; title: string; preview?: Preview }) {
  const p = preview ?? blankPreview(url);
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className="link-card">
      {p.icon && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={p.icon} alt="" width={128} height={128} loading="lazy" referrerPolicy="no-referrer" className="link-card-icon" />
      )}
      <span className="link-card-text">
        <span className="flex items-center gap-2 text-sm text-mute">
          {p.logo && (
            <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0 fill-current">
              <path d={p.logo} />
            </svg>
          )}
          {p.site}
        </span>
        <span className="link-card-title">{title ? <Rich text={title} links={false} /> : p.title}</span>
        {p.text && <span className="line-clamp-2 text-sm leading-relaxed text-mute">{p.text}</span>}
        {p.meta && <span className="text-sm text-mute">{p.meta}</span>}
        <span className="link-card-action">{p.action}</span>
      </span>
      {p.image && (
        <span className="link-card-image">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.image} alt="" width={1200} height={630} loading="lazy" referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />
        </span>
      )}
    </a>
  );
}
