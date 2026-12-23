/** Laying things out so nobody has to work out coordinates: flows, grids and the lines between things. */
export interface Rect { x: number; y: number; w: number; h: number }
export interface Node extends Rect { id: string }
export interface Edge { from: string; to: string; via?: number[]; /** Room its label needs. */ pad?: number; /** The sides it has to use, when the shortest way isn't the right one. */ bend?: [Side, Side] }

/**
 * A layered flow: every step sits after the ones that lead to it, in the order that crosses the fewest lines.
 * Long lines get a lane of their own between the layers they pass, returned as `via`.
 */
export function flow(nodes: Node[], edges: Edge[], o: { down?: boolean; gap?: number; lane?: number; /** These may be widened to match the others in their column. */ even?: (id: string) => boolean; /** Break a long flow over two rows, like a line of text. */ fold?: boolean } = {}): Rect {
  const down = !!o.down, gap = o.gap ?? 44, lane = o.lane ?? 64;
  const at = new Map(nodes.map((n) => [n.id, n])), links = edges.filter((e) => at.has(e.from) && at.has(e.to) && e.from !== e.to);
  // Lines that go back to an earlier step are followed the other way round while layering.
  const out = new Map<string, { e: Edge; to: string }[]>(nodes.map((n) => [n.id, []])), state = new Map<string, number>(), back = new Set<Edge>();
  for (const e of links) out.get(e.from)!.push({ e, to: e.to });
  const visit = (id: string) => { state.set(id, 1); for (const l of out.get(id)!) { const s = state.get(l.to); if (s === 1) back.add(l.e); else if (!s) visit(l.to); } state.set(id, 2); };
  const heads = new Set(links.map((e) => e.to));
  for (const n of nodes) if (!heads.has(n.id) && !state.get(n.id)) visit(n.id);
  for (const n of nodes) if (!state.get(n.id)) visit(n.id);
  const dag = links.map((e) => (back.has(e) ? { e, a: e.to, b: e.from } : { e, a: e.from, b: e.to }));
  const layer = new Map<string, number>();
  const depth = (id: string, seen = new Set<string>()): number => { if (layer.has(id)) return layer.get(id)!; if (seen.has(id)) return 0; seen.add(id); const l = Math.max(-1, ...dag.filter((d) => d.b === id).map((d) => depth(d.a, seen))) + 1; layer.set(id, l); return l; };
  nodes.forEach((n) => depth(n.id));
  // Things nothing leads to sit right before what they lead to, instead of all at the start.
  for (const n of nodes) if (!dag.some((d) => d.b === n.id)) { const next = dag.filter((d) => d.a === n.id).map((d) => layer.get(d.b)!); if (next.length) layer.set(n.id, Math.max(0, Math.min(...next) - 1)); }
  if (o.even) { const cols = new Map<number, Node[]>(); for (const n of nodes) if (o.even(n.id)) { const l = down ? 0 : layer.get(n.id)!; (cols.get(l) ?? (cols.set(l, []), cols.get(l)!)).push(n); } for (const c of cols.values()) { const w = Math.max(...c.map((n) => n.w)); for (const n of c) n.w = w; } }
  // Where to break it: near the middle, where the fewest lines have to come along.
  let cut = Infinity;
  if (o.fold && !down) { const n = Math.max(...layer.values()) + 1; let best = 9; for (let m = 1; m < n - 2; m++) { const over = dag.filter((d) => layer.get(d.a)! <= m && layer.get(d.b)! > m); if (over.some((d) => back.has(d.e)) || over.length > 3) continue; const cost = over.length + Math.abs(m + 1 - n / 2) * 0.9; if (cost < best) { best = cost; cut = m; } } }
  const crosses = (d: { a: string; b: string }) => layer.get(d.a)! <= cut && layer.get(d.b)! > cut;
  type Spot = { id: string; n?: Node; size: number; at: number; order: number; near: Spot[][] };
  const rows: Spot[][] = [], spot = new Map<string, Spot>();
  const add = (id: string, l: number, n?: Node) => { const s: Spot = { id, n, size: n ? (down ? n.w : n.h) : 16, at: 0, order: 0, near: [[], []] }; (rows[l] ??= []).push(s); spot.set(id, s); return s; };
  nodes.forEach((n) => add(n.id, layer.get(n.id)!, n));
  const lanes = new Map<Edge, Spot[]>();
  dag.forEach((d, i) => {
    if (crosses(d)) return;
    let prev = spot.get(d.a)!; const mid: Spot[] = [];
    for (let l = layer.get(d.a)! + 1; l < layer.get(d.b)!; l++) { const s = add(`~${i}.${l}`, l); prev.near[1].push(s); s.near[0].push(prev); prev = s; mid.push(s); }
    const end = spot.get(d.b)!; prev.near[1].push(end); end.near[0].push(prev);
    if (mid.length) lanes.set(d.e, back.has(d.e) ? mid.reverse() : mid);
  });
  for (let l = 0; l < rows.length; l++) rows[l] ??= [];
  const index = () => rows.forEach((r) => r.forEach((s, i) => (s.order = i)));
  const crossings = () => { let n = 0; for (const r of rows) for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) for (const a of r[i].near[1]) for (const b of r[j].near[1]) if (a.order > b.order) n++; return n; };
  index();
  let best = rows.map((r) => [...r]), least = crossings();
  for (let k = 0; k < 12 && least; k++) {
    const side = k % 2, seq = side ? [...rows].reverse() : rows;
    for (const r of seq) { const m = new Map(r.map((s) => [s, s.near[side].length ? s.near[side].reduce((a, b) => a + b.order, 0) / s.near[side].length : s.order])); r.sort((a, b) => m.get(a)! - m.get(b)! || a.order - b.order); r.forEach((s, i) => (s.order = i)); }
    const c = crossings(); if (c < least) { least = c; best = rows.map((r) => [...r]); }
  }
  best.forEach((r, i) => (rows[i] = r)); index();
  // Each thing drifts towards the middle of what it's joined to, keeping its distance from its neighbours.
  for (const r of rows) { let p = 0; for (const s of r) { s.at = p + s.size / 2; p += s.size + gap; } }
  const settle = (r: Spot[], want: Map<Spot, number>) => {
    const space = (a: Spot, b: Spot) => (a.size + b.size) / 2 + (a.n && b.n ? gap : gap * 0.6);
    // Groups that would overlap are merged and share one average, which keeps them centred on what they serve.
    const blocks: { s: Spot[]; off: number[]; pos: number }[] = [];
    for (const s of r) {
      let b = { s: [s], off: [0], pos: want.get(s)! };
      while (blocks.length) { const a = blocks.at(-1)!, d = a.off.at(-1)! + space(a.s.at(-1)!, b.s[0]); if (a.pos + d <= b.pos) break; blocks.pop(); const all = [...a.s, ...b.s], off = [...a.off, ...b.off.map((x) => x + d)]; b = { s: all, off, pos: all.reduce((t, x, i) => t + want.get(x)! - off[i], 0) / all.length }; }
      blocks.push(b);
    }
    for (const b of blocks) b.s.forEach((s, i) => (s.at = b.pos + b.off[i]));
  };
  for (let k = 0; k < 14; k++) for (const r of k % 2 ? [...rows].reverse() : rows) settle(r, new Map(r.map((s) => { const n = k < 10 ? s.near[k % 2] : [...s.near[0], ...s.near[1]]; return [s, n.length ? n.reduce((a, b) => a + b.at, 0) / n.length : s.at]; })));
  // A long line runs straight past the layers in between wherever there's one place that's free in all of them.
  for (const l of lanes.values()) {
    if (l.length < 2) continue;
    const at = l.map((s) => rows.find((r) => r.includes(s))!), clash = (x: number) => at.some((r, i) => r.some((o) => o !== l[i] && Math.abs(o.at - x) < (o.size + 16) / 2 + (o.n ? 18 : 8)));
    const spots = [...l.map((s) => s.at), Math.max(...at.flat().filter((o) => o.n).map((o) => o.at + o.size / 2)) + 34, Math.min(...at.flat().filter((o) => o.n).map((o) => o.at - o.size / 2)) - 34].filter((x) => !clash(x));
    if (!spots.length) continue;
    const mean = l.reduce((a, s) => a + s.at, 0) / l.length, x = spots.sort((p, q) => Math.abs(p - mean) - Math.abs(q - mean))[0];
    for (const s of l) s.at = x;
  }
  const edge = (from: number, to: number) => { const l = rows.slice(from, to).flat(); return [Math.min(...l.map((s) => s.at - s.size / 2)), Math.max(...l.map((s) => s.at + s.size / 2))]; };
  const over = dag.filter(crosses), [low, high] = edge(0, Math.min(rows.length, cut + 1)), [low2, high2] = cut < rows.length ? edge(cut + 1, rows.length) : [0, 0], channel = high - low + 62, second = high - low + 112 + over.length * 30;
  let along = 0, far = 0, longest = 0;
  const mids: [number, number][] = [];
  // A gap is as wide as the longest label that has to sit in it.
  const wide = (i: number) => Math.max(lane, ...dag.filter((d) => layer.get(d.a) === i && layer.get(d.b) === i + 1).map((d) => (down ? (d.e.pad ? 34 : 0) : (d.e.pad ?? 0)) + 56));
  for (const [i, r] of rows.entries()) {
    if (i === cut + 1) { longest = along; along = 0; }
    const thick = Math.max(0, ...r.map((s) => (s.n ? (down ? s.n.h : s.n.w) : 0)));
    mids[i] = [along - 12, along + thick + 12];
    for (const s of r) { s.at = Math.round(i > cut ? s.at - low2 + second : s.at - low); far = Math.max(far, s.at + s.size / 2); if (s.n) { if (down) { s.n.x = Math.round(s.at - s.n.w / 2); s.n.y = Math.round(along + (thick - s.n.h) / 2); } else { s.n.y = Math.round(s.at - s.n.h / 2); s.n.x = Math.round(along + (thick - s.n.w) / 2); } } }
    along += thick + (i < rows.length - 1 && i !== cut ? wide(i) : 0);
  }
  along = Math.max(along, longest);
  over.sort((p, q) => layer.get(q.a)! - layer.get(p.a)!).forEach((d, i) => {
    const a = at.get(d.a)!, b = at.get(d.b)!, y = channel + i * 30, x = mids[layer.get(d.b)!][0] - 26 - i * 9, last = layer.get(d.a) === cut, out = longest + 30 + i * 14;
    d.e.bend = [last ? "r" : "b", "l"];
    d.e.via = (last ? [out, a.y + a.h / 2, out, y, x, y, x, b.y + b.h / 2] : [a.x + a.w / 2, y, x, y, x, b.y + b.h / 2]).map(Math.round);
  });
  for (const [e, l] of lanes) e.via = l.flatMap((s) => { const [a, b] = mids[rows.findIndex((r) => r.includes(s))], go = back.has(e) ? [b, a] : [a, b]; return go.flatMap((v) => (down ? [s.at, v] : [v, s.at])); }).map(Math.round);
  return { x: 0, y: 0, w: down ? far : along, h: down ? along : Math.max(far, cut < rows.length ? second + high2 - low2 : 0) };
}

