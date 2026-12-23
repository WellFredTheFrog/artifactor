/** Spreadsheet formulas: a small parser and the functions people use. No eval anywhere. */
export type Val = number | string | boolean | null | Err;
export class Err { constructor(public code: string) {} toString() { return this.code; } }
export type Get = (col: number, row: number) => Val;
type Range = { range: Val[][] };
const isRange = (x: unknown): x is Range => !!x && typeof x === "object" && "range" in (x as object);

export const colName = (n: number) => { let s = ""; for (n++; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const colNum = (s: string) => [...s.toUpperCase()].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const ref = (id: string) => { const m = id.match(/^\$?([A-Z]{1,3})\$?(\d+)$/i); return m ? { c: colNum(m[1]), r: Number(m[2]) - 1 } : null; };

const TOKEN = /\s*(?:(\d+(?:\.\d+)?(?:e[+-]?\d+)?%?)|"((?:[^"]|"")*)"|(\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)(?![\w(])|([A-Z][A-Z0-9.]*)(?=\s*\()|(TRUE|FALSE)\b|(<>|<=|>=|[-+*/^&=<>(),%]))/iy;
function lex(src: string) {
  const out: [string, string][] = [];
  TOKEN.lastIndex = 0;
  while (TOKEN.lastIndex < src.length) {
    if (!src.slice(TOKEN.lastIndex).trim()) break;
    const m = TOKEN.exec(src);
    if (!m) throw new Err("#ERROR!");
    const i = m.findIndex((x, k) => k > 0 && x !== undefined);
    out.push([["", "num", "str", "ref", "fn", "bool", "op"][i], m[i]]);
  }
  return out;
}
const num = (v: any): number => { if (v instanceof Err) throw v; if (isRange(v)) v = v.range[0][0]; if (v === null || v === "") return 0; if (typeof v === "boolean") return Number(v); const n = typeof v === "number" ? v : Number(String(v).replace(/[,$€£\s]/g, "")); if (Number.isNaN(n)) throw new Err("#VALUE!"); return n; };
const one = (v: any): Val => { const x = isRange(v) ? v.range[0][0] : v; if (x instanceof Err) throw x; return x; };
const str = (v: any) => { const x = one(v); return x === null ? "" : x === true ? "TRUE" : x === false ? "FALSE" : String(x); };
const flat = (a: any[]) => a.flatMap((x) => (isRange(x) ? x.range.flat() : [x]));
const nums = (a: any[]) => { const f = flat(a); const e = f.find((x) => x instanceof Err); if (e) throw e; return f.filter((x): x is number => typeof x === "number"); };
const need = (l: number[]) => { if (!l.length) throw new Err("#DIV/0!"); return l; };
const same = (a: Val, b: Val) => (typeof a === "string" && typeof b === "string" ? a.toLowerCase() === b.toLowerCase() : (a ?? "") === (b ?? ""));
const crit = (c: Val) => { const m = String(c ?? "").match(/^(<>|<=|>=|=|<|>)?(.*)$/)!, n = Number(m[2]), v = m[2] !== "" && !Number.isNaN(n) ? n : m[2]; return (x: Val) => { switch (m[1]) { case "<": return typeof x === "number" && x < (v as number); case ">": return typeof x === "number" && x > (v as number); case "<=": return typeof x === "number" && x <= (v as number); case ">=": return typeof x === "number" && x >= (v as number); case "<>": return !same(x, v); default: return typeof v === "string" && /[*?]/.test(v) ? new RegExp(`^${v.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".")}$`, "i").test(String(x ?? "")) : same(x, v); } }; };
const DAY0 = Date.UTC(1899, 11, 30);
const serial = (v: any) => { const x = one(v); if (typeof x === "number") return x; const t = Date.parse(`${x}T00:00:00Z`); if (Number.isNaN(t)) throw new Err("#VALUE!"); return (t - DAY0) / 86400_000; };
const day = (n: number) => new Date(DAY0 + Math.round(n) * 86400_000);
const iso = (n: number) => day(n).toISOString().slice(0, 10);
const round = (x: number, d = 0) => { const k = 10 ** d; return (Math.sign(x) * Math.round(Math.abs(x) * k + 1e-9)) / k; };
const pick = (a: any[], i: number, f: (x: any) => boolean, of?: any) => { const t = flat([a[i]]), v = of ? flat([of]) : t; return v.filter((_, k) => f(t[k])); };

