# @posticum/markup

Розмітка [Posticum](https://github.com/iConservator/posticum-template): формат Markdown-дописів, розбір у блоки, React-компоненти й стилі. Спільна для сайту-шаблону [posticum-template](https://github.com/iConservator/posticum-template) і програми [Posticum Editor](https://github.com/iConservator/posticum-editor).

    npm install @posticum/markup

Пакет постачається вихідним TypeScript. У Next.js додайте його в `transpilePackages`, Vite збирає його сам. Стилі: `@import "@posticum/markup/styles.css";` (Tailwind v4).

| Вхід | Що дає |
| --- | --- |
| `@posticum/markup` | `parsePost`, `toProduct`, типи блоків, `createEnricher` |
| `@posticum/markup/node` | `createLoader`: читання `content/` з диска (лише Node) |
| `@posticum/markup/react` | `Blocks`, `Flow`, `Rich`, галерея, карусель, відео |
| `@posticum/markup/rich` | розбір інлайн-форматування в назвах |
| `@posticum/markup/icons` | іконки сервісів для карток посилань |

Формат дописів: [FORMAT.md](FORMAT.md).

## Ліцензія

[GPL-3.0](LICENSE)
