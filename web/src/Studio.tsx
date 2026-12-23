import { useEffect, useRef, useState } from "react";
import { useLoad, type Brand } from "./api.ts";
import { PanelHead } from "./panels.tsx";
import { readImage, useSession, type Picked, type Session } from "./session.ts";
import { Button, Icon, Link, useApp } from "./ui.tsx";

const DOING: Record<string, string> = { write_page: "Writing the page", edit_page: "Changing the page", write_file: "Adding a file", read_page: "Reading the page", look: "Looking at it in a browser", guide: "Reading the guide", proof: "Proofing at three sizes" };
export const KINDS: [string, string][] = [["page", "Page"], ["deck", "Slides"], ["dashboard", "Dashboard"], ["doc", "Document"], ["app", "App"], ["board", "Whiteboard"], ["sheet", "Spreadsheet"], ["explainer", "Explainer"], ["game", "Game"], ["poster", "Poster"], ["site", "Website"]];
type Shot = { type: string; data: string; url: string };

/** Where someone says what they want: words, pictures, a brand and a kind. */
export function Prompt({ send, stop, busy, prefill, start, placeholder, picked, clearPick, pick, auto }: { send: (a: { prompt: string; images: Shot[]; brand?: string; kind?: string; picked?: Picked | null }) => void; stop?: () => void; busy?: boolean; prefill?: string; start?: boolean; placeholder: string; picked?: Picked | null; clearPick?: () => void; pick?: () => void; auto?: boolean }) {
  const [text, setText] = useState(prefill ?? ""), [shots, setShots] = useState<Shot[]>([]), [brand, setBrand] = useState(""), [kind, setKind] = useState(""), box = useRef<HTMLTextAreaElement>(null), file = useRef<HTMLInputElement>(null);
  const { toast } = useApp(), brands = useLoad<{ brands: Brand[] }>(start ? "/brands" : null).data?.brands ?? [];
  useEffect(() => { if (prefill) { setText(prefill); box.current?.focus(); } }, [prefill]);
  useEffect(() => { const b = box.current!; b.style.height = "0"; b.style.height = `${Math.min(b.scrollHeight, 260)}px`; }, [text]);
  const add = async (files: Iterable<File>) => { for (const f of files) { const s = await readImage(f); s ? setShots((x) => [...x, s].slice(0, 6)) : toast(`${f.name} isn't a picture this can read`, { bad: true }); } };
  const fire = () => { if (!text.trim() || busy) return; send({ prompt: text.trim(), images: shots, brand: brand || undefined, kind: kind || undefined, picked }); setText(""); setShots([]); clearPick?.(); };
  return <form className={`prompt ${start ? "start" : ""}`} onSubmit={(e) => { e.preventDefault(); fire(); }} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); add(e.dataTransfer.files); }}>
    {picked && <div className="chip"><Icon name="target" size={16} /><span>{picked.anchor.text || "The part you picked"}</span><button type="button" aria-label="Remove" onClick={clearPick}><Icon name="close" size={15} /></button></div>}
    {shots.length > 0 && <div className="shots">{shots.map((s, i) => <span key={i}><img src={s.url} alt={`Attached picture ${i + 1}`} /><button type="button" aria-label="Remove picture" onClick={() => setShots(shots.filter((_, k) => k !== i))}><Icon name="close" size={14} /></button></span>)}</div>}
    <textarea ref={box} aria-label={placeholder} placeholder={placeholder} rows={start ? 2 : 1} value={text} autoFocus={auto} onChange={(e) => setText(e.target.value)} onPaste={(e) => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); add(f); } }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); fire(); } }} />
    <div className="row">
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => { add(e.target.files ?? []); e.target.value = ""; }} />
      <Button small look="bare" icon="image" aria-label="Add a picture" onClick={() => file.current?.click()} />
      {pick && <Button small look="bare" icon="target" aria-label="Point at part of the page" onClick={pick} />}
      {start && <><select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="">Any kind</option>{KINDS.map(([v, l]) => <option value={v} key={v}>{l}</option>)}</select>
        {brands.length > 0 && <select aria-label="Brand" value={brand} onChange={(e) => setBrand(e.target.value)}><option value="">{brands.find((b) => b.is_default)?.name ?? "Brand"}</option>{brands.filter((b) => !b.is_default).map((b) => <option value={b.id} key={b.id}>{b.name}</option>)}<option value="none">No brand</option></select>}</>}
      <span className="grow" />
      {busy ? <Button look="solid" small={!start} icon="stop" onClick={stop}>Stop</Button> : <Button look="solid" small={!start} type="submit" icon="up" disabled={!text.trim()} aria-label={start ? undefined : "Send"}>{start ? "Make it" : null}</Button>}
    </div>
  </form>;
}

