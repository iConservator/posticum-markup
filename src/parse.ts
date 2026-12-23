import { load as yaml } from "js-yaml";
import { marked } from "marked";
import type { Block, Post, Product, Repo, Source, Status } from "./types";

/** Версія формату розмітки. Зростає, коли старий текст починає розбиратися інакше. */
export const FORMAT_VERSION = 1;

export const IMAGE = /\.(png|jpe?g|webp|avif|gif|svg)$/i;
export const VIDEO = /\.(mp4|webm|mov)$/i;
export const MEDIA = /\.(png|jpe?g|webp|avif|gif|svg|mp4|webm|mov)$/i;

/* ---------- шапка ---------- */

const FRONT = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;

/**
 * Шапка YAML між рядками «---». Інші формати (наприклад «---js») не виконуються:
 * текст приходить і з редактора.
 */
export function frontMatter(source: string): { data: Record<string, unknown>; content: string } {
  const m = source.match(FRONT);
  if (!m) return { data: {}, content: source.replace(/^\uFEFF/, "") };
  const data = yaml(m[1]);
  if (data != null && (typeof data !== "object" || Array.isArray(data))) throw new Error("Шапка має бути набором полів «назва: значення»");
  return { data: (data ?? {}) as Record<string, unknown>, content: source.slice(m[0].length) };
}

/** Та сама шапка з повідомленням, зрозумілим людині. */
export function readFront(name: string, source: string) {
  try {
    return frontMatter(source);
  } catch (e) {
    throw new Error(
      `Помилка в шапці ${name}: ${(e as Error).message.split("\n")[0]}. Якщо в значенні є двокрапка, візьміть його в лапки.`,
    );
  }
}

/* ---------- допоміжне ---------- */

export const text = (v: unknown) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : v == null ? [] : [v]);
export const natural = (a: string, b: string) => a.localeCompare(b, "uk", { numeric: true });

