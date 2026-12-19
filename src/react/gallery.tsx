"use client";

import { useState } from "react";
import type { ImageItem } from "../types";
import { Lightbox } from "./lightbox";
import { Picture } from "./picture";
import { Rich } from "./rich";
import { plain } from "../rich";

/** Фото поста: одне або сітка. Натискання відкриває на увесь екран. */
export function Gallery({ items }: { items: ImageItem[] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <div className={`grid items-start gap-5 ${items.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {items.map((it, i) => (
          <figure key={i}>
            {/* Місце тримає рамка: Chrome вважає lazy-фото з height: auto таким, що не має розмірів. */}
            <button type="button" style={{ aspectRatio: `${it.width || 16} / ${it.height || 9}` }} className="relative block w-full cursor-zoom-in bg-fill" aria-label={`На увесь екран${it.caption && `: ${plain(it.caption)}`}`} onClick={() => setOpen(i)}>
              <Picture {...it} alt={plain(it.caption)} className="absolute inset-0 size-full object-contain" />
            </button>
            {it.caption && <figcaption className="mt-2 text-sm text-mute"><Rich text={it.caption} /></figcaption>}
          </figure>
        ))}
      </div>
      {open !== null && <Lightbox items={items} start={open} onClose={() => setOpen(null)} />}
    </>
  );
}
