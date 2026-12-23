import { af, css, define, dress, h, later, lum, measure, parsed, rgb, unquote } from "./_base.ts";
import { clean, shared, type Item } from "./_shared.ts";
import { glyph } from "./_surface.ts";
import { STACK, stack } from "./_stack.ts";
import "./art.ts";
import "./chart.ts";

/**
 * <af-doc>: a document people write together, right in the page. Its content is ordinary HTML, one
 * record per block, so two people in different paragraphs never get in each other's way.
 */
interface Block extends Item { html: string; pos: number }
const D = { bold: "M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z", italic: "M14 5h-4M14 19h-4M13 5l-3 14", link: "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1", h2: "M6 5v14M18 5v14M6 12h12", h3: "M5 6v12M13 6v12M5 12h8M17 10l2-1v9", ul: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01", ol: "M10 6h10M10 12h10M10 18h10M4 5l1.500-1v5M4 13.500c0-2 3-2 3 0 0 1-3 2-3 3.500h3", todo: "M4 5h5v5H4zM4 15l2 2 3-4M13 7h7M13 16h7", quote: "M9 7c-3 1-4 3-4 6v4h5v-5H7M19 7c-3 1-4 3-4 6v4h5v-5h-3", mark: "M4 20h7M14 4l6 6-8 7H8v-4z", note: "M4 5h16v14H4zM8 10h8M8 14h5", table: "M4 5h16v14H4zM4 10h16M10 5v14", image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01", hr: "M4 12h16", p: "M10 20V4h8M14 4v16M10 12a4 4 0 0 1 0-8" };
const TOOLS: [keyof typeof D, string][] = [["bold", "Bold (Ctrl+B)"], ["italic", "Italic (Ctrl+I)"], ["mark", "Highlight"], ["link", "Link (Ctrl+K)"], ["h2", "Heading"], ["ul", "List"], ["quote", "Quote"]];
const ADD: [keyof typeof D, string, string][] = [["h2", "Heading", "##"], ["h3", "Small heading", "###"], ["ul", "List", "-"], ["ol", "Numbered list", "1."], ["todo", "To-do list", "[]"], ["note", "Callout", ""], ["quote", "Quote", ">"], ["table", "Table", ""], ["image", "Picture", ""], ["hr", "Divider", "---"]];

