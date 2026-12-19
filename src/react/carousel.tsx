"use client";

import { useEffect, useRef, useState } from "react";
import type { ImageItem } from "../types";
import { Lightbox } from "./lightbox";
import { Picture } from "./picture";
import { Rich } from "./rich";
import { plain } from "../rich";

const GAP = 8; // відстань між кадрами, така сама як у globals.css

/** Карусель: гортання пальцем, стрілками, клавішами або поділками. Рух виконує сам браузер (scroll snap). */
export function Carousel({ items }: { items: ImageItem[] }) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<number | null>(null);
  // Куди їде карусель: швидкі натискання рахуються від цілі, а не від видимого кадру.
  const target = useRef(0);
  const view = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = view.current!;
    let frame = 0;
    const update = () => {
      frame = 0;
      setActive(Math.round(el.scrollLeft / (el.clientWidth + GAP)) || 0);
    };
    const ended = () => {
      target.current = Math.round(el.scrollLeft / (el.clientWidth + GAP)) || 0;
    };
    // Safari до 26.2 не знає scrollend: кінцем гортання вважаємо паузу між подіями прокручування.
    const native = "onscrollend" in el;
    let idle = 0;
    const request = () => {
      frame ||= requestAnimationFrame(update);
      if (native) return;
      clearTimeout(idle);
      idle = window.setTimeout(ended, 150);
    };
    el.addEventListener("scrollend", ended);
    el.addEventListener("scroll", request, { passive: true });
    return () => {
      clearTimeout(idle);
      cancelAnimationFrame(frame);
      el.removeEventListener("scrollend", ended);
      el.removeEventListener("scroll", request);
    };
  }, []);

  function go(i: number, instant = false) {
    const el = view.current!;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.current = Math.max(0, Math.min(items.length - 1, i));
    el.scrollTo({ left: target.current * (el.clientWidth + GAP), behavior: instant || reduce ? "instant" : "smooth" });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const next = { ArrowLeft: target.current - 1, ArrowRight: target.current + 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    go(next);
  }

  // Рамку задає перший кадр із відомим розміром: не вища за квадрат і не нижча за 21:9.
  const first = items.find((i) => i.width && i.height);
  const ratio = first ? Math.min(21 / 9, Math.max(1, first.width / first.height)) : 16 / 9;
  const caption = items[active]?.caption;

  return (
    <figure className="carousel" role="group" aria-roledescription="карусель" aria-label="Зображення">
      <div className="relative">
        <ul ref={view} tabIndex={0} onKeyDown={onKeyDown} aria-label={`Зображення ${active + 1} з ${items.length}`} className="carousel-view" style={{ aspectRatio: ratio }}>
          {items.map((it, i) => (
            <li key={i} aria-hidden={i !== active}>
              <button type="button" tabIndex={i === active ? 0 : -1} className="block size-full cursor-zoom-in outline-offset-[-3px]" aria-label={`На увесь екран${it.caption && `: ${plain(it.caption)}`}`} onClick={() => setOpen(i)}>
                <Picture {...it} alt={plain(it.caption)} className="size-full object-contain" />
              </button>
            </li>
          ))}
        </ul>
        {items.length > 1 && (
          <>
            <button type="button" className="carousel-arrow left-3" aria-label="Попереднє" disabled={active === 0} onClick={() => go(target.current - 1)}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
            </button>
            <button type="button" className="carousel-arrow right-3" aria-label="Наступне" disabled={active === items.length - 1} onClick={() => go(target.current + 1)}>
              <svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
            </button>
          </>
        )}
      </div>
      {(items.length > 1 || caption) && (
        <figcaption className="carousel-bar">
          <span className="min-w-0 flex-1">{caption && <Rich text={caption} />}</span>
          {items.length > 1 && (
            <span className="carousel-ticks">
              {items.map((_, i) => (
                <button key={i} type="button" aria-label={`Зображення ${i + 1}`} aria-current={i === active || undefined} onClick={() => go(i)} />
              ))}
            </span>
          )}
        </figcaption>
      )}
      {open !== null && (
        <Lightbox
          items={items}
          start={open}
          onClose={(last) => {
            setOpen(null);
            // Карусель показує той кадр, на якому закрили перегляд.
            go(last, true);
          }}
        />
      )}
    </figure>
  );
}
