import * as library from "simple-icons";

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}+#]/gu, "");

let index: Map<string, { title: string; path: string }> | undefined;

/** Іконка за назвою сервісу чи технології (simple-icons). Окремий вхід: бібліотека важить кілька мегабайт. */
export function techIcon(name: string) {
  if (!index) {
    index = new Map();
    for (const icon of Object.values(library)) {
      index.set(key(icon.slug), icon);
      index.set(key(icon.title), icon);
    }
  }
  return index.get(key(name)) ?? null;
}