/** Rows of things, as square as the count allows. */
export function tile(items: Rect[], o: { cols?: number; gap?: number } = {}): Rect {
  const gap = o.gap ?? 20, cols = o.cols ?? Math.max(1, Math.ceil(Math.sqrt(items.length * 0.9)));
  let y = 0, w = 0;
  for (let i = 0; i < items.length; i += cols) { const row = items.slice(i, i + cols); let x = 0; for (const t of row) { t.x = x; t.y = y; x += t.w + gap; } w = Math.max(w, x - gap); y += Math.max(...row.map((t) => t.h)) + gap; }
  return { x: 0, y: 0, w, h: Math.max(0, y - gap) };
}

type P = { x: number; y: number };
export type Side = "l" | "r" | "t" | "b";
/** Which sides of two boxes face each other. */
export function sides(a: Rect, b: Rect): [Side, Side] {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2), dy = b.y + b.h / 2 - (a.y + a.h / 2), gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
  return gx >= gy ? (dx >= 0 ? ["r", "l"] : ["l", "r"]) : dy >= 0 ? ["b", "t"] : ["t", "b"];
}
export const port = (b: Rect, s: Side, k = 0.5, off = 0): P => (s === "l" ? { x: b.x - off, y: b.y + b.h * k } : s === "r" ? { x: b.x + b.w + off, y: b.y + b.h * k } : s === "t" ? { x: b.x + b.w * k, y: b.y - off } : { x: b.x + b.w * k, y: b.y + b.h + off });
const r1 = (n: number) => Math.round(n * 10) / 10;
/** A path through points with its corners rounded. */
export function rounded(p: P[], r = 14): string {
  const q = p.filter((a, i) => !i || Math.hypot(a.x - p[i - 1].x, a.y - p[i - 1].y) > 0.5);
  let d = `M${r1(q[0].x)} ${r1(q[0].y)}`;
  for (let i = 1; i < q.length - 1; i++) { const a = q[i - 1], b = q[i], c = q[i + 1], u = Math.hypot(b.x - a.x, b.y - a.y), v = Math.hypot(c.x - b.x, c.y - b.y), k = Math.min(r, u / 2, v / 2); d += `L${r1(b.x - ((b.x - a.x) / u) * k)} ${r1(b.y - ((b.y - a.y) / u) * k)}Q${r1(b.x)} ${r1(b.y)} ${r1(b.x + ((c.x - b.x) / v) * k)} ${r1(b.y + ((c.y - b.y) / v) * k)}`; }
  return `${d}L${r1(q.at(-1)!.x)} ${r1(q.at(-1)!.y)}`;
}
/** From one port to another, square to both, and where a label sits best on the way. */
export function route(a: P, sa: Side, b: P, sb: Side, style: "elbow" | "curve" | "straight", via: P[] = [], walls: Rect[] = []): { d: string; mid: P; way: P[] } {
  if (style === "straight") return { d: `M${a.x} ${a.y}L${b.x} ${b.y}`, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, way: [a, b] };
  const level = (s: Side) => s === "l" || s === "r", dir = (s: Side) => (s === "r" || s === "b" ? 1 : -1);
  if (style === "curve" && !via.length) {
    const far = Math.max(40, (level(sa) ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y)) * 0.5), c1 = level(sa) ? { x: a.x + dir(sa) * far, y: a.y } : { x: a.x, y: a.y + dir(sa) * far }, c2 = level(sb) ? { x: b.x + dir(sb) * far, y: b.y } : { x: b.x, y: b.y + dir(sb) * far };
    return { d: `M${r1(a.x)} ${r1(a.y)}C${r1(c1.x)} ${r1(c1.y)} ${r1(c2.x)} ${r1(c2.y)} ${r1(b.x)} ${r1(b.y)}`, mid: { x: (a.x + 3 * c1.x + 3 * c2.x + b.x) / 8, y: (a.y + 3 * c1.y + 3 * c2.y + b.y) / 8 }, way: [] };
  }
  const pts: P[] = [a];
  const join = (to: P, first: boolean, last: boolean) => {
    const from = pts.at(-1)!, h1 = first ? level(sa) : level(sb), h2 = last ? level(sb) : h1;
    if (h1 && h2) { if (Math.abs(from.y - to.y) < 3) { pts.push({ x: to.x, y: from.y }); if (last) pts[pts.length - 1] = to; } else { const m = (from.x + to.x) / 2; pts.push({ x: m, y: from.y }, { x: m, y: to.y }, to); } }
    else if (!h1 && !h2) { if (Math.abs(from.x - to.x) < 3) pts.push(to); else { const m = (from.y + to.y) / 2; pts.push({ x: from.x, y: m }, { x: to.x, y: m }, to); } }
    else pts.push(h1 ? { x: to.x, y: from.y } : { x: from.x, y: to.y }, to);
  };
  const all = [...via, b];
  // Going back past where it came from needs room to turn round.
  const bent = !via.length && level(sa) && level(sb) && dir(sa) * (b.x - a.x) < 24 ? "x" : !via.length && !level(sa) && !level(sb) && dir(sa) * (b.y - a.y) < 24 ? "y" : "";
  if (bent) { const k = 28; if (bent === "x") { const m = (a.y + b.y) / 2; pts.push({ x: a.x + dir(sa) * k, y: a.y }, { x: a.x + dir(sa) * k, y: m }, { x: b.x + dir(sb) * k, y: m }, { x: b.x + dir(sb) * k, y: b.y }, b); } else { const m = (a.x + b.x) / 2; pts.push({ x: a.x, y: a.y + dir(sa) * k }, { x: m, y: a.y + dir(sa) * k }, { x: m, y: b.y + dir(sb) * k }, { x: b.x, y: b.y + dir(sb) * k }, b); } }
  else all.forEach((p, i) => join(p, !i, i === all.length - 1));
  const clear = walls.length && blocked(pts, walls) ? around(a, sa, b, sb, walls) : null;
  return { d: rounded(clear ?? pts), mid: middle(clear ?? pts), way: clear ?? pts };
}
/** Where along its line a label of this size covers the least: no box, no other label, no other line. */
export function label(way: P[], mid: P, w: number, hh: number, boxes: Rect[], taken: Rect[], ways: P[][]): P {
  if (way.length < 2) return mid;
  const over = (r: Rect, q: Rect, air: number) => Math.max(0, Math.min(r.x + r.w, q.x + q.w + air) - Math.max(r.x, q.x - air)) * Math.max(0, Math.min(r.y + r.h, q.y + q.h + air) - Math.max(r.y, q.y - air));
  const total = way.reduce((n, p, i) => n + (i ? Math.hypot(p.x - way[i - 1].x, p.y - way[i - 1].y) : 0), 0);
  let best = mid, least = Infinity, gone = 0;
  for (let i = 1; i < way.length; i++) {
    const p = way[i - 1], q = way[i], len = Math.hypot(q.x - p.x, q.y - p.y), flat = Math.abs(q.y - p.y) < 1;
    for (let k = 0; k <= 12; k++) {
      const c = { x: p.x + ((q.x - p.x) * k) / 12, y: p.y + ((q.y - p.y) * k) / 12 }, r = { x: c.x - w / 2, y: c.y - hh / 2, w, h: hh };
      let cost = boxes.reduce((n, b) => n + over(r, b, 8) * 6, 0) + taken.reduce((n, b) => n + over(r, b, 6) * 8, 0);
      for (const o of ways) for (let j = 1; j < o.length; j++) { const a = o[j - 1], b = o[j], line = { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) }; if (r.x < line.x + line.w + 3 && r.x + r.w > line.x - 3 && r.y < line.y + line.h + 3 && r.y + r.h > line.y - 3) cost += 900; }
      // Then: on a level stretch longer than the words, clear of the corners, near the middle of the way.
      cost += (flat ? Math.max(0, w + 24 - len) * 4 : 60) + Math.abs(k / 12 - 0.5) * 120 + Math.abs((gone + (len * k) / 12) / (total || 1) - 0.5) * 160;
      if (cost < least) { least = cost; best = c; }
    }
    gone += len;
  }
  return best;
}
/** The label goes on the longest stretch, where there's the most room for it. */
function middle(pts: P[]): P {
  let best = 0, mid = pts[0];
  for (let i = 1; i < pts.length; i++) { const p = pts[i - 1], q = pts[i], l = Math.abs(q.x - p.x) * 1.6 + Math.abs(q.y - p.y); if (l > best) { best = l; mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; } }
  return mid;
}
const cuts = (p: P, q: P, r: Rect, by: number) => Math.max(p.x, q.x) > r.x - by && Math.min(p.x, q.x) < r.x + r.w + by && Math.max(p.y, q.y) > r.y - by && Math.min(p.y, q.y) < r.y + r.h + by;
const blocked = (pts: P[], walls: Rect[]) => pts.some((q, i) => i > 0 && walls.some((r) => cuts(pts[i - 1], q, r, 3)));
/** The shortest way round everything in between, with as few corners as it can. */
function around(a: P, sa: Side, b: P, sb: Side, walls: Rect[]): P[] | null {
  const gap = 18, out = (p: P, s: Side) => ({ x: p.x + (s === "r" ? gap : s === "l" ? -gap : 0), y: p.y + (s === "b" ? gap : s === "t" ? -gap : 0) }), from = out(a, sa), to = out(b, sb);
  const lines = (at: "x" | "y", size: "w" | "h") => [...new Set([from[at], to[at], (from[at] + to[at]) / 2, ...walls.flatMap((r) => [r[at] - gap, r[at] + r[size] + gap])].map(Math.round))].sort((p, q) => p - q);
  const xs = lines("x", "w"), ys = lines("y", "h"), W = xs.length, H = ys.length;
  if (W * H > 9000) return null;
  const start = xs.indexOf(Math.round(from.x)) + ys.indexOf(Math.round(from.y)) * W, goal = xs.indexOf(Math.round(to.x)) + ys.indexOf(Math.round(to.y)) * W, first = "rblt".indexOf(sa), last = "rblt".indexOf(sb);
  const cost = new Float64Array(W * H * 4).fill(Infinity), came = new Int32Array(W * H * 4).fill(-1), open: [number, number][] = [[0, start * 4 + first]];
  cost[start * 4 + first] = 0;
  const free = (i: number, j: number) => { const p = { x: xs[i % W], y: ys[(i / W) | 0] }, q = { x: xs[j % W], y: ys[(j / W) | 0] }; return !walls.some((r) => cuts(p, q, r, 7)); };
  let end = -1;
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i;
    const [c, s] = open.splice(k, 1)[0], n = s >> 2, d = s & 3;
    if (c > cost[s]) continue;
    if (n === goal) { end = s; break; }
    const x = n % W, y = (n / W) | 0;
    for (const [e, dx, dy] of [[0, 1, 0], [1, 0, 1], [2, -1, 0], [3, 0, -1]]) {
      if ((e ^ d) === 2) continue;
      const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const m = nx + ny * W; if (!free(n, m)) continue;
      const g = c + Math.abs(xs[nx] - xs[x]) + Math.abs(ys[ny] - ys[y]) + (e === d ? 0 : 46) + (m === goal && (e ^ last) !== 2 ? 46 : 0), t = m * 4 + e;
      if (g < cost[t]) { cost[t] = g; came[t] = s; open.push([g, t]); }
    }
  }
  if (end < 0) return null;
  const path: P[] = [];
  for (let s = end; s >= 0; s = came[s]) path.unshift({ x: xs[(s >> 2) % W], y: ys[((s >> 2) / W) | 0] });
  // Ends are put back exactly where they were, and points along a straight stretch dropped.
  const all = [a, ...path, b].map((p) => ({ ...p })); if (/[lr]/.test(sa)) all[1].y = a.y; else all[1].x = a.x; if (/[lr]/.test(sb)) all[all.length - 2].y = b.y; else all[all.length - 2].x = b.x;
  return all.filter((p, i) => !i || i === all.length - 1 || !((Math.abs(all[i - 1].x - p.x) < 1.5 && Math.abs(all[i + 1].x - p.x) < 1.5) || (Math.abs(all[i - 1].y - p.y) < 1.5 && Math.abs(all[i + 1].y - p.y) < 1.5)));
}
