import { marked } from "marked";
import { useEffect, useMemo, useState } from "react";
import { ago, api, go, shot, useLoad, type Me, type PageInfo } from "./api.ts";
import { Shelf } from "./Library.tsx";
import { Button, Command, Empty, Field, Icon, Link, Mark, useApp, useDo } from "./ui.tsx";

const safe = (n: string) => (/^\/(?!\/)[^\\]*$/.test(n) ? n : "/");
export function SignIn({ next }: { next: string }) {
  const { setMe, me, config } = useApp(), [email, setEmail] = useState(""), [code, setCode] = useState(""), [sent, setSent] = useState<{ sent: boolean; code?: string } | null>(null), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const act = async (f: () => Promise<void>) => { setBusy(true); setErr(""); try { await f(); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const send = () => act(async () => setSent(await api("/login", { email })));
  const verify = (c = code) => act(async () => { const r = await api<{ user: Me }>("/login/verify", { email, code: c }); setMe(r.user); const to = safe(next); /^\/authorize/.test(to) ? (location.href = to) : go(to, true); });
  return <div className="closed"><Link to="/" className="corner"><Mark size={30} /><b>Artifactor</b></Link><div className="door">
    {!sent ? <form onSubmit={(e) => { e.preventDefault(); send(); }}><h1>{me?.guest ? "Keep your pages" : "Sign in"}</h1><p>{me?.guest ? "Add your email and everything you've made here moves to your account." : config.signups === "open" ? "We'll email you a code. New here? The same code makes your account." : "We'll email you a code. New accounts are by invitation on this server."}</p><Field label="Email" error={err}>{(id) => <input id={id} type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}</Field><Button look="solid" type="submit" busy={busy}>Email me a code</Button></form>
      : <form onSubmit={(e) => { e.preventDefault(); verify(); }}><h1>{sent.sent ? "Check your email" : "Enter the code"}</h1><p>{sent.sent ? `The code went to ${email}.` : sent.code ? "This server doesn't send mail yet, so the code is below." : "This server doesn't send mail yet. Whoever runs it can read the code in its log."} It works for 15 minutes.</p><Field label="Code" error={err} hint={sent.code ? `Your code is ${sent.code}` : undefined}>{(id) => <input id={id} className="code6" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6} value={code} onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); setCode(v); if (v.length === 6) verify(v); }} />}</Field><Button look="solid" type="submit" busy={busy} disabled={code.length < 6}>Continue</Button><button type="button" className="linkish" onClick={() => { setSent(null); setCode(""); }}>Use another address</button></form>}
  </div></div>;
}

