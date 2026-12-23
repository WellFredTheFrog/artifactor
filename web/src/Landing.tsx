import { useEffect, useRef, useState } from "react";
import { useLoad } from "./api.ts";
import { AccountMenu } from "./App.tsx";
import { ConnectBox } from "./Account.tsx";
import { Command, Link, Mark, useApp } from "./ui.tsx";
import "./landing.css";

const pic = (n: string) => `/tour/${n}.webp`, NAMES = ["Claude", "GPT", "Gemini", "Grok", "Mistral", "Llama", "Qwen", "Whatever comes next"];
/** What stands in the four side arches: each arch swaps between its two. */
const PHONES = [["/tour/h3.webp", "/tour/chores.webp"], ["/tour/budget.webp", "/showcase/potluck.phone.jpg"], ["/showcase/queue.phone.jpg", "/tour/menu.webp"], ["/tour/handbook.webp", "/showcase/cabin.phone.jpg"]];
const PARADE = ["plants", "h3-wide", "quarter", "menu-wide", "cv", "lisbon", "/showcase/daylight.jpg", "/showcase/supper.jpg", "/showcase/harbour.jpg", "lunch"];
const SLIDES = [0, 1, 4, 5, 6, 9], BRANDS = [["Harbour Bakery", "#0f5c4a", "#fff"], ["Northline Rail", "#ffd400", "#10151c"], ["Studio Oda", "#e6007e", "#fff"]];

const clamp = (x: number) => Math.min(1, Math.max(0, x)), ease = (x: number) => x * x * (3 - 2 * x), quiet = () => matchMedia("(prefers-reduced-motion:reduce)").matches;

/**
 * One loop drives every scene. A [data-scene] gets --p, how far its pinned stretch has been scrolled (0 to 1).
 * A [data-panel] gets --e as it slides up over the one before, and --d while it holds the screen.
 */
function useScroll(root: React.RefObject<HTMLDivElement | null>, still: boolean, tall: boolean) {
  useEffect(() => {
    const el = root.current;
    if (!el || still) return;
    const scenes = [...el.querySelectorAll<HTMLElement>("[data-scene]")].map((e) => ({ e, p: -1, name: e.dataset.scene! })), panels = [...el.querySelectorAll<HTMLElement>("[data-mark]")].map((m) => ({ m, e: m.nextElementSibling as HTMLElement, hold: Number(m.dataset.mark), v: -1, d: -1 }));
    let raf = 0, last = scrollY, swing = 0, speed = 0;
    const poster = el.querySelector<HTMLElement>(".poster");
    const frame = () => {
      raf = 0;
      const vh = innerHeight, moved = scrollY - last; last = scrollY;
      let busy = false;
      for (const s of scenes) {
        const r = s.e.getBoundingClientRect(), to = clamp(-r.top / Math.max(1, r.height - vh));
        // Off screen, it goes straight to where it belongs. On screen, it glides there.
        const p = s.p < 0 || r.top > vh || r.bottom < 0 || Math.abs(to - s.p) < 0.0004 ? to : s.p + (to - s.p) * 0.22;
        if (p !== to) busy = true;
        if (p === s.p) continue;
        s.p = p; s.e.style.setProperty("--p", p.toFixed(4));
        if (s.name === "door") door(s.e, p);
        if (s.name === "wheel") { const x = clamp((p - 0.05) / 0.78) * (NAMES.length - 1), n = Math.floor(x); s.e.style.setProperty("--t", (n + ease(clamp((x - n - 0.2) / 0.6))).toFixed(4)); }
      }
      for (const s of panels) {
        const top = s.m.getBoundingClientRect().top, v = clamp(1 - top / vh), d = clamp(-top / (vh * Math.max(0.01, s.hold)));
        if (v !== s.v) { s.v = v; s.e.style.setProperty("--e", v.toFixed(4)); s.e.classList.toggle("up", v > 0.55); }
        if (d !== s.d) { s.d = d; s.e.style.setProperty("--d", d.toFixed(4)); }
      }
      // The poster hangs from its top edge, so scrolling sets it swinging.
      speed += Math.max(-1, Math.min(1, moved / 60)) * 0.35 - swing * 0.018; speed *= 0.955; swing = Math.max(-11, Math.min(11, swing + speed));
      if (Math.abs(speed) + Math.abs(swing) > 0.02) { poster?.style.setProperty("--swing", `${swing.toFixed(3)}deg`); busy = true; }
      if (busy) ask();
    };
    const ask = () => { raf ||= requestAnimationFrame(frame); }, sized = () => { el.style.setProperty("--top", `${document.querySelector<HTMLElement>("header.top")?.offsetHeight ?? 0}px`); for (const s of scenes) s.p = -1; ask(); };
    sized(); addEventListener("scroll", ask, { passive: true }); addEventListener("resize", sized);
    // The arch settles once the headline's font is in.
    const arch = new ResizeObserver(sized); for (const a of el.querySelectorAll(".mainarch")) arch.observe(a);
    const films = new IntersectionObserver((all) => { for (const { target, isIntersecting } of all) { const v = target as HTMLVideoElement; if (isIntersecting) void v.play().catch(() => {}); else v.pause(); } }, { rootMargin: "20%" });
    for (const v of el.querySelectorAll("video")) films.observe(v);
    return () => { cancelAnimationFrame(raf); removeEventListener("scroll", ask); removeEventListener("resize", sized); arch.disconnect(); films.disconnect(); };
  }, [still, tall]);
}

