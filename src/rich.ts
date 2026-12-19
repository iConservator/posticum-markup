/** Відрізок рядка з однаковим оформленням. */
export type Run = { text: string; bold?: true; italic?: true; strike?: true; code?: true; href?: string };
type Style = Omit<Run, "text">;

// Без ретроспективних перевірок (?<!…): Safari до 16.4 їх не знає, і вираз падав би ще під час завантаження скриптів.
// «Останній знак не пробіл» задає сам вміст групи (…\S), а межу слова перед підкресленням перевіряє runs().
const TOKEN = new RegExp(
  [
    String.raw`\x5c([\x5c*_~\x60[\]])`, // 1: екранований знак
    "`([^`]+)`", // 2: код
    String.raw`\[([^\[\]]+)\]\(((?:https?:\/\/|mailto:|tel:|\/|#)[^\s()]*(?:\([^\s()]*\)[^\s()]*)*)\)`, // 3, 4: посилання
    String.raw`\*\*(?!\s)(.*?\S)\*\*(?!\*)`, // 5: жирний
    String.raw`__(?!\s)(.*?\S)__(?![\p{L}\p{N}_])`, // 6: жирний
    String.raw`~~(?!\s)(.*?\S)~~`, // 7: закреслений
    String.raw`\*(?![\s*])((?:\*\*.+?\*\*|[^*])*?(?:\*\*.+?\*\*|[^*\s]))\*(?!\*)`, // 8: курсив
    String.raw`_(?![\s_])(.*?[^\s_])_(?![\p{L}\p{N}_])`, // 9: курсив
  ].join("|"),
  "gsu",
);

/** Підкреслення всередині слова лишається звичайним знаком. */
const WORD_END = /(?:\p{L}|\p{N}|_)$/u;

/** Розбирає рядкове форматування Markdown: жирний, курсив, закреслений, код, посилання. */
export function runs(source: string, style: Style = {}): Run[] {
  const out: Run[] = [];
  const push = (text: string) => {
    if (text) out.push({ ...style, text });
  };
  // Власна копія виразу: runs() викликає себе, а lastIndex у глобального виразу спільний.
  const token = new RegExp(TOKEN);
  let last = 0;
  for (let m = token.exec(source); m; m = token.exec(source)) {
    const [, escaped, code, label, href, b1, b2, strike, i1, i2] = m;
    if ((b2 ?? i2) !== undefined && WORD_END.test(source.slice(Math.max(0, m.index - 2), m.index))) {
      token.lastIndex = m.index + 1;
      continue;
    }
    push(source.slice(last, m.index));
    last = m.index + m[0].length;
    if (escaped) push(escaped);
    else if (code) out.push({ ...style, text: code, code: true });
    else if (label) out.push(...runs(label, { ...style, href }));
    else if (b1 ?? b2) out.push(...runs(b1 ?? b2, { ...style, bold: true }));
    else if (strike) out.push(...runs(strike, { ...style, strike: true }));
    else out.push(...runs(i1 ?? i2, { ...style, italic: true }));
  }
  push(source.slice(last));
  return out;
}

/** Той самий рядок без розмітки: для заголовка вкладки, alt та підписів для екранного диктора. */
export const plain = (source: string) => runs(source).map((r) => r.text).join("");
