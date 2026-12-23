import { useEffect, useState, type ReactNode } from "react";
import { ago, api, shot, useLoad, type Opened, type Person, type Proof, type Thread, type Tweak } from "./api.ts";
import type { Anchor } from "./host.ts";
import { Avatar, Button, Icon, Switch, useApp, useDo } from "./ui.tsx";

export const PanelHead = ({ title, onClose, children }: { title: string; onClose: () => void; children?: ReactNode }) => <header className="phead"><h2>{title}</h2>{children}<Button look="bare" icon="close" aria-label="Close" onClick={onClose} /></header>;

export function Comments({ info, threads, active, setActive, draft, setDraft, pick, reload, lost, onClose, toStudio }: { info: Opened; threads: Thread[]; active: string | null; setActive: (t: string | null) => void; draft: { anchor: Anchor } | null; setDraft: (d: { anchor: Anchor } | null) => void; pick: () => void; reload: () => void; lost: string[]; onClose: () => void; toStudio: (t: Thread) => void }) {
  const [text, setText] = useState(""), [old, setOld] = useState(false), [busy, run] = useDo();
  const list = threads.filter((t) => (old ? t.resolved : !t.resolved)), done = threads.filter((t) => t.resolved).length;
  const send = () => run(async () => { const r = await api<{ id: string }>(`/pages/${info.page.id}/threads`, { body: text, anchor: draft?.anchor }); setText(""); setDraft(null); reload(); setActive(r.id); });
  return <><PanelHead title="Comments" onClose={onClose} />
    <div className="pbody">
      {list.map((t) => <ThreadCard key={t.id} t={t} on={t.id === active} open={() => setActive(t.id === active ? null : t.id)} info={info} reload={reload} lost={lost.includes(t.id)} toStudio={() => toStudio(t)} />)}
      {!list.length && <p className="quiet pad">{old ? "Nothing resolved yet." : "No comments yet. Point at something on the page, or write about the whole of it."}</p>}
      {done > 0 && <button className="linkish pad" onClick={() => setOld(!old)}>{old ? "Back to open comments" : `Show ${done} resolved`}</button>}
    </div>
    <form className="compose" onSubmit={(e) => { e.preventDefault(); send(); }}>
      {draft && <div className="chip"><Icon name="target" size={16} /><span>{draft.anchor.quote ?? draft.anchor.text ?? "This spot"}</span><button type="button" aria-label="Remove" onClick={() => setDraft(null)}><Icon name="close" size={15} /></button></div>}
      <textarea aria-label="Comment" placeholder={draft ? "What about it?" : "Comment on the page"} rows={3} value={text} key={draft ? "a" : "b"} autoFocus={!!draft} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && text.trim()) send(); }} />
      <div className="row"><Button icon="target" onClick={pick}>Point at it</Button><Button look="solid" type="submit" busy={busy} disabled={!text.trim()}>Comment</Button></div>
    </form></>;
}
function ThreadCard({ t, on, open, info, reload, lost, toStudio }: { t: Thread; on: boolean; open: () => void; info: Opened; reload: () => void; lost: boolean; toStudio: () => void }) {
  const [text, setText] = useState(""), [busy, run] = useDo(), mine = t.author.id === info.me.id;
  const act = (b: any, m?: string) => run(async () => { await api(`/threads/${t.id}`, b, m); setText(""); reload(); });
  return <article className={`thread ${on ? "on" : ""}`}>
    <button className="tline" onClick={open} aria-expanded={on}><b className="pin" style={{ background: t.author.color }}>{t.n}</b><span>{t.anchor?.quote ? `“${t.anchor.quote.slice(0, 60)}”` : t.anchor?.text?.slice(0, 60) || (t.anchor ? "A spot on the page" : "The whole page")}{lost && t.anchor && <em> (no longer on the page)</em>}</span></button>
    {(on ? t.comments : t.comments.slice(0, 1)).map((c) => <div className="msg" key={c.id}><Avatar p={c.author} size={24} /><div><p className="by">{c.author.name}{c.via === "agent" && <span className="tag">agent</span>} <time>{ago(c.made)}</time></p><p className="said">{c.body}</p></div></div>)}
    {!on && t.comments.length > 1 && <button className="linkish more" onClick={open}>{t.comments.length - 1} more</button>}
    {on && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) act({ body: text }); }}><input aria-label="Reply" placeholder="Reply" value={text} onChange={(e) => setText(e.target.value)} /><div className="row">{info.can.edit && !t.resolved && <Button small icon="spark" onClick={toStudio}>Hand to Studio</Button>}{(info.can.edit || mine) && <Button small icon={t.resolved ? "undo" : "check"} busy={busy} onClick={() => act({ resolved: !t.resolved })}>{t.resolved ? "Reopen" : "Resolve"}</Button>}{(info.can.own || mine) && <Button small look="bare" icon="trash" aria-label="Delete" onClick={() => act(undefined, "DELETE")} />}</div></form>}
  </article>;
}