export function ConnectBox() {
  const { config } = useApp(), [tab, set] = useState("claude"), mcp = `${config.url}/mcp`;
  const T: Record<string, [string, React.ReactNode]> = {
    claude: ["Claude Code", <><Command text={`claude mcp add --transport http artifactor ${mcp}`} /><p>Then type <code>/mcp</code> and choose Artifactor to approve it in your browser.</p></>],
    codex: ["Codex", <><Command text={`codex mcp add artifactor --url ${mcp}`} /><Command text="codex mcp login artifactor" /></>],
    cursor: ["Cursor, VS Code", <><p>Add this to your MCP settings:</p><Command text={JSON.stringify({ mcpServers: { artifactor: { url: mcp } } })} /></>],
    chat: ["Claude, ChatGPT", <><p>In the app's connector settings, add a custom connector with this address{/localhost|127\./.test(config.url) ? ". It has to be reachable from the internet, so a local server won't do" : ""}:</p><Command text={mcp} /></>],
    sh: ["Anything with a shell", <><Command text={`curl -s ${config.url}/cli.mjs -o artifactor.mjs && node artifactor.mjs publish page.html`} /><p>{config.anonymous ? "No account needed: the page lasts a day, and comes with a link that keeps it." : "This server asks for a token first. Make one in Settings."}</p></>],
  };
  return <div className="connect"><div className="tabs" role="tablist">{Object.entries(T).map(([k, [l]]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => set(k)}>{l}</button>)}</div><div role="tabpanel" className="how">{T[tab][1]}</div></div>;
}
export function Connect() {
  return <div className="wrap narrow"><h1 className="h">Connect your agent</h1><p className="lead">Once connected, ask for a page the way you always would. The agent gets a guide to designing it, your brand, and pictures of how it came out.</p><ConnectBox />
    <h2>What it can do</h2><dl className="can">{[["start", "Gets the design guide for the kind of page, plus your brand or three directions to choose from"], ["publish, edit", "Puts a page up, or changes part of it. Both answer with pictures and measured faults"], ["look", "Clicks, types and scrolls through the page, and reports what happened"], ["feedback", "Reads comments people left on the page, answers them, marks them done"], ["data", "Reads and writes what the page stores"], ["share, history, export", "Who can open it, older versions, and PDF, PowerPoint, picture or plain HTML"], ["brand", "Learns your colours, type and rules from a website or a tokens file"]].map(([a, b]) => <div key={a}><dt><code>{a}</code></dt><dd>{b}</dd></div>)}</dl></div>;
}

export function Settings() {
  const { me, setMe, config, ask } = useApp(), [name, setName] = useState(me?.name ?? ""), [key, setKey] = useState(""), [busy, run] = useDo(), [sure, setSure] = useState("");
  const tokens = useLoad<{ tokens: { id: string; name: string; kind: string; scope: string; made: number; used: number | null; ends: number | null }[] }>(me ? "/tokens" : null), secrets = useLoad<{ secrets: { name: string; host: string }[] }>(me ? "/secrets" : null);
  const [tname, setTname] = useState(""), [read, setRead] = useState(false), [made, setMade] = useState(""), [sec, setSec] = useState({ name: "", host: "", value: "" });
  useEffect(() => { if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); }, []);
  if (!me) return <div className="wrap narrow"><Empty title="You're not signed in"><Link className="btn solid" to="/signin?next=/settings">Sign in</Link></Empty></div>;
  const patch = (b: any, done: string) => run(async () => setMe((await api<{ user: Me }>("/me", b, "PATCH")).user), done);
  return <div className="wrap narrow settings"><h1 className="h">Settings</h1>
    {me.guest && <div className="notice"><p>You're a guest in this browser. Clear your cookies and these pages are gone.</p><Link className="btn solid" to="/signin?next=/settings">Add your email</Link></div>}
    <section><h2>You</h2><form className="inline" onSubmit={(e) => { e.preventDefault(); patch({ name }, "Saved"); }}><Field label="Name" hint="Shown on comments and pages you share.">{(id) => <input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field><Button type="submit" disabled={!name.trim() || name === me.name} busy={busy}>Save</Button></form>{me.email && <p className="quiet">Signed in as {me.email}</p>}</section>
    <section id="key"><h2>Model key</h2><p>{config.model ? "This server has its own key, so Studio and pages that ask a model work already. Add yours to use your own account instead." : "Studio, and pages that ask a model, use an Anthropic API key. It's stored encrypted and never reaches a page."}</p>{me.hasKey ? <div className="row"><span className="ok"><Icon name="check" size={18} />Your key is saved</span><Button small onClick={() => patch({ key: "" }, "Key removed")}>Remove</Button></div> : <form className="inline" onSubmit={(e) => { e.preventDefault(); patch({ key }, "Key saved").then(() => setKey("")); }}><Field label="Anthropic API key">{(id) => <input id={id} type="password" autoComplete="off" placeholder="sk-ant-…" value={key} onChange={(e) => setKey(e.target.value)} />}</Field><Button type="submit" disabled={!key} busy={busy}>Save</Button></form>}</section>
    <section id="agents"><h2>Agents and tokens</h2><p>Agents you connected, and tokens for scripts. <Link to="/connect">Connect another</Link></p>
      <ul className="rows">{tokens.data?.tokens.map((t) => <li key={t.id}><span><b>{t.name}</b><small>{t.kind === "oauth" ? "Connected agent" : "Token"}, {t.scope === "read" ? "can read" : "can read and write"}. {t.used ? `Used ${ago(t.used)}` : "Never used"}</small></span><Button small onClick={async () => { if (await ask(`Disconnect ${t.name}?`, "It stops working at once.", "Disconnect", true)) run(async () => { await api(`/tokens/${t.id}`, undefined, "DELETE"); tokens.reload(); }); }}>Disconnect</Button></li>)}</ul>
      {made ? <div className="notice"><p>Copy it now; it isn't shown again.</p><Command text={made} /><Button small onClick={() => setMade("")}>Done</Button></div> : <form className="inline" onSubmit={(e) => { e.preventDefault(); run(async () => { setMade((await api<{ token: string }>("/tokens", { name: tname, scope: read ? "read" : "write" })).token); setTname(""); tokens.reload(); }); }}><Field label="New token for">{(id) => <input id={id} placeholder="Deploy script" value={tname} onChange={(e) => setTname(e.target.value)} />}</Field><select aria-label="What it can do" value={read ? "read" : "write"} onChange={(e) => setRead(e.target.value === "read")}><option value="write">Read and write</option><option value="read">Read only</option></select><Button type="submit" disabled={!tname.trim()}>Make token</Button></form>}</section>
    <section id="secrets"><h2>Secrets for pages</h2><p>Keys your pages use to call other services. A page names the secret; the server adds it, and only sends it to the host you give here.</p>
      <ul className="rows">{secrets.data?.secrets.map((s) => <li key={s.name}><span><code>{s.name}</code><small>only to {s.host}</small></span><Button small onClick={() => run(async () => { await api(`/secrets/${s.name}`, undefined, "DELETE"); secrets.reload(); }, "Removed")}>Remove</Button></li>)}</ul>
      <form className="inline three" onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/secrets/${sec.name}`, { host: sec.host, value: sec.value }, "PUT"); setSec({ name: "", host: "", value: "" }); secrets.reload(); }, "Saved"); }}><Field label="Name">{(id) => <input id={id} placeholder="WEATHER_KEY" value={sec.name} onChange={(e) => setSec({ ...sec, name: e.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, "_") })} />}</Field><Field label="Host">{(id) => <input id={id} placeholder="api.example.com" value={sec.host} onChange={(e) => setSec({ ...sec, host: e.target.value })} />}</Field><Field label="Value">{(id) => <input id={id} type="password" autoComplete="off" value={sec.value} onChange={(e) => setSec({ ...sec, value: e.target.value })} />}</Field><Button type="submit" disabled={!sec.name || !sec.host || !sec.value}>Save</Button></form></section>
    <section><h2>Delete everything</h2><p>Removes your account, pages, data, brands and tokens for good.</p><form className="inline" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/me/delete", { confirm: sure }); location.href = "/"; }); }}><Field label={`Type ${me.email ?? me.name} to confirm`}>{(id) => <input id={id} value={sure} autoComplete="off" onChange={(e) => setSure(e.target.value)} />}</Field><Button type="submit" look="solid" className="danger" disabled={sure !== (me.email ?? me.name)}>Delete everything</Button></form></section>
  </div>;
}

export function Claim({ token }: { token: string }) {
  const { me, setMe } = useApp(), { data, error } = useLoad<{ pages: PageInfo[] }>(`/claim/${token}`), [busy, run] = useDo();
  if (error) return <div className="closed"><div className="door"><h1>Nothing to claim</h1><p>{error.message}</p><Link className="btn solid" to="/">Go home</Link></div></div>;
  if (!data) return null;
  const p = data.pages[0];
  return <div className="closed"><div className="door big">{p.thumb && <img src={shot(p.thumb)} alt="" />}<h1>{data.pages.length > 1 ? `Keep these ${data.pages.length} pages?` : "Keep this page?"}</h1><p>{data.pages.map((x) => x.title).join(", ")}. Your agent published {data.pages.length > 1 ? "them" : "it"} without an account, so {data.pages.length > 1 ? "they disappear" : "it disappears"} in {Math.max(1, Math.round((p.ends! - Date.now()) / 3600_000))} hours unless you keep {data.pages.length > 1 ? "them" : "it"}.</p>
    <Button look="solid" busy={busy} onClick={() => run(async () => { const r = await api<{ id: string }>(`/claim/${token}`, {}); setMe((await api<{ user: Me }>("/me")).user); go(`/a/${r.id}`, true); })}>Keep {data.pages.length > 1 ? "them" : "it"}</Button>{!me?.email && <p className="quiet">You can add an email afterwards, so {data.pages.length > 1 ? "they're" : "it's"} yours on any device.</p>}</div></div>;
}

export function Explore() {
  const [kind, setKind] = useState(""), { data } = useLoad<{ pages: any[] }>(`/explore${kind ? `?kind=${kind}` : ""}`), all = useLoad<{ pages: any[] }>("/explore"), kinds = useMemo(() => [...new Set(all.data?.pages.map((p) => p.kind) ?? [])], [all.data]);
  const NAME: Record<string, string> = { page: "Pages", deck: "Slides", dashboard: "Dashboards", doc: "Documents", app: "Apps", board: "Whiteboards", sheet: "Spreadsheets", explainer: "Explainers", game: "Games", poster: "Posters", site: "Websites" };
  return <div className="wrap"><h1 className="h">Explore</h1>{kinds.length > 1 && <div className="bar"><div className="tabs" role="tablist"><button role="tab" aria-selected={!kind} onClick={() => setKind("")}>All</button>{kinds.map((k) => <button role="tab" key={k} aria-selected={kind === k} onClick={() => setKind(k)}>{NAME[k] ?? k}</button>)}</div></div>}{data && (data.pages.length ? <Shelf pages={data.pages} publicly /> : <Empty title="Nothing listed yet">Make a page public, then turn on “List in Explore” in its Share settings.</Empty>)}</div>;
}

export function Docs() {
  const [md, set] = useState("");
  useEffect(() => { fetch("/craft/platform.md").then((r) => r.text()).then(set); }, []);
  // Our own file from our own server; nothing a person typed reaches this.
  return <div className="wrap narrow"><article className="prose" dangerouslySetInnerHTML={{ __html: marked.parse(md, { async: false }) }} /><p className="quiet">This is the same text agents get. <a href="/llms.txt">The HTTP API is described in llms.txt</a>.</p></div>;
}

export function Admin() {
  const { data, reload, error } = useLoad<{ reports: any[] }>("/admin/reports"), [, run] = useDo();
  if (error) return <div className="wrap narrow"><Empty title="Only this server's admin can see reports" /></div>;
  return <div className="wrap narrow"><h1 className="h">Reports</h1>{data?.reports.length ? <ul className="rows">{data.reports.map((r) => <li key={r.id}><span><Link to={`/a/${r.page_id}`}><b>{r.title}</b></Link><small>{r.reason || "No reason given"}. {r.owner_email ?? "A guest"}, {ago(r.made)}</small></span><Button small onClick={() => run(async () => { await api(`/admin/pages/${r.page_id}`, {}); reload(); }, "Closed")}>It's fine</Button><Button small look="solid" className="danger" onClick={() => run(async () => { await api(`/admin/pages/${r.page_id}`, { hold: true, reason: r.reason }); reload(); }, "Taken down")}>Take down</Button></li>)}</ul> : data && <Empty title="No open reports" />}</div>;
}
