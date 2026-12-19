import { useId } from "react";
import { RichSvg } from "./rich";
import { CUT, flowLabel, nodeRuns, parseFlow } from "../flow";
import { runs } from "../rich";

export { CUT, flowLabel, nodeRuns, parseFlow };

/** Ширина обриву зв'язку. */
export const CUT_W = 34;

/** Обрив зв'язку: подвійна риска й пунктир, що тане. x є краєм суцільної лінії, dir вказує, куди вона зникає. */
export function Break({ x, y, dir }: { x: number; y: number; dir: 1 | -1 }) {
  const at = (d: number) => x + d * dir;
  return (
    <g stroke="var(--mute)" strokeWidth="1.5" strokeLinecap="round">
      {[4, 9].map((d) => (
        <path key={d} d={`M${x + d * dir - 2.5} ${y + 5}l5 -10`} />
      ))}
      {[16, 22, 28].map((d, i) => (
        <path key={d} d={`M${at(d)} ${y}H${at(d + 2)}`} opacity={0.9 - i * 0.3} />
      ))}
    </g>
  );
}

/** Схема вузлів із тексту: «A -> B: підпис», по одному зв'язку на рядок. */
export function Flow({ source }: { source: string }) {
  // Власний маркер на кожну схему: стрілка з прихованої панелі була б невидимою.
  const arrow = useId();
  const parsed = parseFlow(source);
  // Кожен обрив є окремим невидимим вузлом, тому дістає власне місце в схемі.
  const edges = parsed.map((e, i) => (e.cut ? { ...e, [e.cut]: `\0${i}` } : e));
  const look = nodeRuns(parsed);
  const isCut = (n: string) => n[0] === "\0";
  const all = new Set(edges.flatMap((e) => [e.from, e.to]));
  const names = [...[...all].filter((n) => !isCut(n)), ...[...all].filter(isCut)];
  if (!names.length) return null;

  // Ребро, що повертається до вузла поточного шляху, є зворотним і не впливає на рівні.
  const back = new Set<number>();
  const state = new Map<string, 1 | 2>();
  const visit = (n: string) => {
    state.set(n, 1);
    edges.forEach((e, i) => {
      if (e.from !== n) return;
      if (state.get(e.to) === 1) back.add(i);
      else if (!state.has(e.to)) visit(e.to);
    });
    state.set(n, 2);
  };
  names.forEach((n) => state.has(n) || visit(n));

  const level = new Map(names.map((n) => [n, 0]));
  for (let k = 0; k < names.length; k++)
    edges.forEach((e, i) => {
      if (!back.has(i)) level.set(e.to, Math.max(level.get(e.to)!, level.get(e.from)! + 1));
    });

  // Обрив на вході стоїть безпосередньо перед своїм вузлом.
  edges.forEach((e) => e.cut === "from" && level.set(e.from, level.get(e.to)! - 1));

  const cols: string[][] = [];
  names.forEach((n) => (cols[level.get(n)!] ??= []).push(n));
  const row = new Map<string, number>();
  cols.forEach((col) => {
    const rank = (n: string) => {
      const r = edges.filter((e) => e.to === n && row.has(e.from)).map((e) => row.get(e.from)!);
      return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
    };
    col.map((n) => [n, rank(n)] as const).sort((a, b) => a[1] - b[1]).forEach(([n], i) => row.set(n, i));
    col.sort((a, b) => row.get(a)! - row.get(b)!);
  });

  const H = 44;
  const STEP = 72;
  const maxRows = Math.max(...cols.map((c) => c.length));
  const box = new Map<string, { x: number; y: number; w: number }>();
  let x = 1;
  cols.forEach((col, c) => {
    const w = Math.max(...col.map((n) => (isCut(n) ? CUT_W : n.length * 8.4 + 32)));
    col.forEach((n, i) => box.set(n, { x, y: 1 + ((maxRows - col.length) / 2 + i) * STEP, w }));
    const labels = edges.filter((e, i) => !back.has(i) && level.get(e.from) === c).map((e) => e.label.length);
    x += w + Math.max(52, ...labels.map((l) => l * 7.2 + 40));
  });
  const width = Math.max(...[...box.values()].map((b) => b.x + b.w)) + 1;
  const base = 2 + (maxRows - 1) * STEP + H;
  const height = base + (back.size ? 22 + back.size * 24 : 0);
  let lane = 0;

  return (
    <div className="overflow-x-auto">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={flowLabel(parsed)}
        className="max-w-none"
      >
        <defs>
          <marker id={arrow} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" orient="auto">
            <path d="M0 0L8 4L0 8z" fill="var(--mute)" />
          </marker>
        </defs>
        {edges.map((e, i) => {
          const a = box.get(e.from)!;
          const b = box.get(e.to)!;
          let d: string, lx: number, ly: number;
          if (back.has(i)) {
            const y = base + 14 + lane++ * 24;
            const ax = a.x + a.w / 2;
            const bx = b.x + b.w / 2 + (a === b ? -16 : 0);
            d = `M${ax} ${a.y + H}V${y}H${bx}V${b.y + H}`;
            [lx, ly] = [(ax + bx) / 2, y + 5];
          } else {
            const [x1, y1, x2, y2] = [a.x + a.w, a.y + H / 2, b.x, b.y + H / 2];
            // Розгалуження: спільний стовбур біля джерела, підпис на власному рядку цілі.
            const fan = edges.filter((o, j) => o.from === e.from && !back.has(j)).length > 1;
            const mid = fan ? x1 + 16 : x2 - 22;
            d = `M${x1} ${y1}H${mid}V${y2}H${x2}`;
            [lx, ly] = fan ? [(mid + x2 - 8) / 2, y2 - 7] : [(x1 + (y1 === y2 ? x2 - 8 : mid)) / 2, y1 - 7];
          }
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="var(--mute)" strokeDasharray={back.has(i) ? "3 4" : undefined} markerEnd={e.cut === "to" ? undefined : `url(#${arrow})`} />
              {e.cut === "to" && <Break x={b.x} y={b.y + H / 2} dir={1} />}
              {e.cut === "from" && <Break x={a.x + a.w} y={a.y + H / 2} dir={-1} />}
              {e.label && (
                <text x={lx} y={ly} textAnchor="middle" fontSize="13" fill="var(--mute)" stroke="var(--bg)" strokeWidth="5" paintOrder="stroke">
                  <RichSvg runs={runs(e.raw[2])} />
                </text>
              )}
            </g>
          );
        })}
        {names.filter((n) => !isCut(n)).map((n) => {
          const b = box.get(n)!;
          return (
            <g key={n}>
              <rect x={b.x} y={b.y} width={b.w} height={H} fill="var(--bg)" stroke="var(--ink)" />
              <text x={b.x + b.w / 2} y={b.y + H / 2 + 5} textAnchor="middle" fontSize="15" fill="var(--ink)">
                <RichSvg runs={look.get(n)!} />
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
