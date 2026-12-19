"use client";

import { useState } from "react";
import { plain } from "../rich";

/** Плеєр вантажиться лише після натискання: сторінка лишається швидкою і без сторонніх cookie. */
export function Video({ provider, id, caption }: { provider: "youtube" | "vimeo"; id: string; caption: string }) {
  const [play, setPlay] = useState(false);
  const src =
    provider === "youtube"
      ? `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
      : `https://player.vimeo.com/video/${id}?autoplay=1&dnt=1`;
  return (
    <div className="relative aspect-video overflow-hidden bg-fill">
      {play ? (
        <iframe
          src={src}
          title={plain(caption) || "Відео"}
          allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
          className="absolute inset-0 size-full"
        />
      ) : (
        <button
          type="button"
          onClick={() => setPlay(true)}
          aria-label={`Відтворити: ${plain(caption) || "відео"}`}
          className="group absolute inset-0 size-full cursor-pointer"
        >
          {provider === "youtube" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
              alt=""
              width={480}
              height={360}
              loading="lazy"
              className="absolute inset-0 size-full object-cover"
            />
          )}
          <span className="absolute bottom-0 left-0 bg-bg px-4 py-2.5 text-sm text-ink group-hover:text-mark">
            ▶&ensp;Дивитися
          </span>
        </button>
      )}
    </div>
  );
}
