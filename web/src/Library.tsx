import { useEffect, useRef, useState } from "react";
import { ago, api, go, shot, useLoad, type PageInfo } from "./api.ts";
import { newSession, useSession } from "./session.ts";
import { Draft, Prompt, Studio } from "./Studio.tsx";
import { Button, Dialog, Empty, Field, Icon, Link, Mark, Menu, useApp, useDo } from "./ui.tsx";
import { ConnectBox } from "./Account.tsx";

const SCOPES = [["mine", "All"], ["starred", "Starred"], ["shared", "Shared with me"], ["trash", "Trash"]] as const;
export function Library() {
  const { me, config } = useApp(), [scope, setScope] = useState("mine"), [folder, setFolder] = useState(""), [find, setFind] = useState(""), [q, setQ] = useState("");
  useEffect(() => { const t = setTimeout(() => setQ(find), 180); return () => clearTimeout(t); }, [find]);
  const list = useLoad<{ pages: PageInfo[]; folders: { folder: string; n: number }[] }>(`/pages?${new URLSearchParams({ scope, ...(folder ? { folder } : {}), ...(q ? { q } : {}) })}`);
  const pages = list.data?.pages, box = useRef<HTMLInputElement>(null), model = config.model || me?.hasKey, bare = pages && !pages.length && scope === "mine" && !q && !folder;
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target as Element).tagName)) { e.preventDefault(); box.current?.focus(); } }, back = () => document.visibilityState === "visible" && list.reload(); addEventListener("keydown", f); document.addEventListener("visibilitychange", back); return () => { removeEventListener("keydown", f); document.removeEventListener("visibilitychange", back); }; }, [list.reload]);
  return <div className="wrap library">
    {model ? <section className="ask"><h1 className="h">What are we making?</h1><Prompt start placeholder="A one-page plan for Saturday's street party, with a list people can sign up on" send={(a) => { const s = newSession(true); go("/new"); s.send(a); }} /></section>
      : bare ? <section className="ask"><h1 className="h">Connect your agent and ask for a page</h1><p className="lead">It shows up here, already checked in a real browser.</p><ConnectBox /></section> : null}
    {!bare && <div className="bar"><div className="tabs" role="tablist">{SCOPES.map(([v, l]) => <button role="tab" key={v} aria-selected={scope === v && !folder} onClick={() => { setScope(v); setFolder(""); }}>{l}</button>)}{list.data?.folders.map((f) => <button role="tab" key={f.folder} aria-selected={folder === f.folder} onClick={() => { setScope("mine"); setFolder(f.folder); }}><Icon name="folder" size={16} />{f.folder}</button>)}</div>
      <label className="find"><Icon name="search" size={18} /><input ref={box} type="search" aria-label="Search your pages" placeholder="Search" value={find} onChange={(e) => setFind(e.target.value)} /></label></div>}
    {pages && (pages.length ? <Shelf pages={pages} reload={list.reload} trash={scope === "trash"} /> : !bare && <Empty title={q ? `Nothing matches “${q}”` : { mine: "This folder is empty", starred: "Nothing starred yet", shared: "Nothing shared with you yet", trash: "The trash is empty" }[scope]!}>{!q && { starred: "Star the pages you come back to.", shared: "Pages others share with you, or that you've opened by link, collect here.", trash: "Pages stay here for 30 days before they're gone.", mine: "" }[scope]}</Empty>)}
    {bare && <p className="quiet center">Want to see what's possible first? <Link to="/explore">Look around Explore</Link>.</p>}
  </div>;
}