const LOOK = `
:where(body:has(>af-doc)){margin:0}
af-doc{--side:clamp(0px,(100vw - 760px)/2,210px);display:grid;grid-template-columns:[full-start] minmax(20px,1fr) [wide-start] minmax(0,var(--side)) [text-start] minmax(0,680px) [text-end] minmax(0,var(--side)) [wide-end] minmax(20px,1fr) [full-end];align-content:start;--top:clamp(40px,8vw,104px);padding:var(--top) 0 26vh;font:18px/1.62 var(--font-body);color:var(--ink);background:var(--bg);outline:none;overflow-wrap:break-word;caret-color:var(--accent-ink);counter-reset:fig}
af-doc>*{grid-column:text;min-width:0}af-doc>.wide{grid-column:wide}af-doc>.full{grid-column:full}
af-doc :is(h1,h2,h3,h4,p,ul,ol,dl,dd,blockquote,pre,table,figure){margin:0}
af-doc :is(h1,h2,h3,h4){font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);line-height:1.08;text-wrap:balance}
af-doc h1{font-size:calc(clamp(40px,3vw + 26px,68px)*var(--display-scale,1));line-height:1.02;max-width:15em}af-doc>h1,af-doc>header{grid-column:text-start/wide-end;margin-bottom:28px}af-doc>header>*+*{margin-top:22px}
af-doc h2{font-size:calc(31px*var(--display-scale,1));margin-top:72px;scroll-margin-top:40px}af-doc h3{font-size:calc(22px*var(--display-scale,1));margin-top:44px;line-height:1.18;scroll-margin-top:40px}af-doc h4{font-family:var(--font-body);font-size:18px;font-weight:680;letter-spacing:0;margin-top:32px}af-doc :is(h1,h2,h3,h4):first-child{margin-top:0}
af-doc>*+:is(p,ul,ol,dl){margin-top:20px}af-doc>:is(h2,h3,h4)+:is(p,ul,ol,dl){margin-top:14px}af-doc>*+:is(table,figure,aside,pre,blockquote,details,af-chart,af-art,af-stat,div,section){margin-top:36px}af-doc>:is(table,figure,aside,pre,blockquote,details,af-chart,af-art,div,section)+*{margin-top:36px}af-doc>*+h2,af-doc>:is(table,figure,aside,div)+h2{margin-top:72px}af-doc>*+h3{margin-top:44px}af-doc>details+details{margin-top:0}
af-doc .lead{font-size:clamp(20px,1vw + 15px,25px);line-height:1.42;text-wrap:pretty;max-width:31em}af-doc>.lead{margin-bottom:12px}
af-doc :is(.meta,.byline){display:flex;flex-wrap:wrap;gap:4px 28px;font-size:16px;line-height:1.5;color:var(--muted)}af-doc dl.meta{gap:18px 44px;padding:20px 0;border-block:1px solid var(--line)}af-doc dl.meta>div{display:block}af-doc dl.meta dt{font-size:14px}af-doc dl.meta dd{color:var(--ink);font-weight:600}
af-doc a{color:var(--accent-ink);text-underline-offset:.18em;text-decoration-thickness:1px}af-doc a:hover{text-decoration-thickness:2px}
af-doc :is(ul,ol){padding-left:1.35em}af-doc li{padding-left:.2em}af-doc li+li{margin-top:.45em}af-doc li>:is(ul,ol){margin-top:.45em}af-doc li::marker{color:var(--accent-ink);font-weight:650;font-variant-numeric:tabular-nums}
af-doc ul:has(>li>input[type=checkbox]){list-style:none;padding-left:0}af-doc li:has(>input[type=checkbox]){position:relative;padding-left:40px;min-height:28px}af-doc li>input[type=checkbox]{appearance:none;position:absolute;left:0;top:1px;width:26px;height:26px;margin:0;border:2px solid color-mix(in oklab,var(--ink) 45%,var(--bg));border-radius:min(var(--radius),7px);background:var(--bg);cursor:pointer}af-doc li>input[type=checkbox]:checked{background:var(--accent);border-color:var(--accent)}af-doc li>input[type=checkbox]:checked::after{content:"";position:absolute;left:7px;top:2px;width:6px;height:12px;border:solid var(--on-accent);border-width:0 3px 3px 0;transform:rotate(42deg)}af-doc li>input[type=checkbox]:focus-visible{outline:2px solid var(--accent-ink);outline-offset:2px}af-doc li:has(>input:checked){color:var(--muted);text-decoration:line-through;text-decoration-color:color-mix(in oklab,var(--muted) 60%,transparent)}
af-doc .huge{font-family:var(--font-display);font-weight:var(--display-weight);font-size:calc(clamp(84px,15vw,200px)*var(--display-scale,1)*var(--fit,1));line-height:.88;letter-spacing:-.035em;color:var(--accent-ink);font-variant-numeric:lining-nums;white-space:nowrap}af-doc>.huge{grid-column:text-start/wide-end;margin-top:52px}af-doc>.huge+*{margin-top:44px}af-doc .huge small{display:block;margin-top:32px;font:500 clamp(18px,1vw + 12px,23px)/1.4 var(--font-body);letter-spacing:0;color:var(--ink);white-space:normal;max-width:30em;text-wrap:pretty}
af-doc blockquote{position:relative;font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);font-size:calc(clamp(25px,1.4vw + 17px,36px)*var(--display-scale,1));line-height:1.16;text-wrap:balance;grid-column:text-start/wide-end;max-width:21em}af-doc blockquote::before{content:"\\201C";display:block;height:.46em;margin-left:-.04em;font-size:2.2em;line-height:1;color:var(--accent-ink)}af-doc blockquote>p+p{margin-top:.5em}af-doc blockquote :is(cite,footer,small){display:block;margin-top:.9em;font:500 16px/1.4 var(--font-body);letter-spacing:0;color:var(--muted)}
af-doc aside{padding:24px 28px;background:color-mix(in oklab,var(--k,var(--accent)) 11%,var(--bg));border-radius:min(var(--radius),16px)}af-doc aside>*+*{margin-top:10px}af-doc aside>:is(b,strong,h3,h4):first-child{display:block;margin:0;font:var(--display-weight) calc(20px*var(--display-scale,1))/1.2 var(--font-display);letter-spacing:var(--display-tracking)}af-doc aside[data-kind=good]{--k:var(--good)}af-doc aside[data-kind=warn]{--k:var(--warn)}af-doc aside[data-kind=bad]{--k:var(--bad)}af-doc aside[data-kind=plain]{--k:var(--ink)}af-doc aside[data-tone]{background:var(--bg)}
af-doc>*+.facts{margin-top:44px}af-doc>.facts+*{margin-top:44px}af-doc>header+h2{margin-top:52px}af-doc .facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:28px 36px;grid-column:text-start/wide-end}af-doc .facts>div{display:flex;flex-direction:column-reverse;justify-content:flex-end;gap:10px;padding-top:16px;border-top:2px solid var(--ink)}af-doc .facts :is(dd,b){font:var(--display-weight) calc(clamp(38px,3.4vw,52px)*var(--display-scale,1))/.95 var(--font-display);letter-spacing:var(--display-tracking);font-variant-numeric:lining-nums;white-space:nowrap}af-doc .facts :is(dd,b)[data-brief=long]{font-size:calc(26px*var(--display-scale,1));line-height:1.12;white-space:normal;overflow-wrap:anywhere;text-wrap:balance}af-doc .facts :is(dt,span){font-size:16px;line-height:1.4;color:var(--muted)}
af-doc table{width:100%;border-collapse:collapse;font-size:16.5px;line-height:1.45;font-variant-numeric:tabular-nums lining-nums}af-doc :is(th,td){text-align:left;vertical-align:baseline;padding:13px 24px 13px 0;border-bottom:1px solid var(--line)}af-doc :is(th,td):last-child{padding-right:0}af-doc thead :is(th,td){font-size:14.5px;font-weight:600;line-height:1.3;color:var(--muted);vertical-align:bottom;border-bottom:2px solid var(--ink)}af-doc tbody th{font-weight:640}af-doc tfoot :is(th,td){font-weight:680;border-bottom:0;border-top:2px solid var(--ink)}af-doc :is(th,td):is(.num,[data-num]){text-align:right;white-space:nowrap}af-doc tr[data-hot]>*{background:color-mix(in oklab,var(--accent) 13%,var(--bg));font-weight:640}af-doc tr[data-hot]>:first-child{box-shadow:-14px 0 0 color-mix(in oklab,var(--accent) 13%,var(--bg))}af-doc tr[data-hot]>:last-child{box-shadow:14px 0 0 color-mix(in oklab,var(--accent) 13%,var(--bg))}af-doc caption{text-align:left;font-size:15px;color:var(--muted);padding-bottom:12px}
af-doc figure>:is(img,svg){display:block;width:100%;height:auto}af-doc img{max-width:100%;border-radius:min(var(--radius),12px)}af-doc :is(figure,div).full img{border-radius:0}af-doc figcaption{margin-top:14px;font-size:15px;line-height:1.45;color:var(--muted);max-width:44em}af-doc .full>figcaption{padding-inline:20px}
af-doc af-art{position:relative;inset:auto;height:clamp(200px,28vw,380px);border-radius:min(var(--radius),16px);overflow:hidden}af-doc af-art.full{border-radius:0}af-doc>af-art.full:first-child{margin-top:calc(var(--top)*-1);margin-bottom:clamp(32px,5vw,64px)}
af-doc pre{padding:20px 24px;background:color-mix(in oklab,var(--ink) 6%,var(--bg));border-radius:min(var(--radius),12px);overflow:auto;font:15px/1.55 var(--font-mono);tab-size:2}af-doc pre[data-label]::before{content:attr(data-label);display:block;margin-bottom:12px;font:600 14px/1.3 var(--font-body);color:var(--muted)}af-doc :is(code,kbd){font-family:var(--font-mono);font-size:.9em}af-doc :not(pre)>code{padding:.12em .38em;border-radius:5px;background:color-mix(in oklab,var(--ink) 8%,var(--bg))}af-doc kbd{padding:.12em .5em;border-radius:6px;border:1px solid var(--line);border-bottom-width:2px;background:var(--surface)}
af-doc mark{background:color-mix(in oklab,var(--accent) 26%,var(--bg));color:inherit;padding:.06em .16em;border-radius:3px;box-decoration-break:clone;-webkit-box-decoration-break:clone}af-doc :is(sup,sub){font-size:.7em;line-height:0}
af-doc hr{border:0;height:1px;background:var(--line);margin:64px 0 0}af-doc hr+*{margin-top:44px!important}
af-doc details{border-top:1px solid var(--line);padding:16px 0}af-doc>details:last-of-type{border-bottom:1px solid var(--line)}af-doc summary{font-weight:640;cursor:pointer;list-style:none;padding-right:32px;position:relative}af-doc summary::-webkit-details-marker{display:none}af-doc summary::after{content:"";position:absolute;right:8px;top:.5em;width:8px;height:8px;border:solid var(--muted);border-width:0 2px 2px 0;transform:rotate(45deg)}af-doc details[open]>summary::after{transform:translateY(4px) rotate(-135deg)}af-doc details>*+*{margin-top:12px}
af-doc .cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:28px 44px}af-doc .cols>*{margin:0;min-width:0}@media(min-width:960px){af-doc>.cols:has(>:nth-child(3):last-child){grid-column:text-start/wide-end;grid-template-columns:repeat(3,minmax(0,1fr))}}af-doc .cols>*>*+*{margin-top:12px}
af-doc .side{font-size:15px;line-height:1.5;color:var(--muted);padding:0;background:none}
af-doc [data-tone]:not(aside){padding:clamp(28px,5vw,64px)}af-doc>.full[data-tone]{padding-block:clamp(48px,7vw,96px);padding-inline:max(20px,calc(50% - 340px))}
/* It opens on a band of the page's big colour, edge to edge, with the title and what it comes to. */
af-doc:not([paper],[plain])>:is(header,h1):first-child{grid-column:full;margin-top:calc(var(--top)*-1);margin-bottom:clamp(36px,5vw,64px);padding-block:clamp(56px,8vw,120px) clamp(44px,5.500vw,80px);print-color-adjust:exact;-webkit-print-color-adjust:exact}
af-doc:not([paper],[plain])>h1:first-child{max-width:none;padding-inline:max(20px,calc(50% - 340px))}
af-doc:not([paper],[plain])>header:first-child{display:grid;grid-template-columns:subgrid;padding-inline:0}af-doc:not([paper],[plain])>header:first-child>*{grid-column:text-start/wide-end;min-width:0}
af-doc:not([paper],[plain])>:is(header,h1):first-child:is(h1),af-doc:not([paper],[plain])>header:first-child h1{font-size:calc(clamp(42px,4.200vw + 22px,88px)*var(--display-scale,1));line-height:.98}af-doc:not([paper])>h1[data-brief],af-doc:not([paper],[plain])>:is(header,h1):first-child:is(h1)[data-brief],af-doc:not([paper])>header:first-child h1[data-brief][data-brief]{font-size:calc(clamp(52px,6vw + 26px,128px)*var(--display-scale,1));line-height:.94;max-width:none}
af-doc:not([paper],[plain])>header:first-child>af-art{grid-column:full;margin:calc(clamp(56px,8vw,120px)*-1) 0 clamp(20px,3vw,40px);height:clamp(150px,20vw,300px);border-radius:0}
@media(min-width:1140px){af-doc>.side{grid-column:text-end/wide-end;height:0;margin:0!important;padding-left:36px;overflow:visible}af-doc>.side+:is(p,ul,ol):not(.huge){margin-top:20px}}
af-doc[empty]::before{content:attr(placeholder);grid-column:text;position:absolute;color:var(--muted);pointer-events:none}
${STACK.replace(/(^|[}\n])table/g, "$1af-doc table")}
@media(max-width:600px){af-doc{font-size:17px;--top:36px}af-doc h2{margin-top:56px;font-size:calc(27px*var(--display-scale,1))}af-doc>*+h2{margin-top:56px}af-doc aside{padding:20px 20px}af-doc table{display:block;overflow-x:auto}af-doc :is(th,td){padding-right:18px}af-doc .facts{grid-template-columns:1fr 1fr;gap:24px}}
af-doc[paper]{--side:clamp(0px,(100vw - 760px)/2,64px);max-width:900px;margin:clamp(0px,5vw,64px) auto;padding:clamp(32px,8vw,96px) 0;box-shadow:0 0 0 1px var(--line),0 30px 60px -30px rgba(10,10,20,.35)}body:has(>af-doc[paper]){background:color-mix(in oklab,var(--ink) 8%,var(--bg))!important}
/* On paper: the sheet's own edges are the page's edges, so the opening band still reaches them. */
@media print{@page{margin:15mm 0 14mm}@page :first{margin-top:0}
af-doc,af-doc[paper]{--gut:17mm;display:block;max-width:none;margin:0;padding:15mm var(--gut) 0;font-size:10.5pt;line-height:1.5;box-shadow:none}body:has(>af-doc[paper]){background:none!important}
af-doc>*,af-doc>:is(h1,header,blockquote,.facts,.huge){max-width:none;margin-inline:0}af-doc p{orphans:3;widows:3}
af-doc:not([paper],[plain])>:is(header,h1):first-child{display:block;margin:-15mm calc(var(--gut)*-1) 10mm;padding:17mm var(--gut) 11mm}
af-doc:not([paper],[plain])>header:first-child>af-art{margin:-17mm calc(var(--gut)*-1) 9mm;height:44mm}
af-doc:not([paper],[plain])>:is(header,h1):first-child:is(h1),af-doc:not([paper],[plain])>header:first-child h1,af-doc h1,af-doc:not([paper])>header:first-child h1[data-brief][data-brief],af-doc:not([paper],[plain])>h1:first-child[data-brief][data-brief]{font-size:calc(33pt*var(--display-scale,1));max-width:14em}af-doc .lead{font-size:13pt;max-width:36em}
af-doc h2,af-doc>*+h2,af-doc>:is(table,figure,aside,div)+h2,af-doc>header+h2{font-size:calc(17pt*var(--display-scale,1));margin-top:10mm}af-doc h3,af-doc>*+h3{font-size:calc(12.5pt*var(--display-scale,1));margin-top:7mm}
af-doc>*+:is(table,figure,aside,pre,blockquote,details,af-chart,af-art,af-stat,div,section),af-doc>:is(table,figure,aside,pre,blockquote,details,af-chart,af-art,div,section)+*{margin-top:6.500mm}
af-doc :is(table,.meta,.byline,.facts dt,.facts span,.side,pre){font-size:9.5pt}af-doc :is(thead th,thead td,figcaption,caption,dl.meta dt){font-size:8.5pt}af-doc :is(th,td){padding-block:2.100mm}af-doc .facts{grid-template-columns:repeat(auto-fit,minmax(34mm,1fr))}af-doc .facts :is(dd,b){font-size:calc(24pt*var(--display-scale,1))}af-doc .huge{font-size:calc(66pt*var(--display-scale,1)*var(--fit,1))}af-doc .huge small{font-size:12pt;margin-top:5mm}af-doc blockquote{font-size:calc(17pt*var(--display-scale,1));max-width:26em}af-doc aside{padding:5mm 6mm}
af-doc>.full{margin-inline:calc(var(--gut)*-1)}af-doc>.full[data-tone]{padding:10mm var(--gut)}af-doc af-art{height:52mm}af-doc .side{height:auto;padding:0;margin-top:3mm!important}
af-doc :is(figure,aside,blockquote,.facts,.huge,.cols>*,li,tr){break-inside:avoid}af-doc :is(h1,h2,h3,h4,summary,figcaption+*){break-after:avoid}af-doc :is(table,details,section){break-inside:auto}af-doc summary::after{display:none}
af-doc,af-doc *{print-color-adjust:exact;-webkit-print-color-adjust:exact}
/* A page colour that is nearly white would only print as a grey box with white strips round it. */
af-doc[data-pale],body:has(>af-doc[data-pale]),html:has(>body>af-doc[data-pale]){background:#fff!important}}
@media(min-width:760px){af-doc :is(th,td)[data-brief]{white-space:nowrap}}af-doc :is(th,td)[data-brief=tiny]{white-space:nowrap}`;

