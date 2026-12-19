import { imageSize } from "image-size";
import type { Block, ImageItem, Preview } from "./types";

/**
 * Доповнення блоків тим, що не записано в тексті: розмірами зовнішніх фото й передоглядом посилань.
 * Сайт робить це під час збірки, редактор через власний fetch (у Tauri без обмежень CORS).
 */
export type EnrichOptions = {
  fetch?: typeof fetch;
  /** Логотип сервісу за назвою (наприклад, із simple-icons). */
  logo?: (site: string) => string | undefined;
  /** Мова для Steam і заголовка Accept-Language. */
  lang?: string;
};

/** Якщо розмір дізнатися не вдалося, місце тримається під 16:9, а після завантаження браузер бере справжні пропорції. */
export const FALLBACK = { width: 1600, height: 900 };

const TIMEOUT = 5000;

async function probe(src: string, o: EnrichOptions) {
  try {
    // Розмір записано на початку файлу, тому весь файл не потрібен.
    const res = await (o.fetch ?? fetch)(src, { headers: { range: "bytes=0-262143" }, signal: AbortSignal.timeout(TIMEOUT) });
    if (!res.ok) return FALLBACK;
    const { width, height, orientation } = imageSize(new Uint8Array(await res.arrayBuffer()));
    if (!width || !height) return FALLBACK;
    return (orientation ?? 1) >= 5 ? { width: height, height: width } : { width, height };
  } catch {
    return FALLBACK;
  }
}

const SITES: Record<string, string> = {
  "discord.gg": "Discord",
  "discord.com": "Discord",
  "store.steampowered.com": "Steam",
  "steamcommunity.com": "Steam",
  "t.me": "Telegram",
  "github.com": "GitHub",
  "roblox.com": "Roblox",
  "youtube.com": "YouTube",
  "twitch.tv": "Twitch",
  "x.com": "X",
  "instagram.com": "Instagram",
  "tiktok.com": "TikTok",
  "patreon.com": "Patreon",
  "reddit.com": "Reddit",
  "itch.io": "itch.io",
};

function decode(s: string) {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  return s
    .replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex, dec, name) => {
      if (name) return named[name.toLowerCase()] ?? all;
      const code = hex ? parseInt(hex, 16) : Number(dec);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
    })
    .replace(/\s+/g, " ")
    .trim();
}