export function Shelf({ pages, reload, trash, publicly }: { pages: (PageInfo & { owner?: string })[]; reload?: () => void; trash?: boolean; publicly?: boolean }) {
  const { ask, toast } = useApp(), [, run] = useDo(), [edit, setEdit] = useState<PageInfo | null>(null);
  const VIS = { private: "lock", link: "link", public: "globe" } as const;
  return <ul className="shelf">{pages.map((p) => <li key={p.id}>
    <Link to={trash ? "/" : `/a/${p.slug ?? p.id}`} className="piece" onClick={(e) => trash && e.preventDefault()} aria-label={p.title}>{p.thumb ? <img src={shot(p.thumb)} alt="" loading="lazy" /> : <span className="noshot"><Mark size={40} /></span>}</Link>
    <div className="label"><div><Link to={`/a/${p.slug ?? p.id}`} tabIndex={-1}>{p.title}</Link><small>{publicly || !p.mine ? p.owner : <><Icon name={VIS[p.visibility]} size={14} /><span className="sr">{p.visibility}</span>{ago(p.changed)}{p.comments ? <span className="dot">{p.comments} {p.comments === 1 ? "comment" : "comments"}</span> : null}{p.ends ? <span className="dot">ends in {Math.max(1, Math.round((p.ends - Date.now()) / 3600_000))} h</span> : null}</>}</small></div>
      {p.mine && <Menu label={`Actions for ${p.title}`} button={(b) => <Button look="bare" small icon="more" {...b} />} items={trash ? [{ label: "Put it back", icon: "undo", run: () => run(async () => { await api(`/pages/${p.id}/undelete`, {}); reload?.(); }) }, { label: "Delete for good", icon: "trash", danger: true, run: async () => { if (await ask(`Delete “${p.title}” for good?`, "Its versions, comments and data go too. This can't be undone.", "Delete for good", true)) run(async () => { await api(`/pages/${p.id}?forever=1`, undefined, "DELETE"); reload?.(); }); } }] : [
        { label: p.starred ? "Remove star" : "Star", icon: "star", run: () => run(async () => { await api(`/pages/${p.id}`, { starred: !p.starred }, "PATCH"); reload?.(); }) },
        { label: "Rename or move", icon: "folder", run: () => setEdit(p) },
        { label: "Make a copy", icon: "copy", run: () => run(async () => { await api(`/pages/${p.id}/fork`, {}); reload?.(); }, "Copied") },
        "-",
        { label: "Move to trash", icon: "trash", danger: true, run: () => run(async () => { await api(`/pages/${p.id}`, undefined, "DELETE"); reload?.(); toast("Moved to the trash", { undo: async () => { await api(`/pages/${p.id}/undelete`, {}); reload?.(); } }); }) },
      ]} />}</div></li>)}
    {edit && <Rename p={edit} onClose={() => { setEdit(null); reload?.(); }} />}</ul>;
}
function Rename({ p, onClose }: { p: PageInfo; onClose: () => void }) {
  const [title, setTitle] = useState(p.title), [folder, setFolder] = useState(p.folder ?? ""), [busy, run] = useDo(), save = () => run(async () => { await api(`/pages/${p.id}`, { title, folder: folder || null }, "PATCH"); onClose(); });
  return <Dialog title="Rename or move" onClose={onClose} foot={<><Button onClick={onClose}>Cancel</Button><Button look="solid" busy={busy} onClick={save}>Save</Button></>}><form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}><Field label="Title">{(id) => <input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field><Field label="Folder" hint="Leave empty for none. A new name makes a new folder.">{(id) => <input id={id} value={folder} onChange={(e) => setFolder(e.target.value)} />}</Field><button hidden /></form></Dialog>;
}

/** The first draft, before there's a page to open. */
export function Maker() {
  const s = useSession(newSession())!;
  useEffect(() => { s.onVersion = (id) => { s.onVersion = undefined; setTimeout(() => go(`/a/${id}?panel=studio`, true), 250); }; return () => { s.onVersion = undefined; }; }, [s]);
  return <div className="viewer open"><header className="vbar"><Link to="/" className="home" aria-label="All pages"><Mark size={26} /></Link><span className="vtitle">New page</span></header>
    <main className="stage">{s.draftNo ? <Draft s={s} /> : <div className="waiting">{s.busy ? <Sketch /> : <Mark size={64} />}</div>}</main>
    <aside className="panel" aria-label="Studio"><Studio s={s} picked={null} clearPick={() => {}} /></aside></div>;
}
const Sketch = () => <svg className="sketch" viewBox="0 0 240 200" width="240" aria-label="Working" role="img"><path pathLength="1" d="M40 190V90a80 80 0 0 1 160 0v100" /><path pathLength="1" d="M75 190v-90a45 45 0 0 1 90 0v90" /><path pathLength="1" d="M10 190h220" /></svg>;
