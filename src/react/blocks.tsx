import type { Block } from "../types";
import { plain } from "../rich";
import { Carousel } from "./carousel";
import { Flow } from "./flow";
import { Gallery } from "./gallery";
import { LinkCard } from "./link-card";
import { Rich } from "./rich";
import { Video } from "./video";

function Caption({ text }: { text: string }) {
  return text ? <figcaption className="mt-2 text-sm text-mute"><Rich text={text} /></figcaption> : null;
}

/**
 * Один блок поста. Синхронний: розміри фото й передогляд посилань додає createEnricher заздалегідь,
 * тож той самий компонент працює і на сервері під час збірки, і в браузері редактора.
 */
export function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "text":
      return <div className="prose" dangerouslySetInnerHTML={{ __html: block.html }} />;
    case "images":
      return <Gallery items={block.items} />;
    case "carousel":
      return <Carousel items={block.items} />;
    case "link":
      return (
        <div className="embed">
          <LinkCard url={block.url} title={block.title} preview={block.preview} />
        </div>
      );
    case "embed":
      return (
        <section className="embed" aria-label={plain(block.title) || undefined}>
          {block.title && <h3 className="embed-title"><Rich text={block.title} /></h3>}
          {block.blocks.map((b, i) =>
            // Картка в картці не потрібна: посилання лягає рядком.
            b.type === "link" ? (
              <LinkCard key={i} url={b.url} title={b.title} preview={b.preview} />
            ) : (
              <div key={i} className={`embed-part embed-${b.type}`}>
                <BlockView block={b} />
              </div>
            ),
          )}
        </section>
      );
    case "video":
      return (
        <figure>
          <Video provider={block.provider} id={block.id} caption={block.caption} />
          <Caption text={block.caption} />
        </figure>
      );
    case "videoFile":
      return (
        <figure>
          <video src={block.src} controls playsInline preload="metadata" className="w-full bg-fill" />
          <Caption text={block.caption} />
        </figure>
      );
    case "flow":
      return <Flow source={block.source} />;
    case "error":
      return <p className="border border-mark p-4 text-sm text-mark">{block.message}</p>;
  }
}

export function Blocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-8">
      {blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </div>
  );
}
