/**
 * A table too wide for a phone becomes one block per row, each figure beside the name of its column, so
 * nothing waits out of sight past the right edge. data-hold on a table keeps it as it is.
 */
export const STACK = `table[data-stack]{display:block;width:auto;overflow:visible}table[data-stack] :is(tbody,tfoot){display:block}
table[data-stack] [data-head]{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
table[data-stack] tr:not([data-head]){display:grid;gap:7px;padding:18px 0;border-bottom:1px solid var(--line)}table[data-stack] tr:not([data-head])[data-hot]{padding-inline:16px;margin-inline:-16px}
table[data-stack] tr:not([data-head])>*{display:flex;justify-content:space-between;align-items:baseline;gap:22px;min-width:0;width:auto;padding:0;border:0;text-align:end;white-space:normal}
table[data-stack] tr>[data-h]::before{content:attr(data-h);flex:none;max-width:48%;color:var(--muted);font-weight:400;text-align:start}
table[data-stack] tr>[data-long]{display:block;text-align:start}table[data-stack] tr>[data-long]::before{display:block;max-width:none;font-size:.9em}
table[data-stack] tr:not([data-head])>:first-child{display:block;text-align:start;font-weight:650;font-size:1.12em}`;
export function stack(t: HTMLTableElement) {
  t.removeAttribute("data-stack");
  const head = t.tHead?.rows[0] ?? (t.rows[0] && [...t.rows[0].cells].every((c) => c.tagName === "TH") ? t.rows[0] : null), room = t.parentElement?.clientWidth ?? 0;
  if (!head || innerWidth > 640 || !room || head.cells.length < 3 || t.dataset.hold !== undefined || t.querySelector("[colspan]:not([colspan='1']),[rowspan]:not([rowspan='1'])")) return;
  // Too wide, or squeezed until every cell is a tall thin column of words.
  const tight = [...t.rows].some((r) => r.offsetHeight > 7 * parseFloat(getComputedStyle(r).fontSize) * 1.4 && r.cells.length > 2);
  if (!tight && t.scrollWidth <= t.clientWidth + 2 && t.getBoundingClientRect().width <= room + 2) return;
  const names = [...head.cells].map((c) => c.textContent!.trim());
  head.toggleAttribute("data-head", true);
  for (const r of t.rows) if (r !== head) [...r.cells].forEach((c, i) => { const words = c.textContent!.trim(); i && names[i] && words ? c.setAttribute("data-h", names[i]) : c.removeAttribute("data-h"); c.toggleAttribute("data-long", i > 0 && words.length > 30); });
  t.setAttribute("data-stack", "");
}
