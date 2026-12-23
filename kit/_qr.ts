/** Text to the black and white squares of a QR code: bytes, level M, versions 1 to 25. */
// Error correction M, versions 1 to 25: check bytes per block, and how many blocks.
const CHECK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28];
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21];
const mul = (a: number, b: number) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((b >>> i) & 1) * a; } return z & 255; };
/** How many bits fit, once the squares, the timing lines and the format are taken away. */
const room = (v: number) => { let n = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; n -= (25 * a - 10) * a - 55; if (v > 6) n -= 36; } return n; };

export function code(text: string): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  let v = 1; while (v < 26 && (Math.floor(room(v) / 8) - CHECK[v] * BLOCKS[v]) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v++;
  if (v > 25) throw new Error("that's too long for a code; use a shorter address");
  const all = Math.floor(room(v) / 8), fits = all - CHECK[v] * BLOCKS[v], bits: number[] = [], put = (x: number, n: number) => { for (let i = n - 1; i >= 0; i--) bits.push((x >>> i) & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, fits * 8 - bits.length)); while (bits.length % 8) bits.push(0);
  const data: number[] = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => a * 2 + b, 0)); for (let i = 0; data.length < fits; i++) data.push(i % 2 ? 0x11 : 0xec);
  // Reed-Solomon, a block at a time, then the blocks dealt out like cards.
  const deg = CHECK[v], gen = new Array(deg).fill(0); gen[deg - 1] = 1; for (let i = 0, r = 1; i < deg; i++, r = mul(r, 2)) for (let j = 0; j < deg; j++) { gen[j] = mul(gen[j], r); if (j + 1 < deg) gen[j] ^= gen[j + 1]; }
  const n = BLOCKS[v], short = n - (all % n), len = Math.floor(all / n) - deg, blocks: { d: number[]; c: number[] }[] = [];
  for (let i = 0, k = 0; i < n; i++) { const d = data.slice(k, (k += len + (i < short ? 0 : 1))), c = new Array(deg).fill(0); for (const b of d) { const f = b ^ c.shift()!; c.push(0); gen.forEach((g, j) => (c[j] ^= mul(g, f))); } blocks.push({ d, c }); }
  const out: number[] = []; for (let i = 0; i <= len; i++) for (const b of blocks) if (i < b.d.length) out.push(b.d[i]); for (let i = 0; i < deg; i++) for (const b of blocks) out.push(b.c[i]);

  const size = v * 4 + 17, m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false)), kept = m.map((r) => r.map(() => false)), set = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = on; kept[y][x] = true; } };
  for (let i = 0; i < size; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
  if (v > 1) { const a = Math.floor(v / 7) + 2, step = Math.floor((v * 8 + a * 3 + 5) / (a * 4 - 4)) * 2, at = [6]; for (let p = size - 7; at.length < a; p -= step) at.splice(1, 0, p); at.forEach((cx, i) => at.forEach((cy, j) => { if ((i === 0 && j === 0) || (i === 0 && j === a - 1) || (i === a - 1 && j === 0)) return; for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1); })); }
  const format = (mask: number) => { let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537); const b = ((mask << 10) | r) ^ 0x5412, bit = (i: number) => ((b >>> i) & 1) === 1; for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i)); for (let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i)); set(8, size - 8, true); };
  format(0);
  if (v > 6) { let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25); const b = (v << 12) | r; for (let i = 0; i < 18; i++) { const on = ((b >>> i) & 1) === 1, x = size - 11 + (i % 3), y = Math.floor(i / 3); set(x, y, on); set(y, x, on); } }
  let k = 0; for (let right = size - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let i = 0; i < size; i++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? size - 1 - i : i; if (!kept[y][x] && k < out.length * 8) { m[y][x] = ((out[k >>> 3] >>> (7 - (k & 7))) & 1) === 1; k++; } } }
  const MASKS = [(x: number, y: number) => (x + y) % 2, (_: number, y: number) => y % 2, (x: number) => x % 3, (x: number, y: number) => (x + y) % 3, (x: number, y: number) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x: number, y: number) => ((x * y) % 2) + ((x * y) % 3), (x: number, y: number) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x: number, y: number) => (((x + y) % 2) + ((x * y) % 3)) % 2];
  const flip = (i: number) => { for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!kept[y][x] && MASKS[i](x, y) === 0) m[y][x] = !m[y][x]; };
  /** How hard a pattern is to read: long runs, solid blocks, things that look like the corner squares, too much of one tone. */
  const cost = () => {
    let c = 0, dark = 0; const line = (g: (i: number) => boolean) => { let run = 1; for (let i = 1; i <= size; i++) { if (i < size && g(i) === g(i - 1)) run++; else { if (run > 4) c += run - 2; run = 1; } } for (let i = 0; i + 10 < size; i++) { const t = Array.from({ length: 11 }, (_, j) => (g(i + j) ? 1 : 0)).join(""); if (t === "10111010000" || t === "00001011101") c += 40; } };
    for (let i = 0; i < size; i++) { line((j) => m[i][j]); line((j) => m[j][i]); for (let j = 0; j < size; j++) { if (m[i][j]) dark++; if (i && j && m[i][j] === m[i - 1][j] && m[i][j] === m[i][j - 1] && m[i][j] === m[i - 1][j - 1]) c += 3; } }
    return c + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
  };
  let best = 0, least = Infinity; for (let i = 0; i < 8; i++) { flip(i); format(i); const c = cost(); if (c < least) { least = c; best = i; } flip(i); }
  flip(best); format(best);
  return m;
}