/** Лише http(s): адреса зображення приходить із чужої сторінки. */
function safe(src: string | undefined, base: string) {
  if (!src) return "";
  try {
    const u = new URL(src, base);
    return /^https?:$/.test(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}

function loader(o: EnrichOptions) {
  return async (url: string) => {
    const res = await (o.fetch ?? fetch)(url, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { "user-agent": "Mozilla/5.0 (compatible; LinkPreview/1.0)", "accept-language": `${o.lang ?? "uk"},en;q=0.8` },
    });
    if (!res.ok) throw new Error(String(res.status));
    return res;
  };
}

async function openGraph(load: ReturnType<typeof loader>, url: string) {
  const res = await load(url);
  if (!/html/.test(res.headers.get("content-type") ?? "")) return {};
  const html = (await res.text()).slice(0, 600_000);
  const meta = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    const at = (n: string) => tag.match(new RegExp(`\\b${n}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"))?.slice(1).find((x) => x !== undefined);
    const name = (at("property") ?? at("name"))?.toLowerCase();
    const content = at("content");
    if (name && content && !meta.has(name)) meta.set(name, decode(content));
  }
  return {
    title: meta.get("og:title") ?? meta.get("twitter:title") ?? decode(html.match(/<title[^>]*>([^<]*)/i)?.[1] ?? ""),
    text: meta.get("og:description") ?? meta.get("description") ?? "",
    image: safe(meta.get("og:image") ?? meta.get("twitter:image"), url),
  };
}

async function details(o: EnrichOptions, url: string, u: URL, host: string): Promise<Partial<Preview>> {
  const load = loader(o);
  const invite = (host === "discord.gg" ? u.pathname.match(/^\/([\w-]+)/) : host === "discord.com" ? u.pathname.match(/^\/invite\/([\w-]+)/) : null)?.[1];
  if (invite) {
    const d = await (await load(`https://discord.com/api/v10/invites/${invite}?with_counts=true`)).json();
    const n = (v: number) => new Intl.NumberFormat(o.lang ?? "uk").format(v);
    return {
      title: d.guild?.name ?? "",
      text: d.guild?.description ?? "",
      icon: d.guild?.icon ? `https://cdn.discordapp.com/icons/${d.guild.id}/${d.guild.icon}.png?size=128` : "",
      meta: d.approximate_member_count
        ? `${n(d.approximate_member_count)} учасників, ${n(d.approximate_presence_count ?? 0)} онлайн`
        : "",
    };
  }
  const app = host === "store.steampowered.com" ? u.pathname.match(/^\/app\/(\d+)/)?.[1] : null;
  if (app) {
    const lang = o.lang === "en" ? "english" : "ukrainian";
    const d = (await (await load(`https://store.steampowered.com/api/appdetails?appids=${app}&l=${lang}&filters=basic`)).json())[app]?.data;
    if (d) return { title: d.name, text: decode(d.short_description ?? ""), image: safe(d.header_image, url) };
  }
  const og = await openGraph(load, url);
  // У Telegram і Steam-спільнот зображення є квадратним аватаром.
  if (host === "t.me" || host === "steamcommunity.com") return { ...og, icon: og.image, image: "" };
  return og;
}

/** Картка без мережі: лише адреса. Нею ж починається передогляд, доки дані не прийшли. */
export function blankPreview(url: string, logo?: EnrichOptions["logo"]): Preview {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  const base = Object.keys(SITES).find((s) => host === s || host.endsWith(`.${s}`));
  const site = base ? SITES[base] : host;
  const join = host === "discord.gg" || u.pathname.startsWith("/invite/") || host === "t.me";
  return {
    site,
    title: join ? `Спільнота в ${site}` : host + (u.pathname === "/" ? "" : u.pathname),
    text: "",
    image: "",
    icon: "",
    meta: "",
    action: join ? "Приєднатися" : base ? `Відкрити в ${site}` : "Відкрити",
    logo: logo?.(site),
  };
}

/** Передогляд посилання: спільнота, магазин або будь-яка сторінка. Не кидає помилок. */
export async function linkPreview(url: string, o: EnrichOptions = {}): Promise<Preview> {
  const u = new URL(url);
  const host = u.hostname.replace(/^www\./, "");
  const blank = blankPreview(url, o.logo);
  let d: Partial<Preview> = {};
  try {
    d = await details(o, url, u, host);
  } catch {
    // Сайт недоступний або закритий: лишається картка з адресою.
  }
  return { ...blank, title: d.title || blank.title, text: d.text ?? "", image: d.image ?? "", icon: d.icon ?? "", meta: d.meta ?? "" };
}

/** Додає розміри зовнішнім фото й передогляд посиланням. Однакові адреси запитуються один раз. */
export function createEnricher(o: EnrichOptions = {}) {
  const sizes = new Map<string, Promise<{ width: number; height: number }>>();
  const previews = new Map<string, Promise<Preview>>();
  const size = (src: string) => sizes.get(src) ?? (sizes.set(src, probe(src, o)), sizes.get(src)!);
  const preview = (url: string) => previews.get(url) ?? (previews.set(url, linkPreview(url, o)), previews.get(url)!);

  const items = (list: ImageItem[]) => Promise.all(list.map(async (it) => (it.width && it.height ? it : { ...it, ...(await size(it.src)) })));

  async function block(b: Block): Promise<Block> {
    switch (b.type) {
      case "images":
      case "carousel":
        return { ...b, items: await items(b.items) };
      case "link":
        return b.preview ? b : { ...b, preview: await preview(b.url) };
      case "embed":
        return { ...b, blocks: await blocks(b.blocks) };
      default:
        return b;
    }
  }
  const blocks = (list: Block[]) => Promise.all(list.map(block));
  return { block, blocks };
}
