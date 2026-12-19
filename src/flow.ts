import { plain, runs, type Run } from "./rich";

export function parseFlow(source: string) {
  return source
    .split("\n")
    .map((raw) => {
      const l = raw.trim();
      const m = l.match(/^(.+?)\s*->\s*(.+?)(?:\s*:\s+(.+))?$/);
      if (m) return m;
      // Обрив можна писати й без стрілки: «Черга ...» або «... Черга».
      return l.match(/^(.+?)\s+(\.{3}|…)(?:\s*:\s+(.+))?$/) ?? l.match(/^(\.{3}|…)\s+(.+?)(?:\s*:\s+(.+))?$/);
    })
    .filter((m) => m !== null)
    // Назви порівнюються без розмітки, тому вузол досить оформити в одному рядку.
    .map((m) => ({ from: plain(m[1].trim()), to: plain(m[2].trim()), label: plain(m[3]?.trim() ?? ""), raw: [m[1].trim(), m[2].trim(), m[3]?.trim() ?? ""] }))
    .map((e) => ({ ...e, cut: CUT.test(e.to) ? ("to" as const) : CUT.test(e.from) ? ("from" as const) : undefined }))
    .filter((e) => !(CUT.test(e.from) && CUT.test(e.to)));
}

/** Оформлення вузлів: перше згадування з розміткою, інакше звичайний текст. */
export function nodeRuns(edges: ReturnType<typeof parseFlow>) {
  const out = new Map<string, Run[]>();
  for (const e of edges)
    for (const [name, raw] of [[e.from, e.raw[0]], [e.to, e.raw[1]]]) {
      const old = out.get(name);
      if (!old || (old.length === 1 && Object.keys(old[0]).length === 1)) out.set(name, runs(raw));
    }
  return out;
}

/** «...» замість назви: зв'язок виходить за межі схеми. */
export const CUT = /^(\.{3}|…)$/;

/** Зв'язки для підпису схеми, який читає екранний диктор. */
export function flowLabel(edges: ReturnType<typeof parseFlow>) {
  const name = (n: string) => (CUT.test(n) ? "поза схемою" : n);
  return edges.map((e) => `${name(e.from)} → ${name(e.to)}${e.label && `: ${e.label}`}`).join("; ");
}