const FN: Record<string, (a: any[]) => any> = {
  SUM: (a) => nums(a).reduce((x, y) => x + y, 0), AVERAGE: (a) => { const n = need(nums(a)); return n.reduce((x, y) => x + y, 0) / n.length; }, MIN: (a) => { const n = nums(a); return n.length ? Math.min(...n) : 0; }, MAX: (a) => { const n = nums(a); return n.length ? Math.max(...n) : 0; },
  COUNT: (a) => nums(a).length, COUNTA: (a) => flat(a).filter((x) => x !== null && x !== "").length, COUNTBLANK: (a) => flat(a).filter((x) => x === null || x === "").length, PRODUCT: (a) => nums(a).reduce((x, y) => x * y, 1),
  MEDIAN: (a) => { const n = need(nums(a)).sort((x, y) => x - y), m = n.length >> 1; return n.length % 2 ? n[m] : (n[m - 1] + n[m]) / 2; }, STDEV: (a) => { const n = nums(a); if (n.length < 2) throw new Err("#DIV/0!"); const m = n.reduce((x, y) => x + y, 0) / n.length; return Math.sqrt(n.reduce((s, x) => s + (x - m) ** 2, 0) / (n.length - 1)); },
  COUNTIF: (a) => flat([a[0]]).filter(crit(one(a[1]))).length, SUMIF: (a) => nums(pick(a, 0, crit(one(a[1])), a[2])).reduce((x, y) => x + y, 0), AVERAGEIF: (a) => { const n = need(nums(pick(a, 0, crit(one(a[1])), a[2]))); return n.reduce((x, y) => x + y, 0) / n.length; },
  SUMIFS: (a) => flat([a[0]]).filter((x, i) => typeof x === "number" && Array.from({ length: (a.length - 1) / 2 }, (_, k) => crit(one(a[2 + k * 2]))(flat([a[1 + k * 2]])[i])).every(Boolean)).reduce((x: number, y: number) => x + y, 0), COUNTIFS: (a) => flat([a[0]]).filter((_, i) => Array.from({ length: a.length / 2 }, (_, k) => crit(one(a[1 + k * 2]))(flat([a[k * 2]])[i])).every(Boolean)).length,
  SUMPRODUCT: (a) => { const l = a.map((x) => flat([x])); return l[0].reduce((s, _, i) => s + l.reduce((p, c) => p * (typeof c[i] === "number" ? c[i] : 0), 1), 0); },
  AND: (a) => flat(a).every((x) => !!num(x)), OR: (a) => flat(a).some((x) => !!num(x)), NOT: (a) => !num(a[0]),
  ROUND: (a) => round(num(a[0]), a[1] === undefined ? 0 : num(a[1])), ROUNDUP: (a) => { const k = 10 ** (a[1] === undefined ? 0 : num(a[1])), x = num(a[0]); return (Math.sign(x) * Math.ceil(Math.abs(x) * k - 1e-9)) / k; }, ROUNDDOWN: (a) => { const k = 10 ** (a[1] === undefined ? 0 : num(a[1])); return Math.trunc(num(a[0]) * k) / k; }, INT: (a) => Math.floor(num(a[0])), ABS: (a) => Math.abs(num(a[0])), SQRT: (a) => { const x = num(a[0]); if (x < 0) throw new Err("#NUM!"); return Math.sqrt(x); }, POWER: (a) => num(a[0]) ** num(a[1]), MOD: (a) => { const d = num(a[1]); if (!d) throw new Err("#DIV/0!"); const x = num(a[0]); return x - d * Math.floor(x / d); }, CEILING: (a) => { const s = a[1] === undefined ? 1 : num(a[1]); return Math.ceil(num(a[0]) / s) * s; }, FLOOR: (a) => { const s = a[1] === undefined ? 1 : num(a[1]); return Math.floor(num(a[0]) / s) * s; }, PI: () => Math.PI, EXP: (a) => Math.exp(num(a[0])), LN: (a) => Math.log(num(a[0])), LOG: (a) => Math.log(num(a[0])) / Math.log(a[1] === undefined ? 10 : num(a[1])), SIGN: (a) => Math.sign(num(a[0])),
  CONCAT: (a) => flat(a).map(str).join(""), CONCATENATE: (a) => flat(a).map(str).join(""), TEXTJOIN: (a) => flat(a.slice(2)).map(str).filter((x) => x || !num(a[1])).join(str(a[0])), LEN: (a) => str(a[0]).length, UPPER: (a) => str(a[0]).toUpperCase(), LOWER: (a) => str(a[0]).toLowerCase(), PROPER: (a) => str(a[0]).toLowerCase().replace(/(^|\W)\p{L}/gu, (m) => m.toUpperCase()), TRIM: (a) => str(a[0]).trim().replace(/\s+/g, " "), LEFT: (a) => str(a[0]).slice(0, a[1] === undefined ? 1 : num(a[1])), RIGHT: (a) => { const n = a[1] === undefined ? 1 : num(a[1]); return n ? str(a[0]).slice(-n) : ""; }, MID: (a) => str(a[0]).substr(num(a[1]) - 1, num(a[2])), SUBSTITUTE: (a) => str(a[0]).split(str(a[1])).join(str(a[2])), REPT: (a) => str(a[0]).repeat(Math.min(1000, num(a[1]))), VALUE: (a) => num(a[0]),
  FIND: (a) => { const i = str(a[1]).indexOf(str(a[0])); if (i < 0) throw new Err("#VALUE!"); return i + 1; }, TEXT: (a) => { const n = num(a[0]), f = str(a[1]), d = (f.split(".")[1] ?? "").replace(/[^0#]/g, "").length; return /y{2,}|m{1,}|d{1,}/i.test(f) ? iso(n) : `${f.match(/^[$€£]/)?.[0] ?? ""}${(f.includes("%") ? n * 100 : n).toLocaleString("en", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: f.includes(",") })}${f.includes("%") ? "%" : ""}`; },
  TODAY: () => iso((Date.now() - DAY0) / 86400_000 - 0.5), DATE: (a) => new Date(Date.UTC(num(a[0]), num(a[1]) - 1, num(a[2]))).toISOString().slice(0, 10), YEAR: (a) => day(serial(a[0])).getUTCFullYear(), MONTH: (a) => day(serial(a[0])).getUTCMonth() + 1, DAY: (a) => day(serial(a[0])).getUTCDate(), DAYS: (a) => serial(a[0]) - serial(a[1]), WEEKDAY: (a) => day(serial(a[0])).getUTCDay() + 1, EDATE: (a) => { const d = day(serial(a[0])), m = d.getUTCMonth() + num(a[1]), last = new Date(Date.UTC(d.getUTCFullYear(), m + 1, 0)).getUTCDate(); return new Date(Date.UTC(d.getUTCFullYear(), m, Math.min(d.getUTCDate(), last))).toISOString().slice(0, 10); },
  VLOOKUP: (a) => { const k = one(a[0]), t = a[1].range as Val[][], c = num(a[2]) - 1; if (a[3] === undefined || num(a[3])) { let hit: Val[] | null = null; for (const r of t) if (r[0] !== null && (r[0] as any) <= (k as any)) hit = r; if (hit) return hit[c]; } else { const r = t.find((x) => same(x[0], k)); if (r) return r[c]; } throw new Err("#N/A"); },
  XLOOKUP: (a) => { const k = one(a[0]), i = flat([a[1]]).findIndex((x) => same(x, k)); if (i >= 0) return flat([a[2]])[i]; if (a[3] !== undefined) return one(a[3]); throw new Err("#N/A"); }, MATCH: (a) => { const k = one(a[0]), i = flat([a[1]]).findIndex((x) => same(x, k)); if (i < 0) throw new Err("#N/A"); return i + 1; }, INDEX: (a) => { const t = a[0].range as Val[][], r = num(a[1]) - 1, c = a[2] === undefined ? 0 : num(a[2]) - 1; const v = t.length === 1 && a[2] === undefined ? t[0][r] : t[r]?.[c]; if (v === undefined) throw new Err("#REF!"); return v; },
  ROW: (a) => a[0]?.row ?? 1, ROWS: (a) => a[0].range.length, COLUMNS: (a) => a[0].range[0].length, RANK: (a) => { const x = num(a[0]), l = nums([a[1]]), up = a[2] !== undefined && num(a[2]); return l.filter((y) => (up ? y < x : y > x)).length + 1; }, LARGE: (a) => { const l = nums([a[0]]).sort((x, y) => y - x), v = l[num(a[1]) - 1]; if (v === undefined) throw new Err("#NUM!"); return v; }, SMALL: (a) => { const l = nums([a[0]]).sort((x, y) => x - y), v = l[num(a[1]) - 1]; if (v === undefined) throw new Err("#NUM!"); return v; },
  PMT: (a) => { const r = num(a[0]), n = num(a[1]), p = num(a[2]); return r ? (-p * r) / (1 - (1 + r) ** -n) : -p / n; }, ISBLANK: (a) => one(a[0]) === null || one(a[0]) === "", ISNUMBER: (a) => typeof (isRange(a[0]) ? a[0].range[0][0] : a[0]) === "number",
};
export const FUNCTIONS = [...Object.keys(FN), "IF", "IFS", "IFERROR"].sort();

export function evaluate(src: string, get: Get): Val {
  let toks: [string, string][], i = 0;
  const peek = () => toks[i]?.[1], take = (v: string) => { if (peek() !== v) throw new Err("#ERROR!"); i++; };
  const guard = (f: () => any) => { try { return f(); } catch (e) { if (e instanceof Err) return e; throw e; } };
  // Every branch is parsed, but errors in a branch IF doesn't choose are kept as values, not thrown.
  const cmp = (): any => { let a = cat(); while (["=", "<>", "<", ">", "<=", ">="].includes(peek() ?? "")) { const o = toks[i++][1], l = one(a), r = one(cat()); a = o === "=" ? same(l, r) : o === "<>" ? !same(l, r) : (() => { const [x, y] = typeof l === "string" && typeof r === "string" ? [l.toLowerCase(), r.toLowerCase()] : [num(l), num(r)]; return o === "<" ? x < y : o === ">" ? x > y : o === "<=" ? x <= y : x >= y; })(); } return a; };
  const cat = (): any => { let a = add(); while (peek() === "&") { i++; a = str(a) + str(add()); } return a; };
  const add = (): any => { let a = mul(); while (peek() === "+" || peek() === "-") { const o = toks[i++][1], b = mul(); const dated = typeof one(a) === "string" && /^\d{4}-\d\d-\d\d$/.test(one(a) as string); if (dated) { const y = one(b); a = o === "-" && typeof y === "string" ? serial(a) - serial(y) : iso(serial(a) + (o === "+" ? 1 : -1) * num(b)); } else a = o === "+" ? num(a) + num(b) : num(a) - num(b); } return a; };
  const mul = (): any => { let a = pow(); while (peek() === "*" || peek() === "/") { const o = toks[i++][1], b = num(pow()); if (o === "/" && !b) throw new Err("#DIV/0!"); a = o === "*" ? num(a) * b : num(a) / b; } return a; };
  const pow = (): any => { const a = un(); if (peek() === "^") { i++; return num(a) ** num(pow()); } return a; };
  const un = (): any => { if (peek() === "-") { i++; return -num(un()); } if (peek() === "+") { i++; return un(); } let a = atom(); while (peek() === "%") { i++; a = num(a) / 100; } return a; };
  const skipArg = () => { let d = 0; for (; i < toks.length; i++) { const [t, v] = toks[i]; if (t === "op" && v === "(") d++; else if (t === "op" && v === ")") { if (!d) return; d--; } else if (t === "op" && v === "," && !d) return; } };
  const lazy = (n: string): any => {
    const arg = () => guard(cmp);
    const step = () => { if (peek() !== ",") return false; i++; return true; };
    const recover = (from: number) => { i = from; skipArg(); };
    let from = i, out: any;
    if (n === "IF") { const c = arg(); if (c instanceof Err) { recover(from); while (step()) skipArg(); take(")"); throw c; } const yes = !!num(c); if (!step()) throw new Err("#ERROR!"); from = i; if (yes) { out = arg(); if (out instanceof Err) recover(from); } else skipArg(); if (step()) { from = i; if (!yes) { out = arg(); if (out instanceof Err) recover(from); } else skipArg(); } else if (!yes) out = false; }
    else if (n === "IFS") { let hit = false; do { from = i; const c = hit ? (skipArg(), null) : arg(); if (c instanceof Err) recover(from); if (!step()) throw new Err("#ERROR!"); from = i; if (!hit && !(c instanceof Err) && num(c)) { hit = true; out = arg(); if (out instanceof Err) recover(from); } else skipArg(); } while (step()); if (!hit) out = new Err("#N/A"); }
    else { out = arg(); if (out instanceof Err || (isRange(out) && out.range[0][0] instanceof Err)) { recover(from); out = null; if (step()) out = arg(); } else if (step()) skipArg(); }
    take(")");
    if (out instanceof Err) throw out;
    return out;
  };
  const atom = (): any => {
    const [t, v] = toks[i++] ?? [];
    if (t === "num") return v!.endsWith("%") ? Number(v!.slice(0, -1)) / 100 : Number(v);
    if (t === "str") return v!.replace(/""/g, '"');
    if (t === "bool") return v!.toUpperCase() === "TRUE";
    if (t === "ref") { const [a, b] = v!.split(":").map((x) => ref(x)!), e = b ?? a; if (Math.abs(e.r - a.r) > 5000 || Math.abs(e.c - a.c) > 200) throw new Err("#REF!"); const range: Val[][] = []; for (let r = Math.min(a.r, e.r); r <= Math.max(a.r, e.r); r++) { const row: Val[] = []; for (let c = Math.min(a.c, e.c); c <= Math.max(a.c, e.c); c++) row.push(get(c, r)); range.push(row); } return { range, row: a.r + 1 }; }
    if (t === "fn") { const n = v!.toUpperCase(); take("("); if (n === "IF" || n === "IFERROR" || n === "IFS") return lazy(n); const a: any[] = []; if (peek() !== ")") do a.push(cmp()); while (peek() === "," && ++i); take(")"); const f = FN[n]; if (!f) throw new Err("#NAME?"); return f(a); }
    if (t === "op" && v === "(") { const x = cmp(); take(")"); return x; }
    throw new Err("#ERROR!");
  };
  try { toks = lex(src); const v = cmp(); if (i < toks.length) throw new Err("#ERROR!"); const x = one(v); return typeof x === "number" && !Number.isFinite(x) ? new Err("#NUM!") : x; }
  catch (e) { return e instanceof Err ? e : new Err("#ERROR!"); }
}
/** Moves the relative references in a formula, the way pasting does. */
export const shift = (f: string, dc: number, dr: number) => f.replace(/"(?:[^"]|"")*"|(\$?)([A-Z]{1,3})(\$?)(\d+)(?![\w(])/gi, (m, ac, c, ar, r) => { if (c === undefined) return m; const nc = ac ? colNum(c) : colNum(c) + dc, nr = ar ? Number(r) : Number(r) + dr; return nc < 0 || nr < 1 ? "#REF!" : `${ac}${colName(nc)}${ar}${nr}`; });
