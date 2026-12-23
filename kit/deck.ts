import "./art.ts";
import "./chart.ts";
import { af, calm, css, define, dress, h, later, measure, parsed, unquote } from "./_base.ts";
import { shared, type Item } from "./_shared.ts";

/**
 * <af-deck>: slides on a fixed 1920×1080 stage that scales to any window. Keyboard, touch, overview,
 * presenter view, everyone following along, print, and the hooks proofs and PowerPoint export use.
 */
const W = 1920, H = 1080;
/** Slides are composed here so a page only has to say what each one is. Sizes are stage pixels; --fit shrinks a crowded slide. */
const LOOK = `
af-deck,af-deck>section{--u:calc(1px*var(--fit,1));--big:calc(var(--u)*var(--display-scale,1))}
af-deck>section>aside.notes{display:none!important}
af-deck :is(h1,h2,h3,p,ul,ol,figure,blockquote,table,dl){margin:0;padding:0}af-deck :is(ul,ol){list-style:none}
af-deck :is(h1,h2,h3){font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);text-wrap:balance}
af-deck h1{font-size:calc(var(--big)*158);line-height:.97}af-deck h2{font-size:calc(var(--big)*88);line-height:1.02;max-width:20em}af-deck h3{font-size:calc(var(--big)*46);line-height:1.1}
af-deck p,af-deck li{font-size:calc(var(--u)*40);line-height:1.38;text-wrap:pretty}af-deck p{max-width:34em}af-deck small,af-deck .small{font-size:calc(var(--u)*26);line-height:1.4;color:var(--muted)}
af-deck section>*{min-width:0}af-deck section>h2+:not([style*="top:"]){margin-top:calc(var(--u)*56)}af-deck section>h2+p{margin-top:calc(var(--u)*28);color:var(--muted)}
af-deck :is(img,video){display:block;width:100%;height:100%;object-fit:cover}af-deck .af-logo{height:64px;align-self:flex-start}
af-deck af-chart{font-size:calc(var(--u)*41)}af-deck>section>af-chart,af-deck [data-layout=chart] af-chart{flex:1 1 0;min-height:0}
af-deck em{font-style:normal;color:var(--accent-ink)}
/* cover, end: everything rests on the bottom line */
af-deck :is([data-layout=cover],[data-layout=end]){justify-content:flex-end;padding:112px 120px}af-deck :is([data-layout=cover],[data-layout=end])>.af-logo{position:absolute;left:120px;top:104px}af-deck :is([data-layout=cover],[data-layout=end]):has(>af-art:not([data-over]),>img,>video)>.af-logo{left:auto;top:auto;right:120px;bottom:112px}af-deck :is([data-layout=cover],[data-layout=end])>:is(img,video){position:absolute;inset:0;width:100%;height:auto;z-index:-1}
af-deck :is([data-layout=cover],[data-layout=end]) h1{max-width:9.500em;font-size:calc(var(--big)*188)}af-deck :is([data-layout=cover],[data-layout=end]) p{margin-top:40px;font-size:max(38px,calc(var(--u)*44));max-width:26em}af-deck [data-layout=cover]>p+p{margin-top:18px;font-size:calc(var(--u)*30);color:var(--muted)}
af-deck [data-aside]>.af-logo{left:auto!important;right:120px}
/* statement: one sentence, as large as it will go */
af-deck [data-layout=statement]{justify-content:center}af-deck [data-layout=statement] h2{font-size:calc(var(--big)*158);line-height:.98;max-width:11.500em}af-deck [data-layout=statement] p{margin-top:52px;font-size:calc(var(--u)*42);color:var(--muted)}
/* number */
af-deck [data-layout=number]{display:grid;grid-template:1fr auto/auto minmax(0,1fr);align-content:end;column-gap:88px}
af-deck [data-layout=number]>b{grid-row:1/3;align-self:end;font:var(--display-weight) var(--figure,calc(var(--big)*470))/.76 var(--font-display);letter-spacing:calc(var(--display-tracking) - .02em);color:var(--accent-ink);padding-bottom:.04em;white-space:nowrap}
af-deck [data-layout=number]>:not(b,af-art,.notes){grid-column:2;margin-top:0}af-deck [data-layout=number]>h2{align-self:end;font-size:calc(var(--big)*76)}af-deck [data-layout=number]>h2+p:not(.notes){margin-top:32px}
/* a long figure gets the whole width, and the words sit under it */
af-deck [data-layout=number][data-long]{grid-template:minmax(0,1fr) auto/minmax(0,1.25fr) minmax(0,1fr);row-gap:40px}af-deck [data-layout=number][data-long]>b{grid-row:1;grid-column:1/-1;align-self:center;padding-bottom:0}af-deck [data-layout=number][data-long]>:not(b,af-art,.notes){grid-row:2;align-self:stretch;border-top:4px solid var(--ink);padding-top:36px;margin:0}af-deck [data-layout=number][data-long]>h2{grid-column:1}af-deck [data-layout=number][data-long]>h2+p:not(.notes){margin:0}
/* split: words on one side, something to look at on the other, out to the edge */
af-deck [data-layout=split]{display:grid;grid-template-columns:1fr 1fr;padding:0;gap:0}af-deck [data-layout=split]>*{min-height:0}af-deck [data-layout=split]>:not(figure){padding:104px 96px 104px 120px;display:flex;flex-direction:column;justify-content:center;gap:36px}af-deck [data-layout=split]>figure{position:relative;overflow:hidden;background:var(--surface);display:grid;place-items:center}af-deck [data-layout=split]>figure:first-child+*{padding:104px 120px 104px 96px}
af-deck [data-layout=split]>figure>svg{width:100%;height:100%}af-deck [data-layout=split]>figure:has(af-chart){padding:96px;display:flex;align-items:stretch}af-deck [data-layout=split]>figure>af-chart{flex:1}af-deck [data-layout=split] figcaption{position:absolute;left:40px;bottom:32px;font-size:26px;color:var(--ink);background:var(--bg);padding:10px 18px}
/* full: a picture to every edge, with a few words on it */
af-deck [data-layout=full]{justify-content:flex-end}af-deck [data-layout=full]>:is(img,video,svg){position:absolute;inset:0;width:100%;height:100%;z-index:-1}af-deck [data-layout=full]:has(>af-art,>svg){padding:0;align-items:flex-start}af-deck [data-layout=full]:has(>af-art,>svg)>:not(af-art,svg,.notes){background:var(--bg);padding:52px 72px 0 120px;margin:0;box-sizing:border-box;max-width:1500px}af-deck [data-layout=full]:has(>af-art,>svg)>:nth-last-child(1 of :not(af-art,svg,.notes)){padding-bottom:88px}af-deck [data-layout=full]:has(>af-art,>svg)>h2+p{padding-top:24px}af-deck [data-layout=full]:has(>img,>video){--ink:#fff;--muted:#ffffffd9;color:#fff;isolation:isolate}af-deck [data-layout=full]:has(>img,>video)::before{content:"";position:absolute;inset:0;z-index:-1;background:linear-gradient(to top,rgb(0 0 0/.78),rgb(0 0 0/.1) 62%)}
/* columns: a few things of equal standing */
af-deck .columns,af-deck [data-layout=columns]>ul,af-deck [data-layout=columns]>ol{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:64px;margin-top:auto}af-deck :is(.columns,[data-layout=columns]>ul,[data-layout=columns]>ol)>*{border-top:4px solid var(--ink);padding-top:32px;display:flex;flex-direction:column;gap:22px;font-size:calc(var(--u)*37)}af-deck :is(.columns,[data-layout=columns]>ul,[data-layout=columns]>ol) p{font-size:calc(var(--u)*37);color:var(--muted)}af-deck :is(.columns,[data-layout=columns]>ul,[data-layout=columns]>ol)>*>:is(svg,img,af-chart,.pic){height:260px;width:100%;margin-bottom:14px}af-deck :is(.columns,[data-layout=columns]>ul)>*>b{font:var(--display-weight) calc(var(--big)*148)/1 var(--font-display);letter-spacing:var(--display-tracking);color:var(--accent-ink)}
/* steps: a staircase that ends on the point */
af-deck [data-layout=steps]>ol{--u:calc(1px*var(--fit,1)*var(--more,1));--big:calc(var(--u)*var(--display-scale,1));flex:1;display:flex;align-items:flex-end;gap:10px;margin:calc(var(--fit,1)*48px) -120px -104px;padding:0 0 0 120px;counter-reset:s}af-deck [data-layout=steps]>ol>li{flex:1;counter-increment:s;box-sizing:border-box;padding:36px 36px 92px;display:flex;flex-direction:column;gap:16px;background:color-mix(in oklab,var(--accent) var(--deep,14%),var(--bg));height:var(--tall,60%);font-size:calc(var(--u)*34)}
af-deck [data-layout=steps]>ol>li::before{content:counter(s);font:var(--display-weight) calc(var(--big)*76)/1 var(--font-display);letter-spacing:var(--display-tracking)}af-deck [data-layout=steps]>ol>li>:is(b,h3):first-child{font:var(--display-weight) calc(var(--big)*46)/1.08 var(--font-display);letter-spacing:var(--display-tracking);text-wrap:balance}af-deck [data-layout=steps]>ol>li>p{font-size:calc(var(--u)*34)}af-deck [data-layout=steps]>ol>li:last-child{background:var(--accent);color:var(--on-accent);--ink:var(--on-accent);--muted:var(--on-accent)}
/* timeline */
af-deck [data-layout=timeline]>ol{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);margin:auto 0;position:relative}af-deck [data-layout=timeline]>ol::before{content:"";position:absolute;left:0;right:-120px;top:calc(var(--big)*70 + var(--u)*24);height:8px;background:linear-gradient(90deg,var(--accent),color-mix(in oklab,var(--accent) 26%,var(--bg)))}
af-deck [data-layout=timeline]>ol>li{position:relative;padding:calc(var(--big)*70 + var(--u)*88) 44px 0 0;font-size:calc(var(--u)*35)}af-deck [data-layout=timeline]>ol>li::before{content:"";position:absolute;left:0;top:calc(var(--big)*70 + var(--u)*24 - 16px);width:40px;height:40px;box-sizing:border-box;border-radius:50%;background:var(--accent);border:8px solid var(--bg);outline:6px solid var(--accent)}af-deck [data-layout=timeline]>ol>li[data-next]::before{background:var(--bg)}
af-deck [data-layout=timeline]>ol>li>b:first-child{position:absolute;left:0;top:0;font:var(--display-weight) calc(var(--big)*62)/1.1 var(--font-display);letter-spacing:var(--display-tracking);white-space:nowrap}af-deck [data-layout=timeline] li h3{font-size:calc(var(--big)*44);margin-bottom:12px}af-deck [data-layout=timeline] li p{font-size:calc(var(--u)*35);color:var(--muted)}
/* compare: this against that */
af-deck [data-layout=compare]{display:grid;grid-template:auto minmax(0,1fr)/1fr 1fr;padding:0}af-deck [data-layout=compare]>h2{grid-column:1/-1;padding:104px 120px 64px;max-width:none}af-deck [data-layout=compare]>div{padding:64px 96px 104px 120px;background:var(--surface);display:flex;flex-direction:column;gap:32px;margin:0}af-deck [data-layout=compare]>div+div{padding:64px 120px 104px 96px;background:var(--accent);color:var(--on-accent);--ink:var(--on-accent);--muted:var(--on-accent);--line:color-mix(in oklab,var(--on-accent) 30%,transparent);--accent-ink:var(--on-accent)}af-deck [data-layout=compare] li{padding:22px 0;border-top:2px solid var(--line)}af-deck [data-layout=compare] h3{font-size:calc(var(--big)*56)}
/* list: a few lines set large */
af-deck [data-layout=list]{display:grid;grid-template-columns:5fr 7fr;column-gap:96px;align-items:start}af-deck [data-layout=list]>:is(ul,ol){margin-top:0;align-self:stretch;display:flex;flex-direction:column;counter-reset:l}af-deck [data-layout=list]>:is(ul,ol)>li{flex:1;display:grid;align-content:center;border-top:2px solid var(--line);font-size:calc(var(--u)*38);color:var(--muted);counter-increment:l}af-deck [data-layout=list]>ol>li{grid-template-columns:120px 1fr}af-deck [data-layout=list]>ol>li::before{content:counter(l);grid-row:1/9;font:var(--display-weight) calc(var(--big)*68)/1 var(--font-display);color:var(--accent-ink)}af-deck [data-layout=list] li :is(b,h3){font:var(--display-weight) calc(var(--big)*54)/1.12 var(--font-display);letter-spacing:var(--display-tracking);color:var(--ink);display:block}af-deck [data-layout=list]>ol>li>*{grid-column:2}
/* chart: the finding, then the proof */
af-deck [data-layout=chart]{display:grid;grid-template:auto minmax(0,1fr)/minmax(0,1.7fr) minmax(0,1fr);gap:56px 88px;padding-bottom:88px}af-deck [data-layout=chart]>h2{max-width:none;align-self:end}af-deck [data-layout=chart]>h2:not(:has(+p)){grid-column:1/-1}af-deck [data-layout=chart]>h2+p{margin:0;align-self:end;font-size:calc(var(--u)*35)}af-deck [data-layout=chart]>:is(af-chart,figure,div){grid-column:1/-1;margin:0;min-height:0}
af-deck [data-layout=chart]:is([data-foot],[data-n]){padding-bottom:132px}
/* quote */
af-deck [data-layout=quote]{justify-content:center;padding-left:220px}af-deck [data-layout=quote] blockquote{position:relative;font:var(--display-weight) calc(var(--big)*118)/1.06 var(--font-display);letter-spacing:var(--display-tracking);text-wrap:balance;max-width:13em}af-deck [data-layout=quote] blockquote::before{content:"\\201C";position:absolute;right:calc(100% + 18px);top:-.06em;font-size:1.7em;line-height:1;color:var(--accent-ink)}af-deck [data-layout=quote]>:is(p,cite,footer){margin-top:56px;font-size:calc(var(--u)*34);font-style:normal;color:var(--muted)}
/* actions: who does what by when, filled in together on the slide */
af-deck [data-layout=actions]>:is(ul,ol){flex:1;min-height:0;display:flex;flex-direction:column;margin-top:calc(var(--u)*64)}af-deck [data-layout=actions]>:is(ul,ol)>li{flex:0 1 auto;display:grid;grid-template-columns:minmax(0,1fr) 340px 340px;column-gap:56px;align-items:end;border-top:2px solid var(--line);padding:calc(var(--u)*30) 0 calc(var(--u)*34)}af-deck [data-layout=actions]>:is(ul,ol)>li:first-child{border-top:4px solid var(--ink)}
af-deck [data-layout=actions] li>.do{align-self:center;color:var(--muted);font-size:calc(var(--u)*34)}af-deck [data-layout=actions] li>.do>:is(b,h3){display:block;font:var(--display-weight) calc(var(--big)*50)/1.12 var(--font-display);letter-spacing:var(--display-tracking);color:var(--ink)}af-deck [data-layout=actions] li>.do>p{font-size:calc(var(--u)*33);margin-top:8px}
af-deck [data-layout=actions] li>[data-ask]{box-sizing:border-box;min-height:80px;padding:12px 4px;border-bottom:4px solid var(--accent-ink);font:600 calc(var(--u)*38)/1.3 var(--font-body);color:var(--ink);outline:none;overflow-wrap:anywhere;cursor:text}af-deck [data-layout=actions] li>[data-ask]:empty::before{content:attr(data-ask);font-weight:400;color:var(--muted)}af-deck [data-layout=actions] li>[data-ask]:focus{background:color-mix(in oklab,var(--accent) 14%,var(--bg))}@media print{af-deck [data-layout=actions] li>[data-ask]:empty::before{content:""}}
af-deck [data-layout=actions]>:is(ul,ol):not(:has(li:nth-child(4)))>li{padding:calc(var(--u)*46) 0 calc(var(--u)*50)}af-deck [data-layout=actions]>:is(ul,ol):not(:has(li:nth-child(4))) .do>:is(b,h3){font-size:calc(var(--big)*66)}af-deck [data-layout=actions]>:is(ul,ol):not(:has(li:nth-child(4))) .do>p{font-size:calc(var(--u)*37);margin-top:12px}af-deck [data-layout=actions]>:is(ul,ol):not(:has(li:nth-child(4)))>li>[data-ask]{font-size:calc(var(--u)*42)}
/* few rows or points: let them fill the room */
af-deck [data-layout=compare] ul:not(:has(li:nth-child(5))){font-size:calc(var(--u)*46);gap:calc(var(--u)*12)}
af-deck section>table:not(:has(tbody tr:nth-child(5))){font-size:calc(var(--u)*46)}af-deck section>table:not(:has(tbody tr:nth-child(5))) :is(th,td){padding-block:calc(var(--u)*36)}
/* table */
af-deck table{width:100%;border-collapse:collapse;font-size:calc(var(--u)*38*var(--rows,1));font-variant-numeric:tabular-nums}af-deck :is(th,td){padding:calc(var(--u)*24*var(--rows,1)) 28px calc(var(--u)*24*var(--rows,1)) 0;text-align:left;border-bottom:2px solid var(--line);vertical-align:baseline}af-deck thead th{font-size:calc(var(--u)*26);font-weight:600;color:var(--muted);border-color:var(--ink)}af-deck :is(th,td):is([data-num],.num){text-align:right}af-deck tr[data-hot]>*{background:color-mix(in oklab,var(--accent) 14%,var(--bg));font-weight:650}af-deck tr[data-hot]>:first-child{box-shadow:-28px 0 0 color-mix(in oklab,var(--accent) 14%,var(--bg))}
/* mosaic of pictures */
af-deck [data-layout=mosaic]{display:grid;grid-template:repeat(2,minmax(0,1fr))/repeat(4,minmax(0,1fr));gap:12px;padding:0}af-deck [data-layout=mosaic]>*{position:relative;overflow:hidden;min-height:0;margin:0}af-deck [data-layout=mosaic]>div{grid-column:span 2;padding:72px 64px 64px 96px;display:flex;flex-direction:column;justify-content:flex-end;gap:24px}af-deck [data-layout=mosaic]>figure:first-of-type{grid-row:span 2;grid-column:span 2}
/* the running foot */
af-deck>section[data-foot]::after,af-deck>section[data-n]::before{position:absolute;bottom:40px;font:500 22px/1 var(--font-body);color:var(--muted);letter-spacing:0;text-transform:none;white-space:nowrap;z-index:2}
af-deck>section[data-foot]::after{content:attr(data-foot);left:120px}af-deck>section[data-n]::before{content:attr(data-n);right:64px;font-variant-numeric:tabular-nums}
`;
/** Layouts that own their whole surface carry no foot. */
const QUIET = /^(cover|end|full|split|steps|compare|mosaic|statement)$/;
class Deck extends HTMLElement {
  slides: HTMLElement[] = [];
  private at = 0;
  private step = 0;
  private begun = false;
  private stage!: HTMLElement;
  private bar!: HTMLElement;
  private shadow!: ShadowRoot;
  private room: any = null;
  private leading = false;
  private following = true;
  private second: Window | null = null;
  private began = 0;
  /** For the proof's picture: every slide on one screen. */
  private snug = false;