/** Адреси від кореня сайту в HTML отримують basePath. */
function withBase(html: string, base = "") {
  return base ? html.replace(/(\s(?:href|src)=")\/(?!\/)/g, `$1${base}/`) : html;
}

/* ---------- медіа ---------- */

function image(from: Source, ref: string, caption: string): Block {
  if (/^https?:/.test(ref)) return { type: "images", items: [{ src: ref, width: 0, height: 0, caption }] };
  return { type: "images", items: [{ ...from.image(ref), caption }] };
}

/** Рядок, що складається лише з посилання або імені файлу, стає вбудованим блоком. */
function media(from: Source, line: string): Block | null {
  const md = line.match(/^!\[(.*?)\]\((.+?)\)$/);
  let ref = line;
  let caption = "";
  if (md) [, caption, ref] = md;
  else if (line.includes("|")) {
    const i = line.indexOf("|");
    ref = line.slice(0, i).trim();
    caption = line.slice(i + 1).trim();
  }
  const isUrl = /^https?:\/\/\S+$/.test(ref);
  const isFile = /^[^<>|*#`/\\]+\.\w+$/.test(ref) && (IMAGE.test(ref) || VIDEO.test(ref));
  if (!isUrl && !isFile) return null;

  if (isUrl) {
    const yt = ref.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    if (yt) return { type: "video", provider: "youtube", id: yt[1], caption };
    const vm = ref.match(/vimeo\.com\/(?:video\/)?(\d+)/);
    if (vm) return { type: "video", provider: "vimeo", id: vm[1], caption };
  }
  const pathname = isUrl ? new URL(ref).pathname : ref;
  try {
    if (IMAGE.test(pathname)) return image(from, ref, caption);
    if (VIDEO.test(pathname)) return { type: "videoFile", src: isUrl ? ref : from.video(ref), caption };
  } catch (e) {
    if (from.strict) throw e;
    return { type: "error", message: (e as Error).message };
  }
  // Будь-яка інша адреса окремим рядком стає карткою з передоглядом.
  return isUrl && !md && URL.canParse(ref) ? { type: "link", url: ref, title: caption } : null;
}

/** Поле cover: файл поруч із текстом або посилання, навіть якщо адреса не закінчується на .png. */
export function coverOf(from: Source, value: unknown): Block | undefined {
  const ref = text(value).trim();
  if (!ref) return undefined;
  const block = media(from, ref);
  if (block && block.type !== "link") return block;
  if (/^https?:\/\/\S+$/.test(ref)) return image(from, ref, "");
  const message = `Поле cover: «${ref}» не є фото або відео`;
  if (from.strict) throw new Error(message);
  return { type: "error", message };
}

/** Стан можна писати словом або ключем. Спершу скасування й пауза: «розробку заморожено» це не розробка. */
export function statusOf(value: unknown): Status | undefined {
  const s = text(value).toLowerCase();
  if (/скас|cancel/.test(s)) return "cancelled";
  if (/зупин|призуп|замор|пауз|pause|frozen/.test(s)) return "paused";
  if (/заверш|готов|done/.test(s)) return "done";
  if (/розроб|процес|active/.test(s)) return "active";
}

/* ---------- розбір тексту ---------- */

/** Контейнери :::embed і :::carousel. */
function container(from: Source, kind: string, title: string, inner: string): Block {
  const blocks = parseBody(from, inner);
  if (kind === "embed") return { type: "embed", title, blocks };
  const items = blocks.flatMap((b) => (b.type === "images" ? b.items : []));
  const failed = blocks.find((b) => b.type === "error");
  if (failed) return failed;
  if (kind === "carousel" && items.length && blocks.every((b) => b.type === "images")) return { type: "carousel", items };
  const message = kind === "carousel" ? "У :::carousel мають бути лише фото, кожне окремим рядком" : `Невідомий блок :::${kind}. Є embed і carousel`;
  if (from.strict) throw new Error(`${from.name}: ${message}`);
  return { type: "error", message };
}

/** Тіло поста: Markdown, фото, відео, посилання, схеми й контейнери, кожне окремим рядком. */
export function parseBody(from: Source, body: string): Block[] {
  const target: Block[] = [];
  let buffer: string[] = [];
  let fence: string | null = null;
  let flow: string[] | null = null;

  const flush = () => {
    const md = buffer.join("\n").trim();
    buffer = [];
    if (md) target.push({ type: "text", html: withBase(marked.parse(md, { async: false }), from.base) });
  };

  let box: { kind: string; title: string; depth: number; lines: string[] } | null = null;
  const closeBox = () => {
    if (box) target.push(container(from, box.kind, box.title, box.lines.join("\n")));
    box = null;
  };

  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trim();
    if (box) {
      if (/^:::\s*\w/.test(line)) box.depth++;
      else if (line === ":::" && --box.depth === 0) {
        closeBox();
        continue;
      }
      box.lines.push(raw);
      continue;
    }
    if (flow) {
      if (line === "```") {
        target.push({ type: "flow", source: flow.join("\n") });
        flow = null;
      } else flow.push(line);
      continue;
    }
    if (fence) {
      buffer.push(raw);
      if (line === fence) fence = null;
      continue;
    }
    const open = line.match(/^:::\s*([a-z]+)\s*(.*)$/i);
    if (open) {
      flush();
      box = { kind: open[1].toLowerCase(), title: open[2], depth: 1, lines: [] };
      continue;
    }
    if (line === "```flow") {
      flush();
      flow = [];
      continue;
    }
    if (/^(```|~~~)/.test(line)) {
      fence = line.slice(0, 3);
      buffer.push(raw);
      continue;
    }
    const block = line ? media(from, line) : null;
    if (!block) {
      buffer.push(raw);
      continue;
    }
    flush();
    const last = target.at(-1);
    // Фото, що йдуть підряд, складаються в галерею.
    if (block.type === "images" && last?.type === "images") last.items.push(...block.items);
    else target.push(block);
  }
  if (flow) target.push({ type: "flow", source: flow.join("\n") });
  closeBox();
  flush();
  return target;
}

/* ---------- пост і продукт ---------- */

/** Пост із уже розібраної шапки. */
export function toPost(from: Source, id: string, data: Record<string, unknown>, content: string): Post {
  // Назва поста: поле title або перший рядок «# Назва».
  const heading = content.match(/^\s*#\s+(.+)\r?\n?/);
  const body = heading && !data.title ? content.slice(heading[0].length) : content;
  const cover = coverOf(from, data.cover);
  const blocks = parseBody(from, body);
  return {
    id,
    title: text(data.title) || heading?.[1].trim() || id,
    date: text(data.date),
    cover,
    blocks: cover ? [cover, ...blocks] : blocks,
  };
}

/** Пост із тексту файлу: так його бачать і сайт, і редактор. hidden: чернетка (draft: true). */
export function parsePost(from: Source, id: string, source: string): Post & { hidden: boolean } {
  const { data, content } = readFront(from.name, source);
  return { ...toPost(from, id, data, content), hidden: Boolean(data.draft) };
}

/** Продукт із розібраного product.md і вже прочитаних постів. */
export function toProduct(
  from: Source,
  repo: string,
  slug: string,
  file: { data: Record<string, unknown>; content: string },
  posts: Post[],
): Product {
  const d = file.data;
  const lead = parseBody(from, file.content);
  // Обкладинку шукаємо й усередині карток та каруселей.
  const flat = (all: Block[]): Block[] =>
    all.flatMap((b) => (b.type === "embed" ? flat(b.blocks) : b.type === "carousel" ? [{ ...b, type: "images" as const }] : [b]));
  const blocks = flat([...lead, ...posts.flatMap((p) => p.blocks)]);
  const has = (...types: Block["type"][]) => blocks.find((b) => types.includes(b.type));
  // Своя обкладинка, далі обкладинка першого поста, що її має, далі перше медіа, далі схема.
  const cover = coverOf(from, d.cover) ?? posts.find((p) => p.cover)?.cover ?? has("images", "video") ?? has("flow");
  return {
    repo,
    sections: [...new Set([repo, ...list(d.sections).map(text).filter(Boolean)])],
    slug,
    href: `/${repo}/${slug}`,
    title: text(d.title) || slug,
    summary: text(d.summary),
    sample: d.sample === true,
    status: statusOf(d.status),
    stack: list(d.stack).map(text),
    facts: [
      { label: "Роль", value: text(d.role) },
      { label: "Початок", value: text(d.date).slice(0, 7) },
    ].filter((f) => f.value),
    links: Object.entries((d.links as Record<string, unknown>) ?? {}).map(([label, href]) => ({ label, href: text(href) })),
    related: list(d.related).map(text),
    cover,
    lead,
    posts,
  };
}

/** Пов'язані продукти: зв'язок у полі related працює в обидва боки. */
export function relatedOf(repos: Repo[], product: Product): Product[] {
  const id = `${product.repo}/${product.slug}`;
  return repos
    // Продукт із кількох репозиторіїв рахуємо один раз: у своєму.
    .flatMap((r) => r.products.filter((p) => p.repo === r.slug))
    .filter((p) => p.href !== product.href && (product.related.includes(`${p.repo}/${p.slug}`) || p.related.includes(id)));
}
