import { useState } from "react";
import { api, useLoad, type Brand, type Opened, type PageInfo } from "./api.ts";
import { Button, Copy, Dialog, Field, Icon, Link, Switch, useApp, useDo } from "./ui.tsx";

const ROLES = [["viewer", "Can view"], ["commenter", "Can comment"], ["contributor", "Can add to it"], ["editor", "Can edit"]] as const;
const Role = ({ value, set, label }: { value: string; set: (v: string) => void; label: string }) => <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>{ROLES.map(([v, l]) => <option value={v} key={v}>{l}</option>)}</select>;

export function Share({ info, onClose, onChange }: { info: Opened; onClose: () => void; onChange: () => void }) {
  const { me } = useApp(), { data, set } = useLoad<{ grants: { email: string; role: string }[]; audience: string; page: PageInfo }>(`/pages/${info.page.id}/share`);
  const [email, setEmail] = useState(""), [role, setRole] = useState("viewer"), [more, setMore] = useState(false), [slug, setSlug] = useState(info.page.slug ?? ""), [pw, setPw] = useState(""), [busy, run] = useDo();
  const p = data?.page ?? info.page;
  const save = (b: any, done?: string) => run(async () => { const r = await api(`/pages/${info.page.id}/share`, b); set(r); onChange(); return r; }, done);
  const add = async () => { if (await save({ invite: [{ email, role }] }, `Shared with ${email}`)) setEmail(""); };
  const WHO = [["private", "lock", "Only people below", "Nobody else can open it."], ["link", "link", "Anyone with the link", "No account needed. Search engines don't see it."], ["public", "globe", "Public", "Anyone, and search engines may list it."]] as const;
  return <Dialog title="Share" onClose={onClose} foot={<><span className="quiet">{data?.audience}</span><Copy text={p.url} label="Copy link" look="solid" /></>}>
    <fieldset className="who"><legend className="sr">Who can open it</legend>{WHO.map(([v, icon, t, d]) => <label key={v} className={p.visibility === v ? "on" : ""}><input type="radio" name="vis" checked={p.visibility === v} onChange={() => save({ visibility: v })} /><Icon name={icon} /><span><b>{t}</b><small>{d}</small></span>{p.visibility === v && v !== "private" && <Role label="People with the link" value={p.link_role} set={(r) => save({ role: r })} />}</label>)}</fieldset>
    <form className="invite" onSubmit={(e) => { e.preventDefault(); add(); }}><input aria-label="Email address" placeholder="name@company.com, or *@company.com" value={email} onChange={(e) => setEmail(e.target.value)} /><Role label="What they can do" value={role} set={setRole} /><Button type="submit" busy={busy} disabled={!email.includes("@")}>Add</Button></form>
    {!!data?.grants.length && <ul className="rows grants">{data.grants.map((g) => <li key={g.email}><span>{g.email.startsWith("*@") ? `Everyone at ${g.email.slice(2)}` : g.email}</span><Role label={`${g.email} can`} value={g.role} set={(r) => save({ invite: [{ email: g.email, role: r }] })} /><Button small look="bare" icon="close" aria-label={`Remove ${g.email}`} onClick={() => save({ remove: [g.email] })} /></li>)}</ul>}
    <button className="linkish" onClick={() => setMore(!more)} aria-expanded={more}>{more ? "Fewer options" : "Address, password, end date, embed"}</button>
    {more && <div className="moreopts">
      <Field label="Address" hint={me?.guest ? <Link to="/signin">Sign in to choose one</Link> : "Lowercase letters, numbers and dashes."}>{(id) => <div className="row"><span className="pre">/a/</span><input id={id} value={slug} placeholder={p.id} disabled={me?.guest} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-"))} /><Button disabled={slug === (p.slug ?? "") || me?.guest} onClick={() => save({ slug: slug || null }, "Address changed")}>Save</Button></div>}</Field>
      <Field label="Password" hint={p.locked ? "People with the link are asked for it." : "Asked of people who only have the link."}>{(id) => <div className="row"><input id={id} type="text" autoComplete="off" value={pw} placeholder={p.locked ? "Set. Type to change it" : "None"} onChange={(e) => setPw(e.target.value)} /><Button disabled={!pw && !p.locked} onClick={() => save({ password: pw || null }, pw ? "Password set" : "Password removed").then(() => setPw(""))}>{pw || !p.locked ? "Set" : "Remove"}</Button></div>}</Field>
      <Field label="Link stops working on">{(id) => <input id={id} type="date" min={new Date().toISOString().slice(0, 10)} value={p.share_ends ? new Date(p.share_ends).toISOString().slice(0, 10) : ""} onChange={(e) => save({ until: e.target.value ? Date.parse(`${e.target.value}T23:59:59Z`) : null })} />}</Field>
      <div className="toggle"><span><b>Hold everyone else at version {p.pinned ?? p.live}</b><small>You keep working; they see the change when you let go.</small></span><Switch label="Hold at this version" on={!!p.pinned} set={(v) => save({ pin: v ? p.live : null })} /></div>
      {p.visibility === "public" && <div className="toggle"><span><b>List in Explore</b><small>On this server's public page.</small></span><Switch label="List in Explore" on={p.listed} disabled={me?.guest} set={(v) => save({ listed: v })} /></div>}
      {p.visibility !== "private" && <Field label="Embed">{(id) => <div className="row"><input id={id} readOnly value={`<iframe src="${p.url.replace("/a/", "/embed/")}" width="100%" height="600" style="border:0" allow="fullscreen"></iframe>`} onFocus={(e) => e.target.select()} /><Copy text={`<iframe src="${p.url.replace("/a/", "/embed/")}" width="100%" height="600" style="border:0" allow="fullscreen"></iframe>`} label="" /></div>}</Field>}
    </div>}
  </Dialog>;
}

/** Which brand the page wears. A change shows behind the dialog at once, and in every open window. */
export function Dress({ info, onClose, onChange }: { info: Opened; onClose: () => void; onChange: () => void }) {
  const { data, reload } = useLoad<{ brands: Brand[] }>("/brands"), [url, setUrl] = useState(""), [busy, run] = useDo(), now = info.brand?.id ?? null;
  const wear = (id: string | null, name?: string) => run(async () => { await api(`/pages/${info.page.id}`, { brand: id }, "PATCH"); onChange(); }, id ? `Now in ${name}` : "Back to its own colours");
  const read = () => run(async () => { const r = await api<{ brand: Brand }>("/brands", { url }); setUrl(""); reload(); await api(`/pages/${info.page.id}`, { brand: r.brand.id }, "PATCH"); onChange(); }, "Read the site. The page wears it now");
  return <Dialog title="Brand" onClose={onClose} foot={<><span className="quiet">{info.brand ? <>Changes to {info.brand.name} reach this page by themselves.</> : "This page uses its own colours and type."}</span><Button look="solid" onClick={onClose}>Done</Button></>}>
    <ul className="dress">{(data?.brands ?? []).map((b) => { const p = b.palettes.light; return <li key={b.id}><button aria-pressed={now === b.id} disabled={busy} onClick={() => wear(b.id, b.name)}><span className="look" style={{ background: p.bg, color: p.ink }} aria-hidden="true"><b style={{ fontWeight: b.spec.shape?.weight, textTransform: b.spec.shape?.caps ? "uppercase" : undefined }}>Aa</b><i style={{ background: p.accent, borderRadius: Math.min(9, b.spec.shape?.button ?? 8) }} /><u>{["accent", "accent-2", "c2", "c3", "ink"].map((k) => <s key={k} style={{ background: p[k] }} />)}</u></span><span>{b.name}</span></button></li>; })}
      <li><button aria-pressed={!now} disabled={busy} onClick={() => wear(null)}><span className="look none" aria-hidden="true" /><span>No brand</span></button></li></ul>
    <form className="invite" onSubmit={(e) => { e.preventDefault(); if (url.trim()) read(); }}><input aria-label="Website to read a brand from" placeholder="Or read one from a website: example.com" value={url} onChange={(e) => setUrl(e.target.value)} /><Button type="submit" busy={busy && !!url} disabled={!url.trim()}>{busy && url ? "Reading" : "Read it"}</Button></form>
    <p className="hint"><Link to="/brands">Edit brands</Link></p>
  </Dialog>;
}

export function Export({ info, onClose }: { info: Opened; onClose: () => void }) {
  const [busy, setBusy] = useState<string | null>(null), { toast } = useApp();
  const list = [["html", "One HTML file", "Works offline, with its data and fonts inside"], ["pdf", "PDF", info.page.kind === "deck" ? "One slide per page" : "Laid out for A4"], ...(info.page.kind === "deck" ? [["pptx", "PowerPoint", "Text stays editable"]] : []), ["png", "Picture", "The whole page, sharp"], ["md", "Markdown", "Just the words"], ...(info.can.edit ? [["zip", "Source", "Every file as published"], ...(info.version.db ? [["json", "Data", "Everything people entered"]] : [])] : [])];
  const get = async (f: string) => { setBusy(f); try { const r = await fetch(`/api/pages/${info.page.id}/export/${f}`); if (!r.ok) throw new Error((await r.json()).error.message); const a = document.createElement("a"); a.href = URL.createObjectURL(await r.blob()); a.download = decodeURIComponent(r.headers.get("content-disposition")?.split("''")[1] ?? `page.${f}`); a.click(); onClose(); } catch (e) { toast((e as Error).message, { bad: true }); } finally { setBusy(null); } };
  return <Dialog title="Export" onClose={onClose}><ul className="exports">{list.map(([f, t, d]) => <li key={f}><button disabled={!!busy} onClick={() => get(f)}><b>{t}</b><small>{d}</small>{busy === f ? <span className="spin" /> : <Icon name="down2" />}</button></li>)}</ul></Dialog>;
}