  connectedCallback() {
    if (this.shadowRoot) return;
    this.shadow = this.attachShadow({ mode: "open" });
    css(this as any, `
:host{position:fixed;inset:0;display:block;overflow:hidden;background:var(--bg);color:var(--ink);font-family:var(--font-body);outline:none;touch-action:pan-y;--deck-line:1.25;transition:background-color .4s}
.stage{position:absolute;left:50%;top:50%;width:${W}px;height:${H}px;transform-origin:0 0}
::slotted(section){position:absolute!important;inset:0!important;box-sizing:border-box!important;width:${W}px!important;height:${H}px!important;margin:0!important;overflow:hidden!important;isolation:isolate;display:flex;flex-direction:column;padding:104px 120px;background:var(--bg);color:var(--ink);font-size:36px;line-height:1.4;visibility:hidden;opacity:0;transition:opacity .4s,visibility 0s .4s}
::slotted(section[data-on]){visibility:visible;opacity:1;z-index:1;transition:opacity .4s}
:host([still]) ::slotted(section){transition:none!important}
.bar{position:absolute;right:16px;bottom:14px;display:flex;align-items:center;gap:2px;padding:4px;border-radius:999px;background:color-mix(in oklab,var(--ink) 88%,transparent);color:var(--bg);font:600 14px/1 system-ui,sans-serif;opacity:0;transition:opacity .2s;z-index:5}
:host(:hover) .bar,.bar:focus-within,:host([touch]) .bar{opacity:1}.bar[hidden]{display:none}
.bar button{all:unset;display:grid;place-items:center;min-width:36px;height:36px;border-radius:18px;cursor:pointer}.bar button:hover{background:color-mix(in oklab,var(--bg) 20%,transparent)}.bar button:focus-visible{outline:2px solid var(--bg);outline-offset:-2px}.bar button[aria-pressed=true]{background:var(--bg);color:var(--ink)}
.bar .n{padding:0 8px;font-variant-numeric:tabular-nums;white-space:nowrap}.bar svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.track{position:absolute;left:0;bottom:0;height:3px;background:var(--accent);transition:width .25s;z-index:4}
.say{position:absolute;left:50%;top:18px;transform:translateX(-50%);padding:9px 16px;border-radius:999px;background:var(--ink);color:var(--bg);font:600 14px/1.2 system-ui,sans-serif;z-index:6;cursor:pointer;border:0}
.say[hidden]{display:none}
:host([overview]){overflow:auto;background:color-mix(in oklab,var(--ink) 12%,var(--bg))}:host([overview]) .bar,:host([overview]) .track{display:none}
@media print{:host{position:static;overflow:visible;height:auto}.bar,.track,.say{display:none!important}.stage{position:static;transform:none!important;height:auto}::slotted(section){position:relative!important;inset:auto!important;visibility:visible!important;opacity:1!important;break-after:page;break-inside:avoid;print-color-adjust:exact;-webkit-print-color-adjust:exact}}`);
    const ico = (d: string) => { const t = document.createElement("template"); t.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return t.content.firstChild!; };
    const btn = (label: string, d: string, fn: () => void, id = "") => h("button", { "aria-label": label, title: label, onclick: fn, id }, ico(d));
    this.stage = h("div", { class: "stage" }, h("slot"));
    this.bar = h("div", { class: "bar", role: "toolbar", "aria-label": "Slides" }, btn("Previous", "M15 5l-7 7 7 7", () => this.go(-1)), h("span", { class: "n" }), btn("Next", "M9 5l7 7-7 7", () => this.go(1)), btn("All slides (O)", "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z", () => this.overview()), btn("Presenter view (P)", "M4 5h16v10H4zM12 15v4M8 19h8", () => this.present()), btn("Present to everyone here (L)", "M12 12m-2 0a2 2 0 1 0 4 0a2 2 0 1 0-4 0M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.6 4.6a10.5 10.5 0 0 0 0 14.8M19.4 4.6a10.5 10.5 0 0 1 0 14.8", () => this.lead(), "lead"), btn("Full screen (F)", "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5", () => this.full()));
    this.shadow.append(this.stage, h("div", { class: "track" }), this.bar, h("button", { class: "say", hidden: true }));
    document.head.append(h("style", {}, `html:has(af-deck),html:has(af-deck) body{margin:0;height:100%;overflow:hidden}af-deck [data-step]{transition:opacity .35s,transform .35s}af-deck [data-step].af-wait{opacity:0;transform:translateY(12px)}
@media print{@page{size:${W}px ${H}px;margin:0}html:has(af-deck),html:has(af-deck) body{height:auto;overflow:visible}af-deck [data-step]{opacity:1!important;transform:none!important}}@media(prefers-reduced-motion:reduce){af-deck [data-step]{transition:none}}`));
    dress("deck", LOOK);
    measure();
    if (calm.matches) this.setAttribute("still", "");
    parsed(() => this.start());
  }
  private start() {
    this.slides = [...this.children].filter((c): c is HTMLElement => c.tagName === "SECTION");
    this.slides.forEach((x, i) => { x.setAttribute("aria-roledescription", "slide"); x.setAttribute("aria-label", `${i + 1} of ${this.slides.length}`);
      const foot = this.getAttribute("foot"), quiet = QUIET.test(x.dataset.layout ?? "") || x.hasAttribute("data-bare");
      if (foot !== null && !quiet) { x.dataset.n = String(i + 1); if (foot) x.dataset.foot = foot; }
      x.querySelectorAll(":scope>blockquote").forEach(unquote);
      // On these slides the layout decides how large a chart is: all the room there is.
      if (/^(chart|split)$/.test(x.dataset.layout ?? "")) x.querySelectorAll(":scope>af-chart,:scope>figure>af-chart").forEach((c) => { c.removeAttribute("height"); c.setAttribute("fill", ""); });
      // Stairs climb in even steps, and deepen as they go.
      const steps = x.dataset.layout === "steps" ? [...x.querySelectorAll<HTMLElement>(":scope>ol>li")] : [];
      steps.forEach((s, k) => { const t = steps.length > 1 ? k / (steps.length - 1) : 1; s.style.setProperty("--tall", `${Math.round(56 + t * 44)}%`); s.style.setProperty("--deep", `${Math.round(10 + t * 30)}%`); }); });
    this.actions();
    this.ease();
    document.fonts?.ready.then(() => { this.ease(); setTimeout(() => this.ease(), 60); });
    document.fonts?.addEventListener?.("loadingdone", () => this.ease());
    if (af?.mode === "proof") this.bar.hidden = true;
    this.tabIndex = 0;
    this.setAttribute("role", "region");
    this.setAttribute("aria-label", this.getAttribute("aria-label") ?? (document.title || "Slides"));
    new ResizeObserver(() => this.fit()).observe(this);
    this.fit();
    this.show(Math.max(0, (parseInt(location.hash.slice(1)) || 1) - 1), 0, false);
    if (this.upright()) { const n = this.at; this.stacked = true; this.setAttribute("overview", ""); this.lay(); if (n) this.scrollTop = this.slides[n].getBoundingClientRect().top - 60; }
    addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1)) - 1; if (n >= 0 && n !== this.at) this.show(n, 0); });
    addEventListener("keydown", (e) => this.key(e));
    addEventListener("beforeprint", () => this.removeAttribute("overview"));
    this.addEventListener("click", (e) => {
      if (this.hasAttribute("overview")) { if (this.stacked && (e.target as Element).closest("[contenteditable]")) return; const t = (e.target as Element).closest("af-deck>section"); if (t) { this.stacked = false; this.removeAttribute("overview"); this.lay(); this.show(this.slides.indexOf(t as HTMLElement), 0); } return; }
      if ((e.composedPath() as Element[]).some((x) => x.matches?.("a,button,input,select,textarea,label,summary,video,audio,af-chart,[data-live],[contenteditable]")) || getSelection()?.toString()) return;
      this.go(e.clientX < this.clientWidth * 0.25 ? -1 : 1);
    });
    let x0 = 0, y0 = 0;
    this.addEventListener("touchstart", (e) => { this.setAttribute("touch", ""); x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    this.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) this.go(dx < 0 ? 1 : -1); });
    af?.keep?.(() => [this.at, this.step], ([a, b]: number[]) => this.show(a, b));
    af?.onTheme?.(() => requestAnimationFrame(() => this.ground()));
    this.join();
  }
  /** On an actions slide each line gets a name and a date, typed on the slide and kept with the page. */
  private actions() {
    const seen = new Set<string>(), lines = this.slides.filter((s) => s.dataset.layout === "actions").flatMap((s) => [...s.querySelectorAll<HTMLElement>(":scope>:is(ul,ol)>li")]);
    if (!lines.length || !af) return;
    const rows = lines.map((li) => {
      const say = (li.querySelector("b,h3") ?? li).textContent!.trim(), base = say.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40).replace(/^-|-$/g, "") || "line";
      let id = base; for (let n = 2; seen.has(id); n++) id = `${base}-${n}`; seen.add(id);
      const box = (k: "who" | "by", ask: string) => h("div", { "data-ask": ask, "data-k": k, role: "textbox", "aria-label": `${ask}: ${say}` }, li.dataset[k] ?? "");
      const who = box("who", "Who"), by = box("by", "By when"); li.replaceChildren(h("div", { class: "do" }, ...li.childNodes), who, by);
      return { id, who, by };
    });
    const data = shared<Item>("actions", () => rows.map((r) => ({ id: r.id, who: r.who.textContent, by: r.by.textContent })), (items) => { for (const r of rows) for (const k of ["who", "by"] as const) { const v = String(items.get(r.id)?.[k] ?? ""); if (document.activeElement !== r[k] && r[k].textContent !== v) r[k].textContent = v; } });
    for (const r of rows) for (const k of ["who", "by"] as const) {
      const e = r[k], save = later(() => { const v = e.textContent!.replace(/\s+/g, " ").trim(); if (!v) e.textContent = ""; const had = data.items.get(r.id); if ((had?.[k] ?? "") !== v) void data.run([had ? { id: r.id, set: { [k]: v } } : { id: r.id, add: { id: r.id, [k]: v } }]); }, 500);
      e.addEventListener("input", () => save()); e.addEventListener("blur", () => save.now());
      e.addEventListener("keydown", (x) => { x.stopPropagation(); if (x.key === "Enter" || x.key === "Escape") { x.preventDefault(); e.blur(); } });
    }
    const allow = () => rows.forEach((r) => [r.who, r.by].forEach((e) => (data.canWrite ? e.setAttribute("contenteditable", "plaintext-only") : e.removeAttribute("contenteditable"))));
    void af.ready.then(allow); af._.hear("me", allow);
  }
  /** Whatever the stage doesn't cover takes the slide's own colour, so there are no bars around it. */
  private ground() { const s = this.slides[this.at]; if (!s || this.hasAttribute("overview")) { this.style.removeProperty("background-color"); return; } const c = getComputedStyle(s).backgroundColor; this.style.setProperty("background-color", /, 0\)$|transparent/.test(c) ? "" : c); }
  /** A slide with too much on it is set a little smaller, all together, until it fits. */
  private ease() {
    const was = this.stage.style.transform; this.stage.style.transform = "none";
    // Words on their way in count as overflow, so whatever is moving is held at its end while the slides are measured, and then carries on.
    const moving = this.getAnimations({ subtree: true }).filter((m) => m.playState === "running" && Number.isFinite(Number(m.effect?.getComputedTiming().endTime))).map((m) => ({ m, t: m.currentTime })); for (const { m } of moving) m.currentTime = Number(m.effect!.getComputedTiming().endTime) - 0.01;
    // Where things are laid out, not where they're drawn: a slide's words are still moving into place when it's first measured.
    const box = (s: HTMLElement, e: HTMLElement) => { let x = 0, y = 0; for (let n: HTMLElement | null = e; n && n !== s; n = n.offsetParent as HTMLElement | null) { x += n.offsetLeft + (n === e ? 0 : n.clientLeft); y += n.offsetTop + (n === e ? 0 : n.clientTop); } return { top: y, bottom: y + e.offsetHeight, right: x + e.offsetWidth, width: e.offsetWidth }; };
    const top = (s: HTMLElement) => s.getBoundingClientRect().top + Math.min(...([...s.children] as HTMLElement[]).filter((e) => !e.matches("af-art,img,video,.af-logo,.notes") && e.offsetHeight).map((e) => box(s, e).top), 1e4);
    for (const s of this.slides) {
      if (s.hasAttribute("data-loose")) continue;
      // One figure is as large as its digits allow.
      const fig = s.dataset.layout === "number" ? s.querySelector<HTMLElement>(":scope>b") : null;
      if (fig) { fig.style.setProperty("--figure", "400px"); let k = Math.min(2.05, 900 / Math.max(1, fig.offsetWidth)); const long = k < 0.86; s.toggleAttribute("data-long", long); if (long) k = Math.min(1.78, 1660 / Math.max(1, fig.offsetWidth)); fig.style.setProperty("--figure", `${Math.round(400 * k)}px`); const c = document.createElement("canvas").getContext("2d")!, z = getComputedStyle(fig); c.font = `${z.fontWeight} ${z.fontSize} ${z.fontFamily}`; const drop = c.measureText(fig.textContent ?? "").actualBoundingBoxDescent, em = parseFloat(z.fontSize); fig.style.paddingBottom = `${Math.round(Math.max(em * 0.04, drop - em * 0.02))}px`; }
      const held = s.style.transform; s.style.transform = "none"; s.style.removeProperty("--fit");
      const base = () => s.getBoundingClientRect();
      const spills = () => { const b = base(), foot = s.dataset.foot || s.dataset.n ? 84 : 28; if (s.scrollHeight > H + 2 || s.scrollWidth > W + 2) return true; if (/^(cover|end)$/.test(s.dataset.layout ?? "") && s.querySelector(":scope>af-art:not([data-over]),:scope>img") && top(s) - b.top < 330) return true; return [...s.querySelectorAll<HTMLElement>("h1,h2,h3,p,li,td,th,blockquote,b,dd,dt")].some((e) => { if (e.closest(".notes,[data-bleed],figure")) return false; if (stairs?.includes(e)) return e.scrollHeight > e.clientHeight + 2 || e.scrollWidth > e.clientWidth + 2; const r = box(s, e); return r.width > 0 && (r.bottom > H - foot || r.top < 40 || r.right > W - 28 || e.scrollWidth > e.clientWidth + 3 && getComputedStyle(e).display !== "inline"); }); };
      const flight = s.dataset.layout === "steps" ? s.querySelector<HTMLElement>(":scope>ol") : null, stairs = flight ? [...flight.children] as HTMLElement[] : null; flight?.style.removeProperty("--more");
      let f = 1; for (; f > 0.56 && spills(); f -= 0.05) s.style.setProperty("--fit", f.toFixed(2));
      // A short sentence that has the slide to itself is set larger, until it holds the room.
      if (f === 1 && /^(quote|statement)$/.test(s.dataset.layout ?? "")) {
        const say = s.querySelector<HTMLElement>(":scope>blockquote,:scope>h2");
        for (let g = 1.06; say && g < 1.72; g += 0.06) { s.style.setProperty("--fit", g.toFixed(2)); if (spills() || say.offsetHeight > H * 0.56) { s.style.setProperty("--fit", (g - 0.06).toFixed(2)); break; } }
      }
      // A few words on a tall stair are set larger, until they hold it.
      if (f === 1 && stairs?.length) {
        const filled = () => Math.max(...stairs.map((e) => { const r = e.getBoundingClientRect(), last = e.lastElementChild?.getBoundingClientRect(); return last ? (last.bottom - r.top) / r.height : 1; }));
        for (let g = 1.06; g < 1.75; g += 0.06) { flight!.style.setProperty("--more", g.toFixed(2)); if (spills() || filled() > 0.78) { flight!.style.setProperty("--more", (g - 0.06).toFixed(2)); break; } }
      }
      // A table with room to spare grows into it.
      for (const t of s.querySelectorAll<HTMLElement>("table")) {
        t.style.removeProperty("--rows"); if (f < 1) continue;
        const wide = t.scrollWidth;
        for (let g = 1.05; g < 1.7; g += 0.05) { t.style.setProperty("--rows", g.toFixed(2)); if (spills() || t.scrollWidth > wide + 2 || t.getBoundingClientRect().bottom > base().top + H * 0.88) { g > 1.06 ? t.style.setProperty("--rows", (g - 0.05).toFixed(2)) : t.style.removeProperty("--rows"); break; } }
      }
      // The logo keeps clear of the headline: the words give way a little, and if that isn't enough the logo moves across.
      const mark = s.querySelector<HTMLElement>(":scope>.af-logo"); s.removeAttribute("data-aside");
      const crowded = () => { const r = mark!.getBoundingClientRect(), b = base(); return r.height > 0 && r.top < b.top + b.height / 2 && r.top < top(s) + 60 && r.bottom + 44 > top(s); };
      if (mark && getComputedStyle(mark).position === "absolute" && crowded()) { const had = s.style.getPropertyValue("--fit"); for (let g = f - 0.05; g > 0.79 && crowded(); g -= 0.05) s.style.setProperty("--fit", g.toFixed(2)); if (crowded()) { if (had) s.style.setProperty("--fit", had); else s.style.removeProperty("--fit"); s.setAttribute("data-aside", ""); } }
      // The picture on a cover stops where the words begin, so they're always on plain ground.
      const art = /^(cover|end)$/.test(s.dataset.layout ?? "") ? s.querySelector<HTMLElement>(":scope>af-art:not([data-over]),:scope>img,:scope>video") : null;
      if (art) { const y = top(s) - base().top - 64; art.style.bottom = `${Math.round(H - y)}px`; if (art.tagName !== "AF-ART") art.style.height = `${Math.round(y)}px`; }
      if (held) s.style.transform = held; else s.style.removeProperty("transform");
    }
    this.stage.style.transform = was;
    for (const { m, t } of moving) m.currentTime = t;
  }
  /** The new slide's parts arrive one after another; a change of ground wipes across. */
  private enter(s: HTMLElement, from: HTMLElement | undefined, back: boolean) {
    if (this.hasAttribute("still") || calm.matches || document.hidden || this.getAttribute("motion") === "none") return;
    const E = "cubic-bezier(.2,.75,.2,1)";
    if (from && from !== s && (from.dataset.tone ?? "") !== (s.dataset.tone ?? "")) { s.animate([{ clipPath: back ? "inset(0 100% 0 0)" : "inset(0 0 0 100%)", opacity: 1 }, { clipPath: "inset(0)", opacity: 1 }], { duration: 620, easing: "cubic-bezier(.65,0,.2,1)" }); from.animate([{ visibility: "visible", opacity: 1 }, { visibility: "visible", opacity: 1 }], { duration: 620 }); }
    if (back) return;
    const parts = [...s.children].flatMap((e) => (/^(UL|OL|DIV)$/.test(e.tagName) && e.children.length > 1 ? [...e.children] : [e])).filter((e) => !e.matches(".notes,[data-step],af-art,img,video,svg,figure,af-chart")) as HTMLElement[];
    parts.slice(0, 14).forEach((e, i) => e.animate([{ opacity: 0, translate: "0 34px" }, { opacity: 1, translate: "0 0" }], { duration: 700, delay: 90 + i * 75, easing: E, fill: "backwards" }));
    s.querySelectorAll<HTMLElement>(":scope>af-art,:scope>img,:scope>figure>*").forEach((e) => e.animate([{ scale: 1.07, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 1100, easing: E, fill: "backwards" }));
  }
  /** One person leads; everyone else's slides follow until they turn a page themselves. */
  private join() {
    if (!af || af.mode === "proof" || af.mode === "file") { this.shadow.getElementById("lead")!.hidden = true; return; }
    this.room = af.room("deck");
    const say = this.shadow.querySelector<HTMLButtonElement>(".say")!;
    say.onclick = () => { this.following = true; say.hidden = true; const l = this.room.peers.find((p: any) => p.state?.lead && !p.me); if (l) this.show(l.state.at, l.state.step); };
    this.room.onPeers((ps: any[]) => {
      const l = ps.find((p) => p.state?.lead && !p.me);
      if (this.leading) return;
      if (!l) { say.hidden = true; this.following = true; return; }
      if (this.following) this.show(l.state.at, l.state.step, false); else { say.textContent = `Follow ${l.user?.name ?? "the presenter"}`; say.hidden = false; }
    });
  }
  private lead() { if (!this.room) return; if (!af.me.can.write) return; this.leading = !this.leading; this.shadow.getElementById("lead")!.setAttribute("aria-pressed", String(this.leading)); this.room.set({ lead: this.leading, at: this.at, step: this.step }); }

  /** Upright phones get the slides as a column to scroll; tap one to open it. */
  private upright() { return this.clientWidth < 600 && this.clientHeight > this.clientWidth * 1.2; }
  private stacked = false;
  private fit(): void { if (this.stacked && !this.upright()) { this.stacked = false; this.removeAttribute("overview"); this.lay(); return; } if (this.hasAttribute("overview")) return this.lay(); const k = Math.min(this.clientWidth / W, this.clientHeight / H); this.stage.style.transform = `scale(${k}) translate(-50%,-50%)`; }
  private steps(i = this.at) { return [...this.slides[i].querySelectorAll<HTMLElement>("[data-step]")].sort((a, b) => (Number(a.dataset.step) || 0) - (Number(b.dataset.step) || 0)); }
  go(d: number) {
    const n = this.steps().length;
    if (!this.leading && this.room?.peers.some((p: any) => p.state?.lead && !p.me)) { this.following = false; }
    if (d > 0 && this.step < n) return this.show(this.at, this.step + 1);
    if (d < 0 && this.step > 0) return this.show(this.at, this.step - 1);
    const to = this.at + d;
    if (to < 0 || to >= this.slides.length) return;
    this.show(to, d < 0 ? this.steps(to).length : 0);
  }
  show(i: number, step = 0, tell = true) {
    if (!this.slides.length) return;
    const was = this.slides[this.at], to = Math.min(this.slides.length - 1, Math.max(0, i || 0)), moved = to !== this.at || !this.begun, back = to < this.at;
    this.at = to;
    this.step = step;
    this.slides.forEach((s, k) => { s.toggleAttribute("data-on", k === this.at); s.inert = k !== this.at; });
    this.ground();
    this.steps().forEach((e, k) => e.classList.toggle("af-wait", k >= this.step));
    this.shadow.querySelector(".n")!.textContent = `${this.at + 1} / ${this.slides.length}`;
    this.shadow.querySelector<HTMLElement>(".track")!.style.width = `${((this.at + 1) / this.slides.length) * 100}%`;
    if (location.hash.slice(1) !== String(this.at + 1) && af?.mode !== "proof") history.replaceState(null, "", `#${this.at + 1}`);
    if (this.leading && tell) this.room.set({ lead: true, at: this.at, step: this.step });
    if (moved && !this.hasAttribute("overview")) this.enter(this.slides[this.at], this.begun ? was : undefined, back);
    this.begun = true;
    this.dispatchEvent(new CustomEvent("slide", { detail: { index: this.at, step: this.step }, bubbles: true }));
    this.draw2();
  }
  private key(e: KeyboardEvent) {
    if ((e.target as Element)?.closest?.("input,textarea,select,[contenteditable]") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(k)) { if (k === "Enter" && this.hasAttribute("overview")) return; if ((k === " " || k === "Enter") && (e.target as Element)?.closest?.("button,a")) return; e.preventDefault(); this.go(1); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(k)) { e.preventDefault(); this.go(-1); }
    else if (k === "Home") this.show(0); else if (k === "End") this.show(this.slides.length - 1);
    else if (k === "o" || k === "O" || (k === "Escape" && this.hasAttribute("overview"))) this.overview();
    else if (k === "p" || k === "P") this.present(); else if (k === "f" || k === "F") this.full(); else if (k === "l" || k === "L") this.lead();
  }
  private full() { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}); }
  overview() { this.toggleAttribute("overview"); this.stacked = this.hasAttribute("overview") && this.upright(); this.lay(); if (this.hasAttribute("overview")) this.slides[this.at]?.scrollIntoView({ block: "center" }); }
  private lay(): void {
    const on = this.hasAttribute("overview");
    if (!on) { this.slides.forEach((s) => s.removeAttribute("style-af")); this.slides.forEach((s) => { for (const p of ["transform", "transform-origin", "visibility", "opacity", "cursor", "pointer-events"]) s.style.removeProperty(p); s.inert = s !== this.slides[this.at]; }); this.stage.style.height = `${H}px`; this.stage.style.cssText = ""; return this.fit(); }
    const w = this.clientWidth, gap = this.stacked ? 8 : 18, wide = (k: number) => (w - gap * (k + 1)) / k;
    let n = Math.max(1, Math.round(w / 340));
    if (this.snug) for (n = 1; n < 8 && Math.ceil(this.slides.length / n) * ((wide(n) * H) / W + gap) + gap > this.clientHeight; ) n++;
    const cw = wide(n), k = cw / W, ch = H * k;
    this.stage.style.cssText = `left:0;top:0;transform:none;width:${w}px;height:${Math.ceil(this.slides.length / n) * (ch + gap) + gap}px`;
    this.slides.forEach((s, i) => { s.inert = false; s.style.transformOrigin = "0 0"; s.style.transform = `translate(${gap + (i % n) * (cw + gap)}px,${gap + Math.floor(i / n) * (ch + gap)}px) scale(${k})`; s.style.visibility = "visible"; s.style.opacity = "1"; s.style.cursor = "pointer"; s.querySelectorAll(".af-wait").forEach((e) => e.classList.remove("af-wait")); });
  }

  /** The speaker's own window: this slide, the next one, notes and a clock. */
  private present() {
    if (this.second && !this.second.closed) return this.second.focus();
    const w = (this.second = window.open("", "", "width=1100,height=720"));
    if (!w) return;
    this.began = Date.now();
    w.document.title = `Presenter: ${document.title}`;
    w.document.head.innerHTML = `<style>body{margin:0;display:grid;grid-template:auto 1fr/1.6fr 1fr;gap:20px;height:100vh;box-sizing:border-box;padding:20px;background:#17181c;color:#f1f2f5;font:20px/1.5 system-ui}header{grid-column:1/-1;display:flex;justify-content:space-between;font-variant-numeric:tabular-nums}.v{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:6px;background:#000}.v>div{position:absolute;inset:0;width:${W}px;height:${H}px;transform-origin:0 0}#notes{overflow:auto;font-size:24px;white-space:pre-line}h2{font-size:15px;margin:0 0 8px;color:#a3a8b4}</style>`;
    for (const x of document.querySelectorAll("style,link[rel=stylesheet]")) w.document.head.append(w.document.importNode(x, true));
    w.document.body.innerHTML = `<header><b id="n"></b><span id="t"></span></header><div><h2>Now</h2><div class="v" id="a"></div></div><div style="display:flex;flex-direction:column;min-height:0"><h2>Next</h2><div class="v" id="b"></div><h2 style="margin-top:20px">Notes</h2><div id="notes"></div></div>`;
    w.addEventListener("keydown", (e) => this.key(e));
    const tick = setInterval(() => { if (w.closed) return clearInterval(tick); const s = Math.floor((Date.now() - this.began) / 1000); w.document.getElementById("t")!.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 500);
    this.draw2();
  }
  private draw2() {
    const w = this.second;
    if (!w || w.closed) return;
    w.document.getElementById("n")!.textContent = `${this.at + 1} / ${this.slides.length}`;
    w.document.getElementById("notes")!.textContent = this.slides[this.at].querySelector(".notes")?.textContent?.trim() || "No notes for this slide.";
    for (const [id, i] of [["a", this.at], ["b", this.at + 1]] as const) { const box = w.document.getElementById(id)!; box.replaceChildren(); const src = this.slides[i]; if (!src) continue; const c = w.document.importNode(src, true) as HTMLElement; mirror(src, c); c.style.cssText += `;box-sizing:border-box;width:${W}px;height:${H}px;display:flex;flex-direction:column;padding:104px 120px;font-size:36px;line-height:1.4;overflow:hidden;background:var(--bg);color:var(--ink)`; const d = w.document.createElement("div"); d.append(c); box.append(d); d.style.transform = `scale(${box.clientWidth / W})`; }
  }

  // ---- For proofs and exports ----------------------------------------------------------------------
  /** Checks every slide for content past its edges, then leaves the overview showing for the picture. */
  proof() {
    this.setAttribute("still", "");
    const over: { n: number; by: number; what: string }[] = [], was = this.at;
    this.stage.style.transform = "none";
    this.slides.forEach((s, i) => {
      this.show(i, 99, false);
      const base = s.getBoundingClientRect();
      let worst = { by: 0, what: "" };
      for (const e of s.querySelectorAll<HTMLElement>("*")) {
        if (e.closest(".notes,[data-bleed],[aria-hidden=true]")) continue;
        const plot = e.tagName === "AF-CHART" ? e.shadowRoot?.querySelector("svg") : null, own = !plot && [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
        if (!own && !plot && !/^(IMG|SVG|CANVAS|VIDEO|TABLE|AF-CHART)$/i.test(e.tagName)) continue;
        const rg = document.createRange(); rg.selectNodeContents(e);
        const r = own ? rg.getBoundingClientRect() : (plot ?? e).getBoundingClientRect();
        if (!r.width) continue;
        // Measured to the letters, not to the taller line box around them.
        const air = own ? Math.max(0, (rg.getClientRects()[0].height - parseFloat(getComputedStyle(e).fontSize) * 0.86) / 2) : 0;
        const by = Math.max(r.right - base.right, r.bottom - air - base.bottom + (plot && (s.dataset.foot || s.dataset.n) ? 62 : 0), base.left - r.left, base.top - r.top - air);
        if (by > Math.max(4, worst.by)) worst = { by: Math.round(by), what: plot ? `the chart "${e.getAttribute("label") ?? e.getAttribute("type") ?? ""}"${s.dataset.foot ? " (over the running line at the foot)" : ""}` : `${e.tagName.toLowerCase()} "${(e.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 40)}"` };
      }
      if (worst.by) over.push({ n: i + 1, ...worst });
    });
    this.show(was, 99, false);
    this.snug = true;
    this.toggleAttribute("overview", true);
    this.lay();
    // A grey nobody designs with, so every slide's edges show.
    this.style.setProperty("background-color", "#6f6a6b");
    return { slides: this.slides.length, over, dull: this.dull() };
  }
  /** What makes a deck correct and forgettable. */
  private dull() {
    const out: string[] = [], boxes = (s: HTMLElement) => [...s.querySelectorAll<HTMLElement>("div,i,span,b")].filter((e) => !e.closest(".notes,.af-logo") && !e.textContent!.trim() && e.offsetWidth * e.offsetHeight > 400 && !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(getComputedStyle(e).backgroundColor)).length > 3, seen = (s: HTMLElement) => !!s.querySelector("af-art,img,video,canvas,af-chart,figure,svg:not(.af-logo svg)") || boxes(s), ground = (s: HTMLElement) => getComputedStyle(s).backgroundColor, words = (s: HTMLElement) => { const c = s.cloneNode(true) as HTMLElement; c.querySelectorAll(".notes,af-chart,svg,table").forEach((e) => e.remove()); return (c.textContent?.match(/\S+/g) ?? []).length; };
    const at = (l: number[]) => (l.length === 1 ? `Slide ${l[0]}` : `Slides ${l.slice(0, -1).join(", ")} and ${l.at(-1)}`);
    if (this.slides[0] && !seen(this.slides[0])) out.push("The cover is words on a flat colour. It's the slide people look at longest: put a drawing behind the title (<af-art>, first thing in the section), a picture, or the one figure the talk is about.");
    let run: number[] = [], most: number[] = [];
    this.slides.forEach((s, i) => { const plain = !seen(s) && !/^(number|actions)$/.test(s.dataset.layout ?? ""), same = i > 0 && ground(this.slides[i - 1]) === ground(s); run = plain ? (same && run.length ? [...run, i + 1] : [i + 1]) : []; if (run.length > most.length) most = run; });
    if (most.length >= 3) out.push(`Slides ${most[0]} to ${most.at(-1)} are words on the same ground. Draw one of them (a chart, a diagram, the thing itself), and give another a tone of its own: data-tone="band", "accent" or "dark".`);
    const long = this.slides.flatMap((s, i) => (words(s) > 62 ? [i + 1] : []));
    if (long.length) out.push(`${at(long)} ${long.length === 1 ? "has" : "have"} more words than people read while someone talks. Keep the claim and the proof; move the rest to <aside class="notes">.`);
    return out;
  }
  /** Hides a slide's words and returns them with their positions, so they can go back on top as real text. */
  capture(i: number) {
    this.setAttribute("still", "");
    this.bar.hidden = true;
    this.shadow.querySelector<HTMLElement>(".track")!.style.display = "none";
    document.querySelectorAll("[data-af-hid]").forEach((e) => { (e as HTMLElement).style.removeProperty("color"); (e as HTMLElement).style.removeProperty("-webkit-text-fill-color"); e.removeAttribute("data-af-hid"); });
    this.show(i, 99, false);
    const s = this.slides[i], base = s.getBoundingClientRect(), k = W / base.width, texts: any[] = [];
    const cv = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const hex = (c: string) => { cv.fillStyle = "#000"; cv.clearRect(0, 0, 1, 1); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); return [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, "0")).join(""); };
    const inline = (e: Element) => /^(inline|contents)/.test(getComputedStyle(e).display) && !/inline-(block|flex|grid)/.test(getComputedStyle(e).display);
    const visit = (e: HTMLElement) => {
      if (e.matches(".notes,svg,canvas,af-chart,video,script,style")) return;
      const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.nodeValue!.trim());
      if (!own || ![...e.children].every(inline)) { for (const c of e.children) visit(c as HTMLElement); if (!own) return; }
      const cs = getComputedStyle(e), rg = document.createRange();
      rg.selectNodeContents(e);
      const r = rg.getBoundingClientRect(), box = e.getBoundingClientRect(), size = parseFloat(cs.fontSize);
      if (!r.width || cs.visibility === "hidden") return;
      const runs: any[] = [];
      const add = (n: Node, st: CSSStyleDeclaration) => { if (n.nodeType === 3) { let t = n.nodeValue!.replace(/\s+/g, " "); if (st.textTransform === "uppercase") t = t.toUpperCase(); if (t) runs.push({ text: t, bold: Number(st.fontWeight) >= 600, italic: st.fontStyle === "italic", color: hex(st.color) }); } else if (n.nodeName === "BR") { if (runs.length) runs.at(-1).br = true; } else if (n instanceof HTMLElement) n.childNodes.forEach((c) => add(c, getComputedStyle(n))); };
      e.childNodes.forEach((n) => add(n, cs));
      if (runs.length) { runs[0].text = runs[0].text.trimStart(); runs.at(-1).text = runs.at(-1).text.trimEnd(); }
      const lh = parseFloat(cs.lineHeight) || size * 1.2, lines = Math.max(1, Math.round((r.height * k) / lh)), align = cs.textAlign === "center" ? "center" : /right|end/.test(cs.textAlign) ? "right" : "left";
      texts.push({ x: (Math.max(box.left, align === "left" ? r.left : box.left) - base.left) * k, y: (r.top - base.top) * k, w: (lines > 1 || align !== "left" ? box.width : r.width) * k, h: r.height * k, size, leading: lh / size, lines, align, tracking: parseFloat(cs.letterSpacing) || 0, font: cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(), runs });
      e.dataset.afHid = "";
      e.style.setProperty("color", "transparent", "important");
      e.style.setProperty("-webkit-text-fill-color", "transparent", "important");
    };
    for (const c of s.children) visit(c as HTMLElement);
    return { texts, notes: s.querySelector(".notes")?.textContent?.trim() ?? "" };
  }
}
/** Charts and drawings keep their insides to themselves, so a copy for the speaker's window needs them brought along. */
function mirror(from: Element, to: Element) {
  const a = from.querySelectorAll("*"), b = to.querySelectorAll("*");
  a.forEach((e, i) => {
    const r = e.shadowRoot, t = b[i]; if (!r || !t || t.shadowRoot) return;
    const s = t.attachShadow({ mode: "open" }), rules = r.adoptedStyleSheets.flatMap((x) => [...x.cssRules].map((q) => q.cssText)).join("");
    s.innerHTML = `<style>${rules}</style>${r.innerHTML}`;
    r.querySelectorAll("canvas").forEach((c, k) => { const d = s.querySelectorAll("canvas")[k]; if (d) d.getContext("2d")?.drawImage(c, 0, 0); });
  });
}
define("af-deck", Deck);