/** Walk through the middle arch: the wall grows past the edges of the screen while the page inside grows to fill it. */
function door(scene: HTMLElement, p: number) {
  const pin = scene.querySelector<HTMLElement>(".hold")!, wall = scene.querySelector<HTMLElement>(".front")!, arch = scene.querySelector<HTMLElement>(".mainarch")!, page = scene.querySelector<HTMLElement>(".inpage")!;
  const W = pin.clientWidth, H = pin.clientHeight, aw = arch.offsetWidth, ah = arch.offsetHeight, x = arch.offsetLeft + aw / 2, top = arch.offsetTop, floor = top + ah * 0.955, rise = aw / 2;
  // The biggest page that stands in the arch without its corners touching the curve.
  let w = aw * 0.86; const inside = () => { const h = w * (H / W), up = top + rise - (floor - h); return h < ah * 0.88 && (up <= 0 || Math.hypot(w / 2, up) < rise * 0.93); };
  while (w > aw * 0.2 && !inside()) w -= 2;
  // The page stands on the arch's floor the whole way, and the arch keeps just ahead of it until there's only page.
  const e = ease(clamp(p / 0.6)), s0 = w / W, s = s0 ** (1 - e), z = (1.1 / s0) ** e, k = (s - s0) / (1 - s0), cx = x + (W / 2 - x) * k, base = floor + (H - floor) * k;
  wall.style.transform = `translate(${cx - x}px,${base - floor}px) scale(${z})`; wall.style.transformOrigin = `${x}px ${floor}px`; wall.style.visibility = e > 0.995 ? "hidden" : "";
  const q = ease(clamp((p - 0.66) / 0.26));
  page.style.transform = `translate(${cx - (W * s) / 2}px,${base - H * s - q * H * 0.36}px) scale(${s})`;
  page.style.setProperty("--r", `${(1 - k) * 6 / s}px`); scene.style.setProperty("--q", q.toFixed(4));
}

const Say = ({ children, className = "" }: { children: string; className?: string }) => <blockquote className={`bubble ${className}`}><p>{children}</p></blockquote>;
/** Phones get a film of the page's own phone layout. */
const TALL = "(max-width:760px),(max-aspect-ratio:9/10)";
const Film = ({ name, poster, w, h, label, still }: { name: string; poster: string; w: number; h: number; label: string; still: boolean }) => still
  ? <img src={pic(poster)} width={w} height={h} alt={label} loading="lazy" />
  : <video src={`/film/${name}.mp4`} poster={pic(poster)} width={w} height={h} aria-label={label} muted loop playsInline preload="none" disablePictureInPicture />;

