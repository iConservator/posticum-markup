"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ImageItem } from "../types";
import { Rich } from "./rich";
import { plain } from "../rich";

type Props = { items: ImageItem[]; start: number; onClose: (last: number) => void };

/** Фото на увесь екран: гортання стрілками, клавішами або пальцем, натискання на фото збільшує до справжнього розміру. */
export function Lightbox({ items, start, onClose }: Props) {
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(false);
  const [canZoom, setCanZoom] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const item = items[i];

  useEffect(() => {
    const el = dialog.current!;
    if (!el.open) el.showModal();
  }, []);

  // Збільшувати є сенс лише тоді, коли фото більше за своє місце на екрані.
  function measure() {
    const el = img.current;
    if (el && !zoom) setCanZoom(el.naturalWidth > el.clientWidth * 1.05);
  }
  useEffect(() => {
    measure();
    addEventListener("resize", measure);
    return () => removeEventListener("resize", measure);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, zoom]);

  function go(next: number) {
    if (next < 0 || next >= items.length) return;
    setZoom(false);
    setCanZoom(false);
    setI(next);
  }

  function toggle(e: React.MouseEvent) {
    if (zoom) return setZoom(false);
    if (!canZoom) return;
    const box = img.current!.getBoundingClientRect();
    const [fx, fy] = [(e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height];
    setZoom(true);
    // Точка під курсором лишається в центрі уваги.
    requestAnimationFrame(() => {
      const v = view.current;
      const el = img.current;
      if (!v || !el) return;
      v.scrollTo({ left: fx * el.offsetWidth - v.clientWidth / 2, top: fy * el.offsetHeight - v.clientHeight / 2, behavior: "instant" });
    });
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (zoom) return;
    const next = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: items.length - 1 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    go(next);
  }

  const close = () => dialog.current?.close();

  return createPortal(
    <dialog ref={dialog} className="lightbox" aria-label="Перегляд фото" onClose={() => onClose(i)} onKeyDown={onKeyDown}>
      <div
        ref={view}
        className="lightbox-view"
        data-zoom={zoom || undefined}
        onClick={(e) => e.target === e.currentTarget && close()}
        onTouchStart={(e) => {
          touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
        }}
        onTouchEnd={(e) => {
          const from = touch.current;
          touch.current = null;
          // Під час збільшення пальцем рухають саме фото.
          if (!from || zoom || (visualViewport?.scale ?? 1) > 1.05) return;
          const dx = e.changedTouches[0].clientX - from.x;
          const dy = e.changedTouches[0].clientY - from.y;
          if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(i + (dx < 0 ? 1 : -1));
        }}
      >
        {/* Оригінал без стискання, щоб було видно деталі. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={item.src}
          ref={img}
          src={item.src}
          alt={plain(item.caption)}
          onLoad={measure}
          onClick={toggle}
          style={{ cursor: zoom ? "zoom-out" : canZoom ? "zoom-in" : "default" }}
        />
      </div>
      <button type="button" className="carousel-arrow lightbox-close" aria-label="Закрити" onClick={close}>
        <svg viewBox="0 0 24 24" aria-hidden><path d="M5 5l14 14M19 5L5 19" /></svg>
      </button>
      {items.length > 1 && (
        <>
          <button type="button" className="carousel-arrow left-3" aria-label="Попереднє" disabled={i === 0} onClick={() => go(i - 1)}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
          </button>
          <button type="button" className="carousel-arrow right-3" aria-label="Наступне" disabled={i === items.length - 1} onClick={() => go(i + 1)}>
            <svg viewBox="0 0 24 24" aria-hidden><path d="M9 5l7 7-7 7" /></svg>
          </button>
        </>
      )}
      {(item.caption || items.length > 1) && (
        <p className="lightbox-bar" aria-live="polite">
          <span className="min-w-0"><Rich text={item.caption} /></span>
          {items.length > 1 && <span className="ml-auto shrink-0 tabular-nums">{i + 1} / {items.length}</span>}
        </p>
      )}
    </dialog>,
    document.body,
  );
}
