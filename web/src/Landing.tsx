import { useState } from "react";
import { shot, useLoad } from "./api.ts";
import { AccountMenu } from "./App.tsx";
import { ConnectBox } from "./Account.tsx";
import { Command, Icon, Link, Mark, useApp } from "./ui.tsx";

interface Piece { id?: string; slug?: string; title: string; kind: string; thumb: string | null; phone: string | null; owner?: string }
/** Pictures that ship with the app, for a server nobody has published to yet. */
const STILL: Piece[] = [["potluck", "app"], ["queue", "explainer"], ["daylight", "explainer"], ["supper", "poster"], ["harbour", "game"]].map(([title, kind]) => ({ title, kind, thumb: null, phone: null }));
const pic = (p: Piece, wide: boolean) => (wide ? shot(p.thumb) : shot(p.phone ?? p.thumb)) ?? `/showcase/${p.title}${wide ? "" : ".phone"}.jpg`;

export function Landing({ inside }: { inside?: boolean }) {
  const { config } = useApp(), seen = useLoad<{ pages: Piece[] }>("/explore").data?.pages, order = ["potluck", "queue", "daylight", "supper", "harbour"];
  const listed = seen && order.map((s) => seen.find((p) => p.slug === s)).filter(Boolean) as Piece[] | undefined;
  const five = listed?.length === 5 ? listed : seen && seen.length >= 5 ? seen.slice(0, 5) : STILL, room = seen?.find((p) => p.slug === "potluck");
  return <div className="landing">
    <div className="wall">
      {!inside && <header className="lbar"><Link to="/" className="logo"><Mark size={30} /><b>Artifactor</b></Link><nav aria-label="Main"><Link to="/explore">Explore</Link><Link to="/docs">Docs</Link><a href="#host">Self-host</a></nav><AccountMenu /></header>}
      <section className="hero"><h1>A proper place for what your agent makes</h1>
        <div className="say"><p>Artifactor publishes the pages, slides and small apps that Claude, Codex or Cursor build for you. It checks each one in a real browser, keeps it in your brand, and gives you a link to send.</p><p><a className="btn solid" href="#connect">Connect your agent</a> <Link className="btn line" to="/explore">Look around</Link></p></div></section>
      <ul className="arcade">{five.map((p, i) => { const wide = i === 2, inner = <><span className="niche"><img src={pic(p, wide)} alt="" /></span><span className="base"><b>{p.id ? p.title : ""}</b></span></>; return <li key={i} className={wide ? "wide" : ""}>{p.id ? <Link to={`/a/${p.slug ?? p.id}`} aria-label={p.title}>{inner}</Link> : <span>{inner}</span>}</li>; })}</ul>
    </div>
    <section className="band split" id="proof"><div><h2>It looks before you do</h2><p>Publishing answers the agent with pictures at three sizes and a list of measured faults. It fixes them, then hands you the link.</p>
        <ul className="report"><li><Icon name="warn" size={18} /><span>Text is hard to read: 1.6:1, and 4.5:1 is needed<small>p.lede</small></span></li><li><Icon name="warn" size={18} /><span>The page is 582px wider than a phone, so it scrolls sideways<small>table.prices</small></span></li><li><Icon name="warn" size={18} /><span>A picture didn't load: images.example.com is blocked<small>img.hero</small></span></li></ul></div>
      <BeforeAfter /></section>
    <section className="band split flip"><BrandSwap /><div><h2>Your brand comes along</h2><p>Give a web address and Artifactor reads the colours, type and shape from the real page. Agents design inside them. Change the brand later and every page follows, with no rewriting.</p><p><Link to="/brands" className="btn line">Make a brand</Link></p></div></section>
    <section className="band"><div className="lede2"><h2>Pages that remember, together</h2><p>A page can keep shared data, show who's here, take uploads and ask a model, and nobody has to set up a backend. {room ? "This one is live. Add a dish, and everyone looking sees it." : "Sign-up sheets, votes, whiteboards and small tools work from one HTML file."}</p></div>
      {room ? <iframe className="demo" title="A live potluck sign-up" src={`/embed/${room.slug ?? room.id}`} loading="lazy" /> : <img className="demo" src="/showcase/potluck.jpg" alt="A potluck sign-up page with dishes people are bringing" />}</section>
    <section className="band split" id="connect"><div><h2>Works with the agent you have</h2><p>One command, then ask for a page the way you always would. Pages written for Claude artifacts run here as they are.</p></div><ConnectBox /></section>
    <section className="band ground" id="host"><div className="lede2"><h2>Yours to run</h2><p>One program and a folder of files. Put it on any machine with Docker, or on Cloudflare if you'd rather not have a machine.</p></div>
      <div className="hosts"><div><h3>Your own server</h3><Command text="docker compose up -d" /><p>SQLite and plain files on disk, so a backup is a copy of one folder. A machine with 1 GB of memory is enough, browser included.</p></div><div><h3>Cloudflare</h3><Command text="npm run deploy:cloudflare" /><p>Workers, D1, R2 and a Durable Object for each live page. It costs $5 a month to begin with, and sleeps when nobody is there.</p></div></div></section>
    <footer className="foot"><span className="logo"><Mark size={24} /><b>Artifactor</b></span><span>Free software under the AGPL</span><nav><Link to="/docs">Docs</Link><a href="/llms.txt">For agents</a>{config.source && <a href={config.source}>Source</a>}</nav></footer>
  </div>;
}
function BeforeAfter() {
  const [x, set] = useState(52);
  return <figure className="ba"><div><img src="/showcase/after.jpg" alt="The page after the agent fixed what the proof found" /><img src="/showcase/before.jpg" alt="The agent's first draft, with pale text and a missing picture" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }} /><i style={{ left: `${x}%` }} /><input type="range" aria-label="Slide between the first draft and the fixed page" min={0} max={100} value={x} onChange={(e) => set(Number(e.target.value))} /></div><figcaption><span>First draft</span><span>After its own proof</span></figcaption></figure>;
}
function BrandSwap() {
  const names = ["Harbour Bakery", "Northline Rail", "Studio Oda"], [i, set] = useState(0);
  return <figure className="swap"><div>{names.map((n, k) => <img key={n} src={`/showcase/brand${k + 1}.jpg`} alt={`The same page in the ${n} brand`} className={k === i ? "on" : ""} aria-hidden={k !== i} />)}</div><figcaption className="seg" role="tablist">{names.map((n, k) => <button role="tab" aria-selected={k === i} key={n} onClick={() => set(k)}>{n}</button>)}</figcaption></figure>;
}