export function Landing({ inside }: { inside?: boolean }) {
  const { config } = useApp(), root = useRef<HTMLDivElement>(null), [still, setStill] = useState(quiet), [tall, setTall] = useState(() => matchMedia(TALL).matches), [past, setPast] = useState(false), [up, goUp] = useState(false), follow = past && up;
  const room = useLoad<{ pages: { id: string; slug?: string }[] }>("/explore").data?.pages.find((p) => p.slug === "potluck");
  useEffect(() => { const m = matchMedia("(prefers-reduced-motion:reduce)"), n = matchMedia(TALL), f = () => { setStill(m.matches); setTall(n.matches); }; for (const x of [m, n]) x.addEventListener("change", f); return () => { for (const x of [m, n]) x.removeEventListener("change", f); }; }, []);
  useScroll(root, still, tall);
  useEffect(() => {
    const on = new Set<Element>(), io = new IntersectionObserver((all) => { for (const x of all) x.isIntersecting ? on.add(x.target) : on.delete(x.target); setPast(!on.size); });
    for (const e of root.current!.querySelectorAll(".s-door,#connect,.s-close")) io.observe(e);
    let last = scrollY; const turned = () => { if (Math.abs(scrollY - last) < 12) return; goUp(scrollY < last); last = scrollY; }; addEventListener("scroll", turned, { passive: true });
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "instant" });
    return () => { io.disconnect(); removeEventListener("scroll", turned); };
  }, []);
  // Straight there: gliding past the whole page to reach a link's target is no fun.
  const jump = (e: React.MouseEvent) => { const id = (e.target as Element).closest?.('a[href^="#"]')?.getAttribute("href")?.slice(1), to = id && document.getElementById(id); if (!to) return; e.preventDefault(); to.scrollIntoView({ behavior: "instant" }); to.focus({ preventScroll: true }); history.replaceState(null, "", `#${id}`); };

  return <div className={`landing ${still ? "still" : ""} ${inside ? "inside" : ""}`} ref={root} onClick={jump}>
    <section className="s-door" data-scene="door"><div className="hold">
      <div className="front">
        {!inside && <header className="lbar"><Link to="/" className="logo"><Mark size={30} /><b>Artifactor</b></Link><nav aria-label="Main"><Link to="/explore">Explore</Link><Link to="/docs">Docs</Link><a href="#host">Self-host</a></nav><AccountMenu /></header>}
        <div className="pitch"><h1><span><i>Keep your pages.</i></span> <span><i>Choose any model.</i></span></h1>
          <div className="under"><p>Artifactor is a free, open-source, self-hosted alternative to Claude Artifacts. Your AI agent can publish anything from a pitch deck to a game, whatever model you use.</p><p className="acts"><a className="btn solid" href="#connect">Connect your agent</a><Link className="btn line" to="/explore">Browse public pages</Link></p></div></div>
        <div className="row-arches" aria-hidden="true">{PHONES.slice(0, 2).map((two, i) => <Niche key={i} two={two} i={i} />)}<div className="arch mainarch"><span className="ground2" />{still && <img src={pic("depot")} alt="" />}</div>{PHONES.slice(2).map((two, i) => <Niche key={i} two={two} i={i + 2} />)}</div>
        <div className="slab" />
      </div>
      <picture className="inpage"><source media="(max-aspect-ratio:3/4)" srcSet={pic("depot-phone")} /><source media="(min-aspect-ratio:17/10)" srcSet={pic("depot-wide")} /><img src={pic("depot")} alt="A website for a bouldering gym. The word DEPOT fills the screen as a climbing wall, with people climbing the letters." /></picture>
      <div className="reply"><Say>We're opening a small bouldering gym in an old tram depot in Leith this spring, called Depot. We need a website… We don't have a logo or anything yet. Make us look like somewhere you'd want to go.</Say><p className="punch">They're climbing the name of the gym.</p></div>
    </div></section>

    <section className="s-wheel" data-scene="wheel"><div className="hold">
      <div className="words"><h2>Bring your own agent</h2>
        <div className="wheel" role="img" aria-label={`${NAMES.slice(0, -1).join(", ")}, or whatever comes next`}><ul aria-hidden="true">{NAMES.map((n, i) => <li key={n} style={{ "--i": i, "--len": Math.max(6, n.length) } as React.CSSProperties}>{n}</li>)}</ul></div>
        <p>Your agent makes the page with the model you choose. Artifactor checks and publishes it on your server. Many pages made for Claude Artifacts run here unchanged.</p>
        <p className="leave">Leaving Artifactor too? Take the whole page as one HTML file that works offline, or take the source and the data.</p></div>
      <div className="arch same"><span className="ground2" /><img src={pic("invite")} width={720} height={1558} alt="An invitation to a seventieth birthday, drawn as a botanical plate of a tall pink allium" /></div>
      <div className="slab" />
    </div></section>

    <section className="s-asked"><h2>Here's what we asked for</h2><div><p>We invented the people and companies. These are the messages we sent in testing, cut for space, and the pages we got back, untouched.</p><p><a href="#together">Skip to one you can try</a></p></div></section>

    <div className="stack6">
      <i data-mark="0.35" /><article data-panel className="p-biscuit"><div className="sheet">
        <div className="hill" /><Say>Make my kids (6 and 9) a little game about our dog Biscuit stealing socks. They should be able to play it on my phone in the car.</Say>
        <div className="phones"><div className="phone back"><img src={pic("biscuit-start")} width={640} height={1248} alt="" loading="lazy" /></div><div className="phone"><Film still={still} name="biscuit" poster="biscuit-poster" w={640} h={1248} label="The game: a dog sneaks around a three-storey house taking socks while nobody is looking" /></div></div>
        <p className="aside">One finger is enough to commit the theft.</p></div></article><b style={{ height: "35vh" }} />

      <i data-mark="1.25" /><article data-panel className="p-deck"><div className="sheet">
        <Say>Can you make me a deck, 8 to 10 slides, to pitch our landlord on letting us take the empty unit next door? We're Marmalade Row, five bakeries.</Say>
        <div className="deal">{SLIDES.map((n, i) => <img key={n} src={pic(`deck${n}`)} width={1280} height={720} loading="lazy" style={{ "--i": i } as React.CSSProperties} alt={i === SLIDES.length - 1 ? "The deck's last slide: the bakery, and next to it the empty shop now open as a teaching kitchen" : ""} />)}</div>
        <p className="aside">The shopfront's in. Still waiting on the landlord.</p></div></article><b style={{ height: "125vh" }} />

      <i data-mark="0.35" /><article data-panel className="p-tides"><div className="sheet">
        <Film key={`t${tall}`} still={still} {...(tall ? { name: "tides-phone", poster: "tides-phone", w: 720, h: 952 } : { name: "tides", poster: "tides-poster", w: 1280, h: 800 })} label="A lesson on tides: the Earth turns under two bulges of water, and a line below draws the height of the sea" />
        <div className="col"><Say>I teach 11 year olds. Next week it's tides, and they never understand why there are two high tides a day and not one.</Say><p className="aside">The class gets to take the Earth for a spin.</p></div></div></article><b style={{ height: "35vh" }} />

      <i data-mark="0.35" /><article data-panel className="p-jazz"><div className="sheet">
        <Say>Poster for our jazz night please. Thursday 12 March, The Boathouse, doors 7.30, the Ines Marlowe Quartet, 12 pounds on the door, 9 in advance.</Say>
        <div className="poster"><img src={pic("jazz")} width={1000} height={1414} loading="lazy" alt="A jazz night poster: a pink double bass, half under water, rowed like a boat" /></div>
        <p className="aside">That'll be the last time they lend us a double bass.</p></div></article><b style={{ height: "35vh" }} />

      <i data-mark="0.5" /><article data-panel className="p-quiz"><div className="sheet">
        <div className="bigscreen"><Film still={still} name="quiz" poster="quiz-screen" w={1280} h={720} label="A pub quiz on the big screen: questions come up, then boats race across the scoreboard" /></div>
        <div className="col"><Say>Make me something where teams join on their phones, I show the question on the big screen, they answer, and the scores come up.</Say><p className="aside">Last place is still within swimming distance.</p></div>
        <div className="crew" aria-hidden="true"><div className="phone"><img src={pic("quiz-phone0")} width={600} height={1169} alt="" loading="lazy" /></div><div className="phone"><img src={pic("quiz-phone1")} width={600} height={1169} alt="" loading="lazy" /></div></div>
        <svg className="sea" viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden="true"><path d="M0 18q50-34 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0 100 0V80H0z" /></svg></div></article><b style={{ height: "50vh" }} />

      <i data-mark="0.35" /><article data-panel className="p-wedding"><div className="sheet">
        <Film key={`w${tall}`} still={still} {...(tall ? { name: "wedding-phone", poster: "wedding-phone", w: 720, h: 1300 } : { name: "wedding", poster: "wedding-poster", w: 1280, h: 640 })} label="A wedding budget: as the guest count moves, round tables fill and empty and the money left changes" />
        <div className="col"><Say>Make us a budget we can both keep filling in as quotes arrive. We want to see straight away what happens if we add or drop guests.</Say><p className="aside">You can see exactly what Uncle Alan costs.</p></div></div></article><b style={{ height: "35vh" }} />
    </div>

    <section className="s-check" data-scene="check"><div className="hold">
      <div className="words"><h2>A quick word about that missing picture</h2><p>Artifactor opens every page in a real browser to check desktop and phone layouts and dark mode. Your agent gets screenshots and a list of faults to fix before sharing the link.</p>
        <ul>{["Text contrast 1.6:1 · needs 4.5:1", "Image blocked from loading", "Table 582px wider than the phone"].map((f, i) => <li key={f} style={{ "--i": i } as React.CSSProperties}><svg viewBox="0 0 24 24" aria-hidden="true"><path className="no" d="M7 7l10 10M17 7L7 17" /><path className="yes" d="M5 12.500l4.500 4.500L19 7.500" /></svg><span>{f}</span></li>)}</ul><p className="afterword">All three fixed. Here's the link.</p></div>
      <div className="bench">
        <figure className="wide"><img src="/showcase/before.jpg" width={1280} height={800} loading="lazy" alt="The first draft: pale text, a missing picture and a plain table" /><img className="new" src="/showcase/after.jpg" width={1280} height={800} loading="lazy" alt="The fixed page: tide times drawn as three waves" /><i className="faultbox b0" /><i className="faultbox b1" /><i className="scan" /></figure>
        <figure className="tall"><img src="/showcase/before.phone.jpg" width={780} height={1688} loading="lazy" alt="" /><img className="new" src="/showcase/after.phone.jpg" width={780} height={1688} loading="lazy" alt="" /><i className="faultbox b2" /><i className="scan" /></figure>
      </div></div></section>

    <Brand still={still} />

    <section className="s-together" id="together" tabIndex={-1}><div><h2>Someone's bound to bring hummus</h2><p>{room ? "Add a dish to the potluck. Everyone here can use the same list at once, and it keeps your entry. Nobody had to set up a database." : "A potluck list can keep track of who's bringing what, even when several people sign up at once. Nobody has to set up a database."}</p></div>
      {room ? <iframe title="A live potluck sign-up" src={`/embed/${room.slug ?? room.id}`} loading="lazy" /> : <img src="/showcase/potluck.jpg" width={1280} height={800} loading="lazy" alt="A potluck sign-up page with dishes people are bringing" />}</section>

    <section className="s-host" id="host" tabIndex={-1}><div className="top2"><h2>Where the pages live</h2><p>Artifactor is free under the AGPL. There's no paid tier. You choose where to host it.</p></div>
      <div className="homes"><div className="homearch"><Machine /><h3>Your own machine</h3><p>1 GB of memory is enough. Artifactor uses SQLite and plain files, so you can back everything up by copying one folder.</p><Command text="docker compose up -d" /></div><div className="homearch cloud"><Cloud /><h3>Cloudflare</h3><p>Deploy with one command. Hosting starts at $5 a month.</p><Command text="npm run deploy:cloudflare" /></div></div></section>

    <section className="s-connect" id="connect" tabIndex={-1}><div><h2>One command to connect</h2><p>Connect over MCP or use a shell command. Artifactor has no model of its own and never asks for a model API key.</p></div><div className="desk"><ConnectBox /></div></section>

    <section className="s-close"><div className="parade" aria-hidden="true"><ul>{[...PARADE, ...PARADE].map((n, i) => <li key={i}><span className="arch"><span className="ground2" /><img src={n[0] === "/" ? n : pic(n)} loading="lazy" alt="" /></span></li>)}</ul></div>
      <div className="lastly"><p>Pick a model and ask for a page.</p><a className="btn" href="#connect">Connect your agent</a></div>
      <div className="giant" aria-hidden="true">Artifactor</div></section>
    <footer className="foot"><span className="logo"><Mark size={24} /><b>Artifactor</b></span><span>Free software under the AGPL</span><nav><Link to="/docs">Docs</Link><a href="/llms.txt">For agents</a>{config.source && <a href={config.source}>Source</a>}</nav></footer>
    <a className={`btn follow ${follow ? "on" : ""}`} href="#connect" tabIndex={follow ? 0 : -1} aria-hidden={!follow}>Connect your agent</a>
  </div>;
}