export function History({ info, preview, look, onClose }: { info: Opened; preview: number | null; look: (n: number | null) => void; onClose: () => void }) {
  const { data } = useLoad<{ versions: { n: number; via: string; note: string; made: number; author: Person | null; thumb?: string; issues: number | null }[] }>(`/pages/${info.page.id}/versions`, [info.page.live]);
  const [cmp, setCmp] = useState<[number, number] | null>(null);
  const v = data?.versions ?? [];
  const VIA: Record<string, string> = { agent: "an agent", api: "the API", app: "the editor", studio: "Studio", page: "the page itself" };
  return <><PanelHead title="History" onClose={onClose} /><div className="pbody"><ol className="versions">{v.map((x, i) => <li key={x.n} className={(preview ?? info.page.live) === x.n ? "on" : ""}>
    <button onClick={() => look(x.n === info.page.live ? null : x.n)}>{x.thumb ? <img src={shot(x.thumb)} alt="" loading="lazy" /> : <span className="noshot" />}<span><b>{x.note || `Version ${x.n}`}</b><small>{x.n === info.page.live ? "Live. " : ""}{x.author?.name ?? "Someone"}{VIA[x.via] ? ` with ${VIA[x.via]}` : ""}, {ago(x.made)}</small></span></button>
    {v[i + 1]?.thumb && x.thumb && <Button small look="bare" onClick={() => setCmp([i + 1, i])}>Compare</Button>}</li>)}</ol></div>
    {cmp && <Compare a={v[cmp[0]]} b={v[cmp[1]]} onClose={() => setCmp(null)} />}</>;
}
function Compare({ a, b, onClose }: { a: { n: number; thumb?: string }; b: { n: number; thumb?: string }; onClose: () => void }) {
  const [x, set] = useState(50);
  useEffect(() => { const f = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, []);
  return <div className="compare" role="dialog" aria-label="Compare versions"><div className="cbox"><img src={shot(b.thumb)} alt={`Version ${b.n}`} /><img src={shot(a.thumb)} alt={`Version ${a.n}`} style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} /><i style={{ left: `${x}%` }} /><input type="range" aria-label="Slide between versions" min={0} max={100} step={0.5} value={x} onChange={(e) => set(Number(e.target.value))} autoFocus /><span className="l">Version {a.n}</span><span className="r">Version {b.n}</span></div><Button icon="close" onClick={onClose}>Close</Button></div>;
}

export function Tweaks({ info, tell, onClose }: { info: Opened; tell: (m: any) => void; onClose: () => void }) {
  const [vals, set] = useState<Record<number, any>>({}), [busy, run] = useDo(), list = info.version.tweaks;
  const val = (t: Tweak, i: number) => vals[i] ?? t.value ?? (t.type === "range" ? t.min ?? 0 : t.type === "toggle" ? false : t.options?.[0] ?? "#888888");
  const change = (t: Tweak, i: number, value: any) => { set({ ...vals, [i]: value }); tell({ ev: "tweak", var: t.var, attr: t.attr, value, unit: t.type === "range" ? t.unit : undefined }); };
  const dirty = Object.keys(vals).length > 0;
  return <><PanelHead title="Tweaks" onClose={onClose} /><div className="pbody tweaks">{list.map((t, i) => { const v = val(t, i), id = `tw${i}`; return <div className="tweak" key={i}><label htmlFor={id}>{t.label}</label>
    {t.type === "color" ? <span className="swatch"><input id={id} type="color" value={/^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : "#888888"} onChange={(e) => change(t, i, e.target.value)} /><code>{String(v)}</code></span>
      : t.type === "range" ? <span className="rng"><input id={id} type="range" min={t.min ?? 0} max={t.max ?? 100} step={t.step ?? 1} value={Number(v)} onChange={(e) => change(t, i, Number(e.target.value))} /><output>{String(v)}{t.unit}</output></span>
      : t.type === "select" ? <select id={id} value={String(v)} onChange={(e) => change(t, i, e.target.value)}>{t.options?.map((o) => <option key={o}>{o}</option>)}</select>
      : <Switch label={t.label} on={!!v} set={(x) => change(t, i, x)} />}</div>; })}</div>
    <div className="compose row"><Button disabled={!dirty} onClick={() => { for (const i of Object.keys(vals)) { const t = list[Number(i)]; tell({ ev: "tweak", var: t.var, attr: t.attr, value: t.set || t.attr ? t.value ?? null : null, unit: t.type === "range" ? t.unit : undefined }); } set({}); }}>Reset</Button><Button look="solid" busy={busy} disabled={!dirty} onClick={() => run(async () => { await api(`/pages/${info.page.id}/tweaks`, { values: vals }); set({}); }, "Saved for everyone")}>Save for everyone</Button></div></>;
}

