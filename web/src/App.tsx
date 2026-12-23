import { useCallback, useEffect, useRef, useState } from "react";
import { api, go, usePath, type Config, type Me } from "./api.ts";
import { AppContext, Avatar, Button, Dialog, Link, Mark, Menu, theme } from "./ui.tsx";
import { Admin, Claim, Connect, Docs, Explore, Settings, SignIn } from "./Account.tsx";
import { BrandEditor, Brands } from "./Brands.tsx";
import { Landing } from "./Landing.tsx";
import { Library, Maker } from "./Library.tsx";
import { Viewer } from "./Viewer.tsx";

type Note = { id: number; text: string; bad?: boolean; undo?: () => void };
type Question = { title: string; body: string; yes: string; danger?: boolean; done: (v: boolean) => void };
export function App() {
  const [me, setMe] = useState<Me | null | undefined>(undefined), [config, setConfig] = useState<Config | null>(null), [down, setDown] = useState("");
  const [notes, setNotes] = useState<Note[]>([]), [q, setQ] = useState<Question | null>(null), n = useRef(0), url = usePath();
  useEffect(() => { Promise.all([api<{ user: Me | null }>("/me"), api<Config>("/config")]).then(([m, c]) => { setMe(m.user); setConfig(c); }, (e) => setDown(e.message)); }, []);
  const toast = useCallback((text: string, o: { bad?: boolean; undo?: () => void } = {}) => { const id = ++n.current; setNotes((x) => [...x.slice(-2), { id, text, ...o }]); setTimeout(() => setNotes((x) => x.filter((y) => y.id !== id)), o.bad || o.undo ? 7000 : 3200); }, []);
  const ask = useCallback((title: string, body: string, yes: string, danger?: boolean) => new Promise<boolean>((done) => setQ({ title, body, yes, danger, done })), []);
  if (down) return <div className="closed"><div className="door"><h1>Can't reach the server</h1><p>{down}</p><Button look="solid" onClick={() => location.reload()}>Try again</Button></div></div>;
  if (me === undefined || !config) return null;
  const path = url.pathname.replace(/(.)\/$/, "$1"), part = path.split("/").slice(1).map(decodeURIComponent);
  const answer = (v: boolean) => { q?.done(v); setQ(null); };
  let page;
  if ((part[0] === "a" || part[0] === "embed") && part[1]) page = <Viewer key={part[1]} id={part[1]} embed={part[0] === "embed"} />;
  else if (part[0] === "new") page = <Maker />;
  else if (part[0] === "claim" && part[1]) page = <Claim token={part.slice(1).join("/")} />;
  else if (part[0] === "signin") page = <SignIn next={url.searchParams.get("next") ?? "/"} />;
  else if (!part[0] && !me) page = <Landing />;
  else page = <Shell>{!part[0] ? <Library /> : part[0] === "about" ? <Landing inside /> : part[0] === "brands" ? (part[1] ? <BrandEditor key={part[1]} id={part[1]} /> : <Brands />) : part[0] === "connect" ? <Connect /> : part[0] === "settings" ? <Settings /> : part[0] === "explore" ? <Explore /> : part[0] === "docs" ? <Docs /> : part[0] === "admin" ? <Admin /> : <div className="wrap"><h1 className="h">There's nothing at this address</h1><Link to="/" className="btn line">Go home</Link></div>}</Shell>;
  return <AppContext.Provider value={{ me, setMe, config, toast, ask }}>{page}
    <div className="toasts" role="status">{notes.map((t) => <div key={t.id} className={t.bad ? "bad" : ""}>{t.text}{t.undo && <button onClick={() => { t.undo!(); setNotes((x) => x.filter((y) => y.id !== t.id)); }}>Undo</button>}</div>)}</div>
    {q && <Dialog title={q.title} onClose={() => answer(false)} foot={<><Button onClick={() => answer(false)}>Cancel</Button><Button look="solid" className={q.danger ? "danger" : ""} autoFocus onClick={() => answer(true)}>{q.yes}</Button></>}><p>{q.body}</p></Dialog>}
  </AppContext.Provider>;
}

function Shell({ children }: { children: React.ReactNode }) {
  const path = usePath().pathname;
  const tab = (to: string, l: string) => <Link to={to} aria-current={path === to || (to !== "/" && path.startsWith(to)) ? "page" : undefined}>{l}</Link>;
  return <><header className="top"><Link to="/" className="logo"><Mark size={28} /><b>Artifactor</b></Link><nav aria-label="Main">{tab("/", "Pages")}{tab("/brands", "Brands")}{tab("/explore", "Explore")}{tab("/connect", "Connect")}</nav><AccountMenu /></header><div className="under">{children}</div></>;
}
export function AccountMenu() {
  return <AppContext.Consumer>{({ me, setMe }) => <span className="acct">{!me || me.guest ? <Link to="/signin" className="btn line small">Sign in</Link> : null}<Menu label="Account" button={(b) => <button className="face" {...b}>{me ? <Avatar p={me} size={32} /> : <Button look="bare" icon="more" tabIndex={-1} />}</button>} items={[
    me && { label: "Settings", icon: "sliders", note: me.email ?? `${me.name}, a guest`, href: undefined, run: () => go("/settings") },
    { label: "Docs", icon: "text", run: () => go("/docs") },
    me?.admin && { label: "Reports", icon: "flag", run: () => go("/admin") },
    "-", ...(["auto", "light", "dark"] as const).map((t) => ({ label: { auto: "Match my system", light: "Light", dark: "Dark" }[t], icon: { auto: "eye", light: "sun", dark: "moon" }[t], on: theme() === t, run: () => { theme(t); setMe(me && { ...me }); } })),
    me && !me.guest && "-", me && !me.guest && { label: "Sign out", icon: "back", run: async () => { await api("/logout", {}); location.href = "/"; } },
  ]} /></span>}</AppContext.Consumer>;
}