class Doc extends HTMLElement {
  private data!: ReturnType<typeof shared<Block>>;
  private dirty = false;
  private ui!: HTMLElement;
  private bar!: HTMLElement;
  private menu!: HTMLElement;
  private grid!: HTMLElement;
  private marks!: HTMLElement;
  private toc!: HTMLElement;
  private room: any;
  private state!: HTMLElement;
  /** Charts and drawings as they were written, since they change their own insides once they're on the page. */
  private wrote = new WeakMap<Element, string>();
  connectedCallback() {
    if (this.data) return;
    dress("doc", LOOK);
    measure();
    // A chart empties itself once it has read its data, and with the scripts at the end of the page it gets there first.
    const note = () => { for (const x of this.querySelectorAll<HTMLElement>("*")) if (x.tagName.startsWith("AF-") && !this.wrote.has(x)) { const src = (x as any).source as string | undefined, c = x.cloneNode(true) as HTMLElement; if (src && !c.textContent!.trim()) c.textContent = src; this.wrote.set(x, c.outerHTML); } };
    note();
    parsed(() => { note(); this.start(); });
  }
  private start() {
    this.querySelectorAll("blockquote").forEach(unquote);
    const gone = new Set<string>(), seed: Block[] = [...this.children].filter((c) => !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)).map((c, i) => ({ id: `b${i}`, html: clean(this.plain(c).outerHTML, gone), pos: i + 1 }));
    if ([...this.children].some((c) => c.tagName === "SCRIPT")) gone.add("<script>");
    if (gone.size) console.error(`af-doc: ${[...gone].join(", ")} can't live inside a document people edit, so it was left out. Put it before or after <af-doc>.`);
    this.replaceChildren();
    // The controls live apart from the page's own styles, and outside what's being edited.
    this.ui = h("div", { class: "af-doc-ui", contenteditable: "false" });
    this.ui.attachShadow({ mode: "open" });
    css(this.ui as any, `:host{all:initial;font-family:var(--font-body)}.bar,.menu,.grid{position:absolute;z-index:60;display:none;gap:2px;padding:5px;border-radius:13px;background:var(--bg);color:var(--ink);box-shadow:0 0 0 1px var(--line),0 14px 34px -10px rgba(10,10,20,.38)}button{all:unset;box-sizing:border-box;display:grid;place-items:center;min-width:38px;height:38px;border-radius:9px;cursor:pointer;font:550 15px/1.2 var(--font-body)}button:hover,button.on{background:color-mix(in oklab,var(--ink) 9%,transparent)}button:focus-visible{outline:2px solid var(--accent-ink);outline-offset:-2px}
.menu{width:264px;max-height:330px;overflow:auto;box-sizing:border-box}.menu button{display:grid;grid-template-columns:34px 1fr auto;justify-items:start;width:100%;height:42px;padding:0 12px 0 6px}.menu svg{justify-self:center}.menu kbd{font:13px var(--font-mono);color:var(--muted)}.grid button{padding:0 12px;font-size:14px}
.who{position:absolute;padding:2px 9px;border-radius:99px;background:var(--k);color:#fff;font:600 12px/1.5 var(--font-body);pointer-events:none;transform:translateX(-100%);white-space:nowrap;z-index:50}.state{position:fixed;right:16px;bottom:14px;font:14px/1.4 var(--font-body);color:var(--muted);background:color-mix(in oklab,var(--bg) 88%,transparent);padding:4px 11px;border-radius:99px}.state:empty{display:none}
nav{display:none}@media(min-width:1180px){nav.on{display:block;position:fixed;z-index:1;left:max(28px,calc(50vw - 640px));top:max(104px,14vh);width:min(230px,calc(50vw - 390px));max-height:72vh;overflow:auto;scrollbar-width:none;transition:opacity .25s}nav.off{opacity:0;pointer-events:none}}nav a{display:block;padding:6px 0;color:var(--muted);text-decoration:none;font:15px/1.35 var(--font-body);text-wrap:pretty}nav a:hover{color:var(--ink)}nav a.on{color:var(--ink);font-weight:660}nav a:focus-visible{outline:2px solid var(--accent-ink);outline-offset:2px;border-radius:4px}
@media print{*{display:none!important}}`);
    this.bar = h("div", { class: "bar", role: "toolbar", "aria-label": "Format" }, ...TOOLS.map(([id, label]) => h("button", { title: label, "aria-label": label, onpointerdown: (e: Event) => { e.preventDefault(); this.format(id); } }, glyph(D[id]))));
    this.grid = h("div", { class: "grid", role: "toolbar", "aria-label": "Table" }, ...([["Add row", "r+"], ["Add column", "c+"], ["Remove row", "r-"], ["Remove column", "c-"]] as const).map(([label, op]) => h("button", { onpointerdown: (e: Event) => { e.preventDefault(); this.cells(op); } }, label)));
    this.menu = h("div", { class: "menu", role: "listbox", "aria-label": "Add" });
    this.marks = h("div");
    this.toc = h("nav", { "aria-label": "Contents" });
    this.state = h("div", { class: "state", role: "status" });
    this.ui.shadowRoot!.append(this.toc, this.bar, this.grid, this.menu, this.marks, this.state);
    document.body.append(this.ui);
    this.setAttribute("placeholder", this.getAttribute("placeholder") ?? "Write something, or type / to add something");
    this.data = shared<Block>(this.getAttribute("collection") ?? "doc", () => seed, (_, mine) => { if (!mine) this.draw(); });
    for (const b of seed) this.data.items.set(b.id, b);
    this.draw();
    const allow = () => { const on = this.data.canWrite && !this.hasAttribute("readonly"); if (on) { this.setAttribute("contenteditable", "true"); this.setAttribute("role", "textbox"); this.setAttribute("aria-multiline", "true"); if (!this.hasAttribute("aria-label")) this.setAttribute("aria-label", document.title || "Document"); } else { this.removeAttribute("contenteditable"); this.removeAttribute("role"); } this.spellcheck = on; };
    af.ready.then(() => { allow(); this.meet(); });
    af._.hear("me", allow);
    const save = later(() => this.save(), 350);
    this.addEventListener("input", (e) => { this.shortcut(e as InputEvent); this.dirty = true; this.state.textContent = "Saving…"; this.hollow(); this.slash(); save(); });
    this.addEventListener("blur", () => { if (this.dirty) save.now(); setTimeout(() => this.shut(), 120); });
    addEventListener("pagehide", () => { if (this.dirty) save.now(); });
    this.addEventListener("change", (e) => { const b = e.target as HTMLInputElement; if (b.type === "checkbox") { b.toggleAttribute("checked", b.checked); this.dirty = true; save(); } });
    this.addEventListener("paste", (e) => { e.preventDefault(); const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith("image/")); if (f) return this.picture(f); const html = e.clipboardData?.getData("text/html"); html ? document.execCommand("insertHTML", false, clean(html)) : document.execCommand("insertText", false, e.clipboardData?.getData("text/plain") ?? ""); });
    this.addEventListener("dragover", (e) => { if ([...(e.dataTransfer?.items ?? [])].some((i) => i.kind === "file")) e.preventDefault(); });
    this.addEventListener("drop", (e) => { const f = [...(e.dataTransfer?.files ?? [])].find((x) => x.type.startsWith("image/")); if (!f || !this.isContentEditable) return; e.preventDefault(); const at = document.caretRangeFromPoint?.(e.clientX, e.clientY); if (at) { getSelection()?.removeAllRanges(); getSelection()?.addRange(at); } this.picture(f); });
    this.addEventListener("keydown", (e) => this.key(e));
    this.addEventListener("click", (e) => { const a = (e.target as Element).closest("a"); if (a && this.isContentEditable && !(e.metaKey || e.ctrlKey) && !a.getAttribute("href")?.startsWith("#")) e.preventDefault(); });
    document.addEventListener("selectionchange", () => this.float());
    addEventListener("scroll", () => this.here(), { passive: true });
    addEventListener("resize", () => { this.fold(); this.mark(); this.here(); });
    document.fonts?.ready.then(() => this.fold());
    try { document.execCommand("defaultParagraphSeparator", false, "p"); } catch {}
  }
  private key(e: KeyboardEvent) {
    const m = e.metaKey || e.ctrlKey, b = this.block(), td = this.cell();
    if (this.menu.style.display === "block") {
      const l = [...this.menu.querySelectorAll("button")], i = l.findIndex((x) => x.classList.contains("on"));
      if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); l[i]?.classList.remove("on"); const n = l[(i + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length]; n?.classList.add("on"); n?.scrollIntoView({ block: "nearest" }); return; }
      if ((e.key === "Enter" || e.key === "Tab") && l[i]) { e.preventDefault(); this.add(l[i].dataset.id as keyof typeof D); return; }
      if (e.key === "Escape") { e.preventDefault(); this.shut(); return; }
    }
    if (m && e.key.toLowerCase() === "k") { e.preventDefault(); e.stopPropagation(); this.format("link"); return; }
    // Alt with an arrow carries the whole block up or down.
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown") && b) { const to = e.key === "ArrowUp" ? b.previousElementSibling : b.nextElementSibling; e.preventDefault(); if (to) { const at = caret(b); e.key === "ArrowUp" ? to.before(b) : to.after(b); if (at !== null) place(b, at); this.moved(b); } return; }
    if (td && e.key === "Tab") { e.preventDefault(); const all = [...td.closest("table")!.querySelectorAll<HTMLElement>("th,td")], i = all.indexOf(td) + (e.shiftKey ? -1 : 1); if (i >= all.length) this.cells("r+"); const n = i >= all.length ? td.closest("table")!.rows[td.closest("table")!.rows.length - 1].cells[0] : all[i]; if (n) { getSelection()?.selectAllChildren(n); } return; }
    if (e.key === "Enter" && !e.shiftKey) {
      if (td) { e.preventDefault(); document.execCommand("insertLineBreak"); return; }
      // Leaving a callout or quote: Enter on an empty line steps out of it.
      const line = this.line();
      if (b && line && line !== b && /^(ASIDE|BLOCKQUOTE|HEADER)$/.test(b.tagName) && !line.textContent?.trim() && line === b.lastElementChild) { e.preventDefault(); line.remove(); const p = h("p"); p.innerHTML = "<br>"; b.after(p); place(p, 0); this.dispatchEvent(new InputEvent("input", { bubbles: true })); return; }
      if (/^H[1-6]$/.test(b?.tagName ?? "")) setTimeout(() => { const n = this.block(); if (n && /^H[1-6]$/.test(n.tagName) && !n.textContent) document.execCommand("formatBlock", false, "p"); });
    }
  }
  private hollow() { this.toggleAttribute("empty", !this.textContent?.trim() && !this.querySelector("img,hr,li,table,svg,af-chart,af-art")); }
  private block(): HTMLElement | null { let n: Node | null = getSelection()?.anchorNode ?? null; while (n && n.parentNode !== this) n = n.parentNode; return n as HTMLElement | null; }
  private line(): HTMLElement | null { const n = getSelection()?.anchorNode, e = n && (n.nodeType === 1 ? (n as Element) : n.parentElement); return (e?.closest("p,h1,h2,h3,h4,li,div") as HTMLElement | null) ?? null; }
  private cell(): HTMLTableCellElement | null { const n = getSelection()?.anchorNode, e = n && (n.nodeType === 1 ? (n as Element) : n.parentElement), c = e?.closest("td,th"); return c && this.contains(c) ? (c as HTMLTableCellElement) : null; }
  /** A copy of a block with its charts and drawings as they were written. */
  private plain(e: Element) {
    const c = e.cloneNode(true) as HTMLElement, from = [e, ...e.querySelectorAll("*")], to = [c, ...c.querySelectorAll("*")];
    let out = c;
    from.forEach((f, i) => { const w = this.wrote.get(f); if (!w) return; const t = document.createElement("template"); t.innerHTML = w; const n = t.content.firstElementChild as HTMLElement; if (to[i] === c) out = n; else to[i].replaceWith(n); });
    return out;
  }
  private bare(e: Element) {
    const out = this.plain(e);
    out.removeAttribute("data-b"); out.querySelectorAll("input[aria-label]").forEach((i) => i.removeAttribute("aria-label"));
    out.querySelectorAll("[contenteditable]").forEach((i) => i.removeAttribute("contenteditable"));
    for (const i of [out, ...out.querySelectorAll<HTMLElement>(".huge")]) if (i.classList.contains("huge")) { i.style.removeProperty("--fit"); if (!i.getAttribute("style")) i.removeAttribute("style"); }
    return clean(out.outerHTML);
  }

  private name() { for (const i of this.querySelectorAll<HTMLInputElement>("li>input[type=checkbox]")) i.setAttribute("aria-label", i.parentElement!.textContent?.trim() || "To do"); }
  private draw() {
    queueMicrotask(() => { this.name(); this.outline(); });
    const want = [...this.data.items.values()].sort((a, b) => a.pos - b.pos || (a.id < b.id ? -1 : 1)), here = this.contains(document.activeElement) || document.activeElement === this ? this.block() : null;
    if (this.dirty) return; // Finish saving first; the answer brings everyone's changes together.
    const have = new Map([...this.children].map((c) => [(c as HTMLElement).dataset.b, c as HTMLElement]));
    let prev: Element | null = null;
    for (const b of want) {
      let el = have.get(b.id);
      const same = el && this.bare(el) === clean(b.html);
      if (!same) {
        const t = document.createElement("template");
        t.innerHTML = clean(b.html);
        const fresh = (t.content.firstElementChild ?? h("p")) as HTMLElement;
        for (const x of [fresh, ...fresh.querySelectorAll<HTMLElement>("*")]) if (x.tagName.startsWith("AF-")) { this.wrote.set(x, x.outerHTML); x.setAttribute("contenteditable", "false"); } else if (x.tagName === "svg") x.setAttribute("contenteditable", "false");
        fresh.dataset.b = b.id;
        if (el) { const at = el === here ? caret(el) : null; el.replaceWith(fresh); if (at !== null) place(fresh, at); }
        el = fresh;
      }
      have.delete(b.id);
      const next: Element | null = prev ? prev.nextElementSibling : this.firstElementChild;
      if (next !== el) this.insertBefore(el!, next);
      prev = el!;
    }
    for (const el of have.values()) el.remove();
    this.hollow();
    this.fold.now();
    this.mark();
  }
  /** A contents list beside long documents, that follows along. toc="off" leaves it out, toc="on" insists. */
  private outline() {
    const ask = this.getAttribute("toc"), heads = [...this.querySelectorAll<HTMLElement>(":scope>h2,:scope>section>h2")], on = ask !== "off" && (ask !== null ? heads.length > 1 : heads.length > 3 && (this.textContent?.length ?? 0) > 3500) && !this.hasAttribute("paper");
    this.toc.className = on ? "on" : "";
    if (!on) return void this.toc.replaceChildren();
    this.toc.replaceChildren(...heads.map((x) => h("a", { href: `#${x.id || ""}`, onclick: (e: Event) => { e.preventDefault(); x.scrollIntoView({ behavior: "smooth", block: "start" }); } }, x.textContent?.trim() ?? "")));
    this.here();
  }
  private here() {
    if (!this.toc?.childElementCount) return;
    const heads = [...this.querySelectorAll<HTMLElement>(":scope>h2,:scope>section>h2")]; let at = 0;
    heads.forEach((x, i) => { if (x.getBoundingClientRect().top < innerHeight * 0.35) at = i; });
    [...this.toc.children].forEach((a, i) => a.classList.toggle("on", i === at));
    // It steps aside for anything that runs the full width.
    const r = this.toc.getBoundingClientRect();
    this.toc.classList.toggle("off", [...this.children].some((c) => { const b = c.getBoundingClientRect(); return b.left < r.right && b.top < r.bottom && b.bottom > r.top; }));
  }
  private moved(b: HTMLElement) {
    const at = (e: Element | null) => (e ? this.data.items.get((e as HTMLElement).dataset.b ?? "")?.pos : undefined), p = at(b.previousElementSibling), n = at(b.nextElementSibling), id = b.dataset.b;
    if (id && this.data.items.has(id)) this.data.run([{ id, set: { pos: p === undefined ? (n ?? 1) - 1 : n === undefined ? p + 1 : (p + n) / 2 } }]);
  }
  private save() {
    this.dirty = false;
    const ops: { id: string; set?: Partial<Block> | null; add?: Block }[] = [], seen = new Set<string>();
    // Loose text and line breaks at the top level become paragraphs.
    for (const n of [...this.childNodes]) if (n.nodeType === 3 && n.nodeValue!.trim()) { const p = h("p"); n.replaceWith(p); p.append(n); place(p, p.textContent!.length); }
    const kids = [...this.children] as HTMLElement[];
    kids.forEach((el, i) => {
      let id = el.dataset.b;
      if (!id || seen.has(id)) { id = af._.newId(10); el.dataset.b = id; }
      seen.add(id!);
      const html = this.bare(el), cur = this.data.items.get(id!);
      if (!cur) { const before = kids[i - 1] ? (ops.find((o) => o.id === kids[i - 1].dataset.b)?.add?.pos ?? this.data.items.get(kids[i - 1].dataset.b!)?.pos ?? i) : 0, after = kids.slice(i + 1).map((k) => this.data.items.get(k.dataset.b ?? "")?.pos).find((p) => p !== undefined && p > before) ?? before + 2; ops.push({ id: id!, add: { id: id!, html, pos: (before + after) / 2 } }); }
      else if (clean(cur.html) !== html) ops.push({ id: id!, set: { html } });
    });
    for (const id of this.data.items.keys()) if (!seen.has(id)) ops.push({ id, set: null });
    if (!ops.length) { this.state.textContent = ""; return; }
    this.data.run(ops).then(() => { if (!this.dirty) { this.state.textContent = "Saved"; setTimeout(() => { if (this.state.textContent === "Saved") this.state.textContent = ""; }, 1600); } });
  }
  private shortcut(e: InputEvent) {
    if (e.data !== " " && e.data !== "-") return;
    const b = this.block();
    if (!b || !/^(P|DIV)$/.test(b.tagName) || b.className) return;
    const t = b.textContent ?? "", m = t.match(/^(#{1,3}|[-*]|1\.|>|\[ ?\])\s$/);
    if (t === "---") return this.put("hr", b);
    if (!m) return;
    const k = m[1];
    b.textContent = "";
    this.put(k[0] === "#" ? (`h${k.length}` as any) : k === ">" ? "quote" : k[0] === "[" ? "todo" : k === "1." ? "ol" : "ul", b);
  }
  /** Turns an empty line into something else. */
  private put(id: keyof typeof D | "h1", b: HTMLElement) {
    const make = (html: string) => { const t = document.createElement("template"); t.innerHTML = html; const n = t.content.firstElementChild as HTMLElement; b.replaceWith(n); if (!n.nextElementSibling && !/^(H\d|P|UL|OL)$/.test(n.tagName)) { const p = h("p"); p.innerHTML = "<br>"; n.after(p); } const at = n.querySelector<HTMLElement>("[data-here]") ?? n; at.removeAttribute("data-here"); place(at, at.textContent!.length); };
    if (id === "h1" || id === "h2" || id === "h3") return make(`<${id}><br></${id}>`);
    if (id === "p") return make("<p><br></p>");
    if (id === "ul" || id === "ol") return make(`<${id}><li><br></li></${id}>`);
    if (id === "todo") return make('<ul><li data-here><input type="checkbox">\u200b</li></ul>');
    if (id === "quote") return make("<blockquote><p data-here><br></p></blockquote>");
    if (id === "note") return make("<aside><strong data-here>Note</strong><p>What people should know.</p></aside>");
    if (id === "table") return make(`<table><thead><tr><th data-here>Name</th><th>Owner</th><th>When</th></tr></thead><tbody>${"<tr><td><br></td><td><br></td><td><br></td></tr>".repeat(2)}</tbody></table>`);
    if (id === "hr") { const p = h("p"); p.innerHTML = "<br>"; b.replaceWith(h("hr"), p); place(p, 0); return; }
    if (id === "image") { place(b, 0); const i = h("input", { type: "file", accept: "image/*" }); i.onchange = () => i.files?.[0] && this.picture(i.files[0]); i.click(); }
  }
  /** Typing / on an empty line offers everything that can go there. */
  private slash() {
    const b = this.block(), t = b?.textContent ?? "", m = b && /^(P|DIV)$/.test(b.tagName) && !b.className && t.match(/^\/([\w ]{0,14})$/);
    if (!m) return void (this.menu.style.display = "none");
    const l = ADD.filter(([, label]) => label.toLowerCase().includes(m[1].toLowerCase()));
    if (!l.length) return void (this.menu.style.display = "none");
    this.menu.replaceChildren(...l.map(([id, label, key], i) => h("button", { role: "option", class: i ? "" : "on", "data-id": id, onpointerdown: (e: Event) => { e.preventDefault(); this.add(id); } }, glyph(D[id]), h("span", {}, label), h("kbd", {}, key))));
    const r = b!.getBoundingClientRect();
    this.menu.style.display = "block";
    this.menu.style.left = `${r.left + scrollX}px`; this.menu.style.top = `${(r.bottom + 340 > innerHeight && r.top > 350 ? r.top - this.menu.offsetHeight - 6 : r.bottom + 6) + scrollY}px`;
  }
  private add(id: keyof typeof D) { const b = this.block(); this.shut(); if (!b) return; b.textContent = ""; this.put(id, b); this.dispatchEvent(new InputEvent("input", { bubbles: true })); }
  private shut() { this.menu.style.display = "none"; if (!this.contains(document.activeElement) && document.activeElement !== this) { this.bar.style.display = "none"; this.grid.style.display = "none"; } }
  private picture(f: File) { this.state.textContent = "Adding the picture…"; void af.files.upload(f).then((u: any) => { const b = this.block(), fig = h("figure", {}, h("img", { src: u.url, alt: "" })); if (b && !b.textContent?.trim() && b.tagName === "P") b.replaceWith(fig); else b ? b.after(fig) : this.append(fig); if (!fig.nextElementSibling) { const p = h("p"); p.innerHTML = "<br>"; fig.after(p); } this.dispatchEvent(new InputEvent("input", { bubbles: true })); }); }
  private cells(op: "r+" | "c+" | "r-" | "c-") {
    const td = this.cell(), t = td?.closest("table"); if (!td || !t) return;
    const row = td.parentElement as HTMLTableRowElement, i = td.cellIndex, blank = (from: HTMLTableCellElement) => { const c = document.createElement(from.tagName === "TH" && from.closest("thead") ? "th" : "td"); c.className = from.className; c.innerHTML = "<br>"; return c; };
    if (op === "r+") { const r = document.createElement("tr"), like = t.tBodies[0]?.rows[0] ?? row; r.append(...[...like.cells].map(blank)); row.closest("thead") ? (t.tBodies[0] ?? t).prepend(r) : row.closest("tfoot") ? t.tBodies[0].append(r) : row.after(r); place(r.cells[0], 0); }
    if (op === "c+") { for (const r of t.rows) { const c = r.cells[i]; if (c) c.after(blank(c)); } place(row.cells[i + 1] ?? td, 0); }
    if (op === "r-") { const next = row.nextElementSibling ?? row.previousElementSibling; if (t.rows.length > 1) { row.remove(); if (next) place((next as HTMLTableRowElement).cells[i] ?? next, 0); } else t.remove(); }
    if (op === "c-") { if (row.cells.length > 1) for (const r of [...t.rows]) r.cells[i]?.remove(); else t.remove(); }
    this.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
  private format(id: keyof typeof D) {
    const b = this.block(), swap = (tag: string) => document.execCommand("formatBlock", false, tag);
    if (id === "bold" || id === "italic") document.execCommand(id);
    else if (id === "mark") { const n = getSelection(), on = n?.anchorNode?.parentElement?.closest("mark"); if (on) on.replaceWith(...on.childNodes); else if (n?.rangeCount) try { const m = h("mark"); m.append(n.getRangeAt(0).extractContents()); n.getRangeAt(0).insertNode(m); n.selectAllChildren(m); } catch {} }
    else if (id === "link") { const a = getSelection()?.anchorNode?.parentElement?.closest("a"); const v = prompt("Link to", a?.getAttribute("href") ?? "https://"); if (v === null) return; v && v !== "https://" ? document.execCommand("createLink", false, /^[a-z]+:|^[/#]/i.test(v) ? v : `https://${v}`) : document.execCommand("unlink"); }
    else if (id === "h2") swap(b?.tagName === "H2" ? "h3" : b?.tagName === "H3" ? "p" : "h2");
    else if (id === "ul") document.execCommand("insertUnorderedList");
    else if (id === "quote") swap(b?.tagName === "BLOCKQUOTE" ? "p" : "blockquote");
    this.dispatchEvent(new InputEvent("input", { bubbles: true }));
  }
  private float() {
    const sel = getSelection(), inside = !!sel && this.isContentEditable && this.contains(sel.anchorNode), ok = inside && !sel!.isCollapsed, td = inside ? this.cell() : null;
    this.bar.style.display = ok ? "flex" : "none";
    this.grid.style.display = td && !ok ? "flex" : "none";
    if (!inside || !/^\//.test(this.block()?.textContent ?? "")) this.menu.style.display = "none";
    const b = inside ? this.block()?.dataset?.b : undefined;
    this.room?.set({ b: b ?? null });
    const put = (el: HTMLElement, r: DOMRect, above = 12) => { const w = el.offsetWidth; el.style.left = `${Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8) + scrollX}px`; el.style.top = `${(r.top > 70 ? r.top - el.offsetHeight - above : r.bottom + 10) + scrollY}px`; };
    if (ok) put(this.bar, sel!.getRangeAt(0).getBoundingClientRect());
    if (td) put(this.grid, td.closest("table")!.getBoundingClientRect(), 10);
  }
  private meet() { this.room = af.room("doc"); this.room.onPeers(() => this.mark()); }
  private fold = later(() => {
    this.toggleAttribute("data-pale", lum(rgb("var(--bg)", this)) > 0.72);
    this.querySelectorAll("table").forEach((t) => {
      stack(t);
      // "To measure" needn't break in two while the column beside it has room.
      if (t.rows.length < 200) for (const c of t.querySelectorAll("th,td")) { const n = c.textContent!.trim().length, plain = !c.querySelector("br,img,input"); if (plain && n <= 16) c.setAttribute("data-brief", n <= 7 ? "tiny" : ""); else c.removeAttribute("data-brief"); }
    });
    for (const e of this.querySelectorAll<HTMLElement>(".facts :is(dd,b)")) { const long = e.textContent!.trim().length > 9; if (long) e.setAttribute("data-brief", "long"); else e.removeAttribute("data-brief"); }
    // A title of a few short words can be a headline.
    for (const e of this.querySelectorAll<HTMLElement>(":scope>h1,:scope>header>h1")) { const words = e.textContent!.trim().split(/\s+/), brief = words.join(" ").length <= 24 && Math.max(...words.map((w) => w.length)) <= 10 && !this.hasAttribute("paper"); if (brief) e.setAttribute("data-brief", ""); else e.removeAttribute("data-brief"); }
    // A long figure is set as large as its line allows.
    for (const e of this.querySelectorAll<HTMLElement>(".huge")) { e.style.removeProperty("--fit"); const k = e.clientWidth / e.scrollWidth; if (k < 0.995) e.style.setProperty("--fit", String(Math.floor(k * 97) / 100)); else if (!e.getAttribute("style")) e.removeAttribute("style"); }
  }, 60);
  private mark() {
    this.marks.replaceChildren(...((this.room?.peers ?? []) as any[]).filter((p) => !p.me && p.state?.b).flatMap((p) => { const el = this.querySelector(`[data-b="${CSS.escape(p.state.b)}"]`); if (!el) return []; const r = el.getBoundingClientRect(), m = h("div", { class: "who" }, p.user?.name ?? "Someone"); m.style.cssText = `--k:${p.user?.color};left:${Math.max(90, r.left + scrollX - 12)}px;top:${r.top + scrollY + 2}px`; return [m]; }));
  }
}
function caret(el: Element): number | null { const s = getSelection(); if (!s?.rangeCount || !el.contains(s.anchorNode)) return null; const r = document.createRange(); r.selectNodeContents(el); r.setEnd(s.anchorNode!, s.anchorOffset); return r.toString().length; }
function place(el: Element, at: number) { const w = document.createTreeWalker(el, 4); let n: Node | null; while ((n = w.nextNode())) { const l = n.nodeValue!.length; if (at <= l) { getSelection()?.collapse(n, at); return; } at -= l; } getSelection()?.selectAllChildren(el); getSelection()?.collapseToEnd(); }
define("af-doc", Doc);