export function ProofPanel({ info, proof, setProof, problems, onClose, toStudio }: { info: Opened; proof: Proof | null; setProof: (p: Proof) => void; problems: string[]; onClose: () => void; toStudio: (t: string) => void }) {
  const [busy, run] = useDo(), [view, setView] = useState("desktop");
  const bad = proof?.issues.filter((i) => i.level === "error") ?? [], warn = proof?.issues.filter((i) => i.level !== "error") ?? [];
  const Row = ({ i }: { i: Proof["issues"][0] }) => <li><Icon name={i.level === "error" ? "warn" : "eye"} size={17} /><div>{i.say}{i.where?.length ? <small>{i.where.slice(0, 3).join(", ")}{(i.count ?? 0) > 3 ? `, and ${i.count! - 3} more` : ""}</small> : null}</div></li>;
  return <><PanelHead title="Proof" onClose={onClose}><Button small busy={busy} onClick={() => run(async () => { const r = await api<{ proof: Proof | null }>(`/pages/${info.page.id}/proof`, {}); if (r.proof) setProof(r.proof); else throw new Error("This server has no browser, so pages can't be proofed."); })}>Check again</Button></PanelHead>
    <div className="pbody">{!proof ? <p className="quiet pad">This version hasn't been checked. A proof opens it in a real browser at three sizes and measures what's wrong.</p> : <>
      <div className="seg" role="tablist">{["desktop", "dark", "phone"].map((k) => <button role="tab" aria-selected={view === k} key={k} onClick={() => setView(k)}>{{ desktop: "Desktop", dark: "Dark", phone: "Phone" }[k]}</button>)}</div>
      <a href={shot(proof.shots[view])} target="_blank" rel="noreferrer" className={`pshot ${view}`}><img src={shot(proof.shots[view])} alt={`The page, ${view}`} /></a>
      <p className="verdict">{bad.length ? `${bad.length} ${bad.length === 1 ? "thing is" : "things are"} broken` : "Nothing broken"}<small>Checked {ago(proof.at)} in {(proof.ms / 1000).toFixed(1)} s</small></p>
      {bad.length > 0 && <ul className="issues bad">{bad.map((i, k) => <Row i={i} key={k} />)}</ul>}
      {warn.length > 0 && <><h3>Worth fixing</h3><ul className="issues">{warn.map((i, k) => <Row i={i} key={k} />)}</ul></>}
      {proof.notes.length > 0 && <><h3>On the design</h3><ul className="issues">{proof.notes.map((n, k) => <li key={k}><Icon name="palette" size={17} /><div>{n}</div></li>)}</ul></>}
    </>}
      {problems.length > 0 && <><h3>Seen while you had it open</h3><ul className="issues">{problems.map((s, k) => <li key={k}><Icon name="code" size={17} /><div>{s}</div></li>)}</ul></>}
    </div>
    {proof && bad.length + warn.length > 0 && <div className="compose"><Button look="solid" icon="spark" onClick={() => toStudio(`Fix these problems, and change nothing else:\n${[...bad, ...warn].map((i) => `- ${i.say}${i.where?.length ? ` (${i.where.slice(0, 3).join("; ")})` : ""}`).join("\n")}`)}>Fix these in Studio</Button></div>}</>;
}

export function Data({ id, onClose }: { id: string; onClose: () => void }) {
  const { data, reload } = useLoad<{ collections: { collection: string; n: number; bytes: number }[] }>(`/pages/${id}/data`);
  const [name, setName] = useState<string | null>(null), { ask } = useApp(), [, run] = useDo();
  const docs = useLoad<{ docs: { id: string; data: any; by: string | null; at: number }[]; people: Record<string, Person> }>(name ? `/pages/${id}/data?collection=${encodeURIComponent(name)}` : null);
  if (name) {
    const rows = docs.data?.docs ?? [], cols = [...new Set(rows.flatMap((d) => Object.keys(d.data)))].slice(0, 12), cell = (v: any) => (v === undefined || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
    const csv = () => { const q = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([[["id", "by", "changed", ...cols].join(","), ...rows.map((d) => [d.id, docs.data!.people[d.by ?? ""]?.name ?? "", new Date(d.at).toISOString(), ...cols.map((c) => cell(d.data[c]))].map(q).join(","))].join("\n")], { type: "text/csv" })); a.download = `${name.replace(/\W+/g, "-")}.csv`; a.click(); };
    return <><PanelHead title={name} onClose={onClose}><Button small look="bare" icon="back" onClick={() => setName(null)}>All</Button><Button small onClick={csv}>CSV</Button></PanelHead><div className="pbody"><div className="grid"><table><thead><tr>{cols.map((c) => <th key={c}>{c}</th>)}<th>By</th><th /></tr></thead><tbody>{rows.map((d) => <tr key={d.id}>{cols.map((c) => <td key={c} title={cell(d.data[c])}>{cell(d.data[c])}</td>)}<td>{docs.data!.people[d.by ?? ""]?.name}</td><td><button className="iconb" aria-label="Delete record" onClick={async () => { if (await ask("Delete this record?", "It disappears for everyone. There's no undo.", "Delete", true)) { await run(() => api(`/pages/${id}/data`, { writes: [{ op: "remove", collection: name, id: d.id }] })); docs.reload(); reload(); } }}><Icon name="trash" size={16} /></button></td></tr>)}</tbody></table></div>{docs.data && !rows.length && <p className="quiet pad">Empty.</p>}</div></>;
  }
  return <><PanelHead title="Data" onClose={onClose} /><div className="pbody">{data?.collections.length ? <ul className="rows">{data.collections.map((c) => <li key={c.collection}><button onClick={() => setName(c.collection)}><Icon name="db" size={18} /><span>{c.collection}</span><small>{c.n} {c.n === 1 ? "record" : "records"}</small></button></li>)}</ul> : data && <p className="quiet pad">Nothing saved yet. What people enter on the page shows up here.</p>}</div></>;
}