export function Talk({ s }: { s: Session }) {
  useSession(s);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [s.log.length, s.saying, s.doing]);
  const errs = s.proof?.issues.filter((i) => i.level === "error").length ?? 0;
  return <div className="talk" aria-live="polite">
    {s.log.map((l, i) => l.who === "you" ? <div className="mine" key={i}>{l.text}{l.images ? <small>{l.images} {l.images === 1 ? "picture" : "pictures"}</small> : null}</div>
      : l.version ? <p className="step" key={i}><Icon name="check" size={16} />{l.did || "Published"}<small>version {l.version}</small></p>
      : l.did ? <p className="step" key={i}><Icon name="check" size={16} />{l.did}</p>
      : <div className={`its ${l.bad ? "bad" : ""}`} key={i}>{l.bad ? l.text : <Words text={l.text ?? ""} />}</div>)}
    {s.saying && <div className="its">{s.saying}</div>}
    {s.busy && <p className="step now"><span className="spin" />{DOING[s.doing] ?? "Thinking"}{!s.doing && s.thinking && <small className="think">{s.thinking.split(/(?<=[.!?])\s/).slice(-1)[0]}</small>}</p>}
    {!s.busy && s.proof && <p className="step">{errs ? <><Icon name="warn" size={16} />The proof still shows {errs} {errs === 1 ? "problem" : "problems"}</> : <><Icon name="eye" size={16} />Proofed at three sizes: nothing broken</>}</p>}
    <div ref={end} />
  </div>;
}

export function Studio({ s, picked, clearPick, pick, onClose }: { s: Session; picked: Picked | null; clearPick: () => void; pick?: () => void; onClose?: () => void }) {
  useSession(s);
  const { me, config } = useApp(), ready = config.model || me?.hasKey;
  return <>{onClose ? <PanelHead title="Studio" onClose={onClose} /> : <header className="phead"><h2>Studio</h2></header>}
    <div className="pbody">{!s.log.length && <p className="quiet pad">{ready ? "Say what to change. Point at a part of the page to be exact, or paste a picture of what you mean." : <>Studio writes with a model, and this server doesn't have a key. <Link to="/settings#key">Add your own</Link>, or <Link to="/connect">connect the agent you already use</Link>.</>}</p>}<Talk s={s} /></div>
    {ready && <div className="compose"><Prompt key={s.page} auto busy={s.busy} stop={() => s.stop()} prefill={s.prefill} placeholder={s.page ? "What should change?" : "What are we making?"} picked={picked} clearPick={clearPick} pick={s.page ? pick : undefined} send={(a) => s.send(a)} /></div>}</>;
}

/** Shows the page while it's being written. The browser's own parser paints it, on a throwaway address. */
export function Draft({ s, onDone }: { s: Session; onDone?: () => void }) {
  useSession(s);
  const ref = useRef<HTMLIFrameElement>(null), sent = useRef({ no: -1, at: 0 }), [up, setUp] = useState(false), { config } = useApp();
  const origin = config.content.replace("*", "draft"), post = (m: any) => ref.current?.contentWindow?.postMessage(m, origin);
  useEffect(() => { const f = (e: MessageEvent) => { if (e.source === ref.current?.contentWindow && e.data?.draft === "ready") setUp(true); }; addEventListener("message", f); return () => removeEventListener("message", f); }, []);
  useEffect(() => {
    if (!up || !s.draftNo) return;
    const c = sent.current;
    if (c.no !== s.draftNo) { c.no = s.draftNo; c.at = 0; post({ draft: "start" }); }
    if (s.draft.length > c.at) { post({ draft: "chunk", text: s.draft.slice(c.at) }); c.at = s.draft.length; }
    if (!s.drafting) { post({ draft: "end" }); onDone?.(); }
  });
  return <iframe ref={ref} className={`draft ${s.drafting || !s.page ? "" : "gone"}`} title="Draft" src={`${origin}/_draft`} sandbox="allow-scripts allow-same-origin" />;
}

/** The little formatting models use in chat, as elements. Their text never becomes HTML. */
function Words({ text }: { text: string }) {
  const inline = (t: string) => t.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)|https?:\/\/[^\s<>)]+[^\s<>).,;:!?])/g).map((x, i) => {
    if (i % 2 === 0) return x;
    if (x[0] === "`") return <code key={i}>{x.slice(1, -1)}</code>;
    if (x[0] === "*") return <strong key={i}>{x.slice(2, -2)}</strong>;
    const [, say, to] = x.match(/^\[(.+)\]\((.+)\)$/) ?? [0, x, x];
    return <a key={i} href={to as string} target="_blank" rel="noreferrer noopener">{say}</a>;
  });
  // Lines of the same sort that follow each other belong together; a blank line always starts something new.
  const blocks: { tag: "p" | "ul" | "ol"; rows: string[] }[] = [];
  let fresh = true;
  for (const line of text.split("\n")) {
    if (!line.trim()) { fresh = true; continue; }
    const m = line.match(/^\s*(?:[-*]|(\d+)[.)])\s+(.*)$/), tag = !m ? "p" : m[1] ? "ol" : "ul", last = blocks.at(-1);
    if (last?.tag === tag && (!fresh || m)) last.rows.push(m ? m[2] : line); else blocks.push({ tag, rows: [m ? m[2] : line.replace(/^#{1,4}\s+/, "")] });
    fresh = false;
  }
  return blocks.map(({ tag: T, rows }, i) => <T key={i}>{T === "p" ? inline(rows.join("\n")) : rows.map((r, j) => <li key={j}>{inline(r)}</li>)}</T>);
}