const Niche = ({ two, i }: { two: string[]; i: number }) => <div className="arch sidearch" style={{ "--n": i } as React.CSSProperties}><span className="ground2" />{two.map((s) => <img key={s} src={s} alt="" />)}</div>;

function Brand({ still }: { still: boolean }) {
  const [i, set] = useState(0), [hands, touch] = useState(false), ref = useRef<HTMLElement>(null), was = useRef(0), [seen, see] = useState(false);
  useEffect(() => { const io = new IntersectionObserver(([x]) => see(x.isIntersecting), { threshold: 0.35 }); io.observe(ref.current!); return () => io.disconnect(); }, []);
  useEffect(() => { if (hands || still || !seen) return; const t = setTimeout(() => { was.current = i; set((i + 1) % 3); }, 2600); return () => clearTimeout(t); }, [i, hands, still, seen]);
  const [name, bg, ink] = BRANDS[i];
  return <section className="s-brand" ref={ref} style={{ "--bg": bg, "--fg": ink } as React.CSSProperties}><div className="words"><h2>Take the type straight from your site</h2><p>Give Artifactor your web address and your agent can use the colours and type from your site. Change the brand later and every linked page follows.</p><button className="btn" onClick={() => { touch(true); was.current = i; set((i + 1) % 3); }}>Try another brand</button></div>
    <figure>{BRANDS.map(([n], k) => <img key={n} src={`/showcase/brand${k + 1}.jpg`} width={1280} height={800} loading="lazy" className={k === i ? "on" : k === was.current ? "was" : ""} alt={k === i ? `The same notice in the ${name} brand` : ""} />)}</figure></section>;
}
const Machine = () => <svg viewBox="0 0 160 110" aria-hidden="true"><path d="M44 18h72v84H44z" fill="var(--sky)" /><path d="M44 18h18v84H44z" fill="#8fc4d8" /><path d="M72 34h34v8H72zM72 50h34v8H72z" fill="#2a0e12" /><circle className="blink" cx="76" cy="84" r="5" fill="#c93a25" /><path d="M20 102h120v6H20z" fill="#c93a25" /></svg>;
const Cloud = () => <svg viewBox="0 0 160 110" aria-hidden="true"><path className="drift" d="M38 88a22 22 0 0 1 3-44 32 32 0 0 1 60-10 26 26 0 0 1 22 54z" fill="#fff" /><path className="drift" d="M66 88V72a13 13 0 0 1 26 0v16z" fill="#c93a25" /></svg>;