export function Files({ info, onClose, reload }: { info: Opened; onClose: () => void; reload: () => void }) {
  const { data } = useLoad<{ files: { path: string; size: number; type: string }[] }>(`/pages/${info.page.id}/versions/${info.version.n}`, [info.version.n]);
  const [path, setPath] = useState("index.html"), [src, setSrc] = useState<string | null>(null), [was, setWas] = useState(""), [busy, run] = useDo();
  const f = data?.files.find((x) => x.path === path), text = !f || /^text|json|svg|xml/.test(f.type);
  useEffect(() => { setSrc(null); if (text) fetch(`/api/pages/${info.page.id}/source?path=${encodeURIComponent(path)}&v=${info.version.n}`).then((r) => r.text()).then((t) => { setSrc(t); setWas(t); }); }, [path, info.version.n]);
  return <><PanelHead title="Source files" onClose={onClose} /><div className="pbody files">{(data?.files.length ?? 0) > 1 && <select aria-label="File" value={path} onChange={(e) => setPath(e.target.value)}>{data!.files.map((x) => <option key={x.path}>{x.path}</option>)}</select>}
    {text ? <textarea className="code" aria-label={path} spellCheck={false} value={src ?? "Loading…"} readOnly={src === null} onChange={(e) => setSrc(e.target.value)} onKeyDown={(e) => { if (e.key === "Tab" && !e.shiftKey) { e.preventDefault(); const t = e.currentTarget, a = t.selectionStart; t.setRangeText("  ", a, t.selectionEnd, "end"); setSrc(t.value); } }} /> : <p className="quiet pad">{path} is {f?.type}, {Math.ceil((f?.size ?? 0) / 1024)} KB.</p>}</div>
    <div className="compose row"><Button disabled={src === was} onClick={() => setSrc(was)}>Undo changes</Button><Button look="solid" busy={busy} disabled={src === null || src === was} onClick={() => run(async () => { await api(`/pages/${info.page.id}`, { files: { [path]: src }, base: info.version.n, note: `Edited ${path}`, via: "app", proof: false }, "PUT"); reload(); }, "Published")}>Publish</Button></div></>;
}

export function Stats({ id, onClose }: { id: string; onClose: () => void }) {
  const { data } = useLoad<{ days: { day: string; opens: number; people: number }[]; visitors: (Person & { at: number; n: number })[]; total: number; here: number }>(`/pages/${id}/stats`);
  const byDay = new Map(data?.days.map((d) => [d.day, d])), days = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 86400_000).toISOString().slice(0, 10)), top = Math.max(1, ...days.map((d) => byDay.get(d)?.opens ?? 0));
  return <><PanelHead title="Visitors" onClose={onClose} /><div className="pbody">{data && <><p className="verdict">{data.total} {data.total === 1 ? "visit" : "visits"}<small>{data.here ? `${data.here} here now. ` : ""}Your own don't count. No cookies or trackers are used for this.</small></p>
    <div className="days" role="img" aria-label="Visits a day over 30 days">{days.map((d) => <i key={d} title={`${d}: ${byDay.get(d)?.opens ?? 0}`} style={{ height: `${((byDay.get(d)?.opens ?? 0) / top) * 100}%` }} />)}</div><div className="axis"><span>{days[0].slice(5)}</span><span>today</span></div>
    <ul className="rows">{data.visitors.map((v, i) => <li key={i}><span className="who"><Avatar p={{ name: v.name, color: v.color ?? "#7a5f60" }} size={24} />{v.name}</span><small>{v.n}×, {ago(v.at)}</small></li>)}</ul></>}</div></>;
}
