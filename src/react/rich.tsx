import { Fragment } from "react";
import { runs, type Run } from "../rich";

/** Рядок із форматуванням. links={false}: усередині посилань і кнопок лишається тільки текст посилання. */
export function Rich({ text, links = true }: { text: string; links?: boolean }) {
  return runs(text).map((r, i) => {
    let node: React.ReactNode = r.text;
    if (r.code) node = <code className="rich-code">{node}</code>;
    if (r.strike) node = <s>{node}</s>;
    if (r.italic) node = <em>{node}</em>;
    if (r.bold) node = <strong className="rich-strong">{node}</strong>;
    if (r.href && links)
      node = (
        <a href={r.href} className="rich-link" {...(/^https?:/.test(r.href) && { target: "_blank", rel: "noopener noreferrer" })}>
          {node}
        </a>
      );
    return <Fragment key={i}>{node}</Fragment>;
  });
}

/** Те саме для тексту всередині SVG. */
export function RichSvg({ runs: list }: { runs: Run[] }) {
  return list.map((r, i) => (
    <tspan
      key={i}
      fontWeight={r.bold && 700}
      fontStyle={r.italic && "italic"}
      textDecoration={r.strike && "line-through"}
      fontFamily={r.code && "ui-monospace, monospace"}
    >
      {r.text}
    </tspan>
  ));
}
