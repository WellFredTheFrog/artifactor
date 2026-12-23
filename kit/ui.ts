import { af, define, dress, h, later, measure, parsed } from "./_base.ts";
import { STACK, stack } from "./_stack.ts";

/**
 * Controls that look finished: write ordinary HTML and this dresses it from the page's tokens.
 * Adds <af-tabs>, <af-face>, number steppers, dialogs and menus that open from an attribute, and
 * artifactor.toast() and artifactor.ask(). Everything sits in a layer, so the page's own CSS wins.
 */
const HIT = "outline:3px solid color-mix(in oklab,var(--accent) 55%,transparent);outline-offset:2px";
const CHEV = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 10l5 5 5-5'/%3E%3C/svg%3E")`;
const TICK = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='3.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 12.500l4 4 8-9'/%3E%3C/svg%3E")`;
const FIELD = `:is(input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file],[type=submit],[type=button],[type=reset]),select,textarea)`;
const LOOK = `
:where(:root){--well:color-mix(in oklab,var(--ink) 5%,var(--bg));--edge:color-mix(in oklab,var(--ink) 40%,var(--bg));--raise:0 1px 2px rgba(10,12,24,.07),0 10px 28px -12px rgba(10,12,24,.2);--field-radius:min(var(--radius),14px)}
:where(body){accent-color:var(--accent)}
:where(button,.button,input[type=submit],input[type=button],input[type=reset]){all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:46px;padding:10px 20px;border-radius:var(--radius-button);background:color-mix(in oklab,var(--ink) 8%,var(--bg));color:var(--ink);font:600 16px/1.2 var(--font-body);text-align:center;cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;transition:background-color .14s,color .14s,box-shadow .14s,transform .14s}
:where(button,.button):where(:hover){background:color-mix(in oklab,var(--ink) 14%,var(--bg))}:where(button,.button):where(:active){transform:scale(.975)}
:where(button,.button,a,summary,[tabindex],[role=tab]):where(:focus-visible){${HIT}}
:where(button,.button,input[type=submit]):where(.primary,[type=submit]){background:var(--accent);color:var(--on-accent)}:where(button,.button,input[type=submit]):where(.primary,[type=submit]):where(:hover){background:color-mix(in oklab,var(--accent) 88%,var(--ink))}
:where(button,.button):where(.outline){background:none;box-shadow:inset 0 0 0 1.5px var(--edge)}:where(button,.button):where(.outline):where(:hover){box-shadow:inset 0 0 0 1.5px var(--ink)}
:where(button,.button):where(.quiet){background:none;color:var(--ink)}:where(button,.button):where(.quiet):where(:hover){background:color-mix(in oklab,var(--ink) 8%,transparent)}
:where(button,.button):where(.danger){background:color-mix(in oklab,var(--bad) 12%,var(--bg));color:color-mix(in oklab,var(--bad) 82%,var(--ink))}:where(button,.button):where(.danger):where(:hover){background:color-mix(in oklab,var(--bad) 20%,var(--bg))}
:where(button,.button):where(.big){min-height:58px;padding:14px 30px;font-size:18px}:where(button,.button):where(.small){min-height:36px;padding:6px 14px;font-size:14.5px;gap:6px}:where(button,.button):where(.wide){display:flex;width:100%}:where(button,.button):where(.icon){width:46px;padding:0;flex:none}:where(button,.button):where(.icon.small){width:36px}
@media(pointer:coarse){:where(button,.button):where(.small){min-height:44px}:where(button,.button):where(.icon.small){width:44px}}
:where(button,.button,input,select,textarea,fieldset):where(:disabled,[aria-disabled=true]){opacity:.5;cursor:not-allowed}:where(button,.button):where(:disabled):where(:active){transform:none}
:where(button,.button):where([aria-busy=true]){color:transparent;position:relative;pointer-events:none}:where(button,.button):where([aria-busy=true])::after{content:"";position:absolute;width:18px;height:18px;border-radius:50%;border:2.5px solid color-mix(in oklab,var(--ink) 25%,transparent);border-top-color:var(--ink);animation:af-turn .7s linear infinite}@keyframes af-turn{to{transform:rotate(1turn)}}
:where(button,.button):where(.primary):where([aria-busy=true])::after{border-color:color-mix(in oklab,var(--on-accent) 30%,transparent);border-top-color:var(--on-accent)}
:where(${FIELD}){all:unset;box-sizing:border-box;display:block;width:100%;min-height:46px;padding:11px 14px;border-radius:var(--field-radius);background:var(--af-paper,var(--bg));color:var(--ink);font:400 16.5px/1.4 var(--font-body);box-shadow:inset 0 0 0 1.5px var(--edge);transition:box-shadow .14s;white-space:pre-wrap;cursor:text;text-align:start}
:where(${FIELD}):where(:hover){box-shadow:inset 0 0 0 1.5px color-mix(in oklab,var(--ink) 62%,var(--bg))}:where(${FIELD}):where(:focus){box-shadow:inset 0 0 0 2px var(--accent-ink),0 0 0 4px color-mix(in oklab,var(--accent) 22%,transparent)}
:where(input,textarea)::placeholder{color:color-mix(in oklab,var(--muted) 86%,var(--bg));opacity:1}:where(${FIELD}):where([aria-invalid=true],:user-invalid){box-shadow:inset 0 0 0 2px var(--bad)}
:where(textarea){min-height:112px;resize:vertical;field-sizing:content}:where(input[type=number]){font-variant-numeric:tabular-nums}
:where(select){padding-right:42px;cursor:pointer;white-space:nowrap;text-overflow:ellipsis;overflow:hidden;background-image:linear-gradient(var(--ink),var(--ink));background-repeat:no-repeat;-webkit-appearance:none;appearance:none;background:var(--af-paper,var(--bg))}
:where(.select){position:relative;display:block}:where(.select)::after{content:"";position:absolute;right:13px;top:50%;width:20px;height:20px;margin-top:-10px;background:var(--ink);-webkit-mask:${CHEV} center/contain no-repeat;mask:${CHEV} center/contain no-repeat;pointer-events:none}
:where(label){display:block;font:600 15.5px/1.4 var(--font-body)}:where(label):where(:has(>${FIELD},>.select,>.count,>input[type=range]))>:where(${FIELD},.select,.count,input[type=range]){margin-top:7px}
:where(label)>:where(small),:where(.hint){display:block;margin-top:6px;font:400 14.5px/1.45 var(--font-body);color:var(--muted)}:where(.error){margin-top:6px;font:600 14.5px/1.45 var(--font-body);color:color-mix(in oklab,var(--bad) 85%,var(--ink))}
:where(label):where(:has(>input:is([type=checkbox],[type=radio]))){display:flex;align-items:flex-start;gap:12px;padding:10px 0;font-weight:500;font-size:16.5px;cursor:pointer}
:where(input[type=checkbox],input[type=radio]){all:unset;box-sizing:border-box;flex:none;position:relative;width:24px;height:24px;border-radius:7px;background:var(--af-paper,var(--bg));box-shadow:inset 0 0 0 2px var(--edge);cursor:pointer;transition:background-color .14s,box-shadow .14s}:where(input[type=radio]){border-radius:50%}
:where(input[type=checkbox],input[type=radio],input[type=range],input[type=color]):where(:focus-visible){${HIT}}
:where(input[type=checkbox],input[type=radio]):where(:checked,:indeterminate){background:var(--accent);box-shadow:none}
:where(input[type=checkbox]:not([role=switch])):where(:checked)::after{content:"";position:absolute;inset:2px;background:var(--on-accent);-webkit-mask:${TICK} center/contain no-repeat;mask:${TICK} center/contain no-repeat}:where(input[type=checkbox]:not([role=switch])):where(:indeterminate)::after{content:"";position:absolute;left:6px;right:6px;top:10.5px;height:3px;border-radius:2px;background:var(--on-accent)}
:where(input[type=radio]):where(:checked)::after{content:"";position:absolute;inset:7px;border-radius:50%;background:var(--on-accent)}
:where(input[role=switch]){width:48px;height:28px;border-radius:99px;background:color-mix(in oklab,var(--ink) 46%,var(--bg));box-shadow:none}:where(input[role=switch])::after{content:"";position:absolute;left:3px;top:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.28);transition:transform .2s cubic-bezier(.3,1.3,.5,1)}:where(input[role=switch]):where(:checked){background:var(--accent)}:where(input[role=switch]):where(:checked)::after{transform:translateX(20px)}
:where(label.row,li):where(:has(>input[role=switch])){display:flex;align-items:center;justify-content:space-between;gap:18px}
:where(input[type=range]){--at:50%;-webkit-appearance:none;appearance:none;display:block;width:100%;height:30px;margin:0;background:none;cursor:pointer;border-radius:99px}
:where(input[type=range])::-webkit-slider-runnable-track{height:8px;border-radius:99px;background:linear-gradient(to right,var(--accent) var(--at),color-mix(in oklab,var(--ink) 16%,var(--bg)) var(--at))}:where(input[type=range])::-moz-range-track{height:8px;border-radius:99px;background:color-mix(in oklab,var(--ink) 16%,var(--bg))}:where(input[type=range])::-moz-range-progress{height:8px;border-radius:99px;background:var(--accent)}
:where(input[type=range])::-webkit-slider-thumb{-webkit-appearance:none;width:26px;height:26px;margin-top:-9px;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgba(10,12,24,.16),0 2px 8px rgba(10,12,24,.26);transition:transform .14s}:where(input[type=range])::-moz-range-thumb{width:26px;height:26px;border:0;border-radius:50%;background:#fff;box-shadow:0 0 0 1px rgba(10,12,24,.16),0 2px 8px rgba(10,12,24,.26)}:where(input[type=range]):where(:active)::-webkit-slider-thumb{transform:scale(1.12)}
:where(input[type=color]){all:unset;width:46px;height:46px;border-radius:var(--field-radius);overflow:hidden;cursor:pointer;box-shadow:0 0 0 1.5px var(--edge)}:where(input[type=color])::-webkit-color-swatch-wrapper{padding:0}:where(input[type=color])::-webkit-color-swatch{border:0}
:where(input[type=file]){font:400 15px/1.4 var(--font-body);color:var(--muted);max-width:100%}:where(input[type=file])::file-selector-button{min-height:46px;margin-right:14px;padding:10px 20px;border:0;border-radius:var(--radius-button);background:color-mix(in oklab,var(--ink) 8%,var(--bg));color:var(--ink);font:600 16px/1.2 var(--font-body);cursor:pointer}
:where(fieldset){border:0;margin:0;padding:0;min-width:0}:where(legend){padding:0;margin-bottom:9px;font:600 15.5px/1.4 var(--font-body)}
:where(.pick){display:inline-flex;flex-wrap:wrap;width:fit-content;box-sizing:border-box;gap:3px;padding:4px;border-radius:calc(var(--radius-button) + 4px);background:color-mix(in oklab,var(--ink) 8%,var(--bg))}:where(.pick)>:where(legend){position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
:where(.pick)>:where(label,button){position:relative;display:grid;place-items:center;min-height:40px;padding:7px 17px;border-radius:var(--radius-button);background:none;font:600 15.5px/1.2 var(--font-body);color:color-mix(in oklab,var(--ink) 80%,var(--bg));cursor:pointer;transition:background-color .16s,color .16s}:where(.pick)>:where(label)>:where(input){position:absolute;inset:0;width:100%;height:100%;opacity:0}
:where(.pick)>:where(label:hover,button:hover){color:var(--ink)}:where(.pick)>:where(label:has(:checked),button[aria-pressed=true],button[aria-selected=true]){background:var(--ink);color:var(--af-on-ink,var(--bg))}:where(.pick)>:where(label:has(:focus-visible)){${HIT}}
@media(pointer:coarse){:where(.pick)>:where(label,button){min-height:44px}}
:where(.choices){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}:where(.choices)>:where(label){position:relative;display:flex;gap:14px;align-items:flex-start;padding:18px;border-radius:var(--radius);background:var(--af-paper,var(--bg));box-shadow:inset 0 0 0 1.5px var(--line);font-weight:640;font-size:17px;line-height:1.3;cursor:pointer;transition:box-shadow .14s,background-color .14s}:where(.choices)>:where(label:hover){box-shadow:inset 0 0 0 1.5px var(--edge)}:where(.choices)>:where(label:has(:checked)){background:color-mix(in oklab,var(--accent) 9%,var(--bg));box-shadow:inset 0 0 0 2.5px var(--accent-ink)}:where(.choices) :where(small){display:block;margin-top:4px;font:400 15px/1.4 var(--font-body);color:color-mix(in oklab,var(--ink) 76%,var(--bg))}
:where(.count){display:inline-flex;align-items:center;border-radius:var(--radius-button);background:color-mix(in oklab,var(--ink) 7%,var(--bg));width:max-content}:where(.count)>:where(input){width:3.4em;min-height:46px;padding:0;background:none;box-shadow:none;text-align:center;font-weight:640;-moz-appearance:textfield}:where(.count)>:where(input)::-webkit-inner-spin-button{display:none}:where(.count)>:where(button){width:46px;padding:0;background:none}
:where(label)>:where(.count){display:flex}
:where(.tag){display:inline-flex;align-items:center;gap:7px;padding:4px 11px;border-radius:99px;background:color-mix(in oklab,var(--ink) 8%,var(--bg));color:var(--ink);font:600 14px/1.35 var(--font-body);white-space:nowrap}
${(["good", "warn", "bad", "accent"] as const).map((t) => `:where(.tag[data-is=${t}]){background:color-mix(in oklab,var(--${t}) 15%,var(--bg));color:color-mix(in oklab,var(--${t === "accent" ? "accent-ink" : t}) 74%,var(--ink))}:where(.tag[data-is=${t}])::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--${t})}`).join("")}
:where(progress){-webkit-appearance:none;appearance:none;display:block;width:100%;height:10px;border:0;border-radius:99px;overflow:hidden;background:color-mix(in oklab,var(--ink) 12%,var(--bg));color:var(--accent)}:where(progress)::-webkit-progress-bar{background:color-mix(in oklab,var(--ink) 12%,var(--bg))}:where(progress)::-webkit-progress-value{border-radius:99px;background:var(--accent);transition:width .4s cubic-bezier(.2,.8,.2,1)}:where(progress)::-moz-progress-bar{border-radius:99px;background:var(--accent)}
:where(details.fold){border-bottom:1px solid var(--line)}:where(details.fold)>:where(summary){display:flex;align-items:center;justify-content:space-between;gap:20px;padding:20px 2px;font:640 18.5px/1.35 var(--font-body);cursor:pointer;list-style:none}:where(details.fold)>:where(summary)::-webkit-details-marker{display:none}:where(details.fold)>:where(summary)::after{content:"";flex:none;width:22px;height:22px;background:currentColor;-webkit-mask:${CHEV} center/contain no-repeat;mask:${CHEV} center/contain no-repeat;transition:transform .2s}:where(details.fold[open])>:where(summary)::after{transform:rotate(180deg)}:where(details.fold)>:where(:not(summary)){margin:0 0 22px;max-width:64ch;color:color-mix(in oklab,var(--ink) 84%,var(--bg))}
:where(table.table){width:100%;border-collapse:collapse;font-size:16px;line-height:1.4}:where(table.table) :where(th){padding:10px 16px;font-weight:600;font-size:14.5px;color:var(--muted);text-align:start;border-bottom:1.5px solid var(--edge);white-space:nowrap}:where(table.table) :where(td){padding:14px 16px;border-bottom:1px solid var(--line);vertical-align:middle}:where(table.table) :where(th,td):where(:first-child){padding-left:2px}:where(table.table) :where(th,td):where(:last-child){padding-right:2px}:where(table.table) :where(.num){text-align:end;font-variant-numeric:tabular-nums}:where(table.table) :where(tbody tr[data-href],tbody tr[tabindex]):where(:hover){background:var(--well);cursor:pointer}
${STACK}
:where(ul.list,ol.list){list-style:none;margin:0;padding:0}:where(.list)>:where(li){display:flex;align-items:center;gap:16px;padding:14px 2px;border-bottom:1px solid var(--line);font-size:16.5px;line-height:1.4}:where(.list)>:where(li)>:where(.grow){flex:1;min-width:0}:where(.list) :where(small){display:block;font-size:14.5px;color:var(--muted)}
:where(.panel){padding:clamp(20px,2.4vw,30px);border-radius:calc(var(--radius)*1.25);background:var(--af-paper,var(--bg));box-shadow:0 0 0 1px var(--line),var(--raise)}
:where(.empty){display:grid;justify-items:center;gap:10px;padding:clamp(36px,7vw,72px) 24px;text-align:center;border-radius:calc(var(--radius)*1.25);background:var(--well);color:color-mix(in oklab,var(--ink) 78%,var(--bg));font-size:17px;line-height:1.5}:where(.empty)>:where(h2,h3,strong){margin:0;font:var(--display-weight) calc(26px*var(--display-scale,1))/1.15 var(--font-display);letter-spacing:var(--display-tracking);color:var(--ink)}:where(.empty)>:where(p){margin:0;max-width:36ch;text-wrap:balance}:where(.empty)>:where(button,.button){margin-top:12px}
:where(kbd){display:inline-block;min-width:1.7em;padding:3px 7px;border-radius:6px;background:var(--af-paper,var(--bg));box-shadow:0 0 0 1px var(--line),0 2px 0 var(--line);font:600 .82em/1.2 var(--font-body);text-align:center}
:where(dialog){border:0;padding:clamp(22px,4vw,34px);width:min(520px,calc(100vw - 32px));max-height:calc(100dvh - 48px);box-sizing:border-box;overflow:auto;border-radius:calc(var(--radius)*1.5);background:var(--af-paper,var(--bg));color:var(--ink);font:16.5px/1.5 var(--font-body);box-shadow:0 0 0 1px color-mix(in oklab,var(--ink) 10%,transparent),0 40px 90px -20px rgba(8,10,20,.5)}:where(dialog)::backdrop{background:rgba(12,13,20,.5);backdrop-filter:blur(5px)}
:where(dialog)>:where(h2,form>h2):where(:first-child),:where(dialog)>form>:where(h2):where(:first-child){margin:0 0 10px;font:var(--display-weight) calc(30px*var(--display-scale,1))/1.08 var(--font-display);letter-spacing:var(--display-tracking);text-wrap:balance}:where(dialog) :where(menu,.actions){display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin:26px 0 0;padding:0}
@media(prefers-reduced-motion:no-preference){:where(dialog[open]){animation:af-up .24s cubic-bezier(.2,.9,.3,1)}:where(dialog[open])::backdrop{animation:af-in .2s}}@keyframes af-up{from{opacity:0;transform:translateY(18px) scale(.985)}}@keyframes af-in{from{opacity:0}}
@media(max-width:560px){:where(dialog){width:100%;max-width:none;margin:auto 0 0;border-radius:calc(var(--radius)*1.5) calc(var(--radius)*1.5) 0 0;padding-bottom:max(22px,env(safe-area-inset-bottom))}:where(dialog) :where(menu,.actions)>:where(button,.button){flex:1}}
:where([popover].menu){inset:auto;margin:0;border:0;padding:6px;min-width:210px;max-width:min(340px,calc(100vw - 20px));border-radius:calc(var(--field-radius) + 4px);background:var(--af-paper,var(--bg));color:var(--ink);box-shadow:0 0 0 1px var(--line),0 24px 50px -16px rgba(8,10,20,.38)}:where(.menu)>:where(button,a){display:flex;justify-content:flex-start;width:100%;box-sizing:border-box;min-height:42px;padding:8px 13px;border-radius:var(--field-radius);background:none;color:inherit;font:500 16px/1.3 var(--font-body);text-decoration:none;text-align:start}:where(.menu)>:where(button,a):where(:hover,:focus-visible){background:color-mix(in oklab,var(--ink) 8%,var(--bg));outline:none}:where(.menu)>:where(hr){margin:6px 8px;border:0;border-top:1px solid var(--line)}
@media(hover:hover){:where([data-tip]){position:relative}:where([data-tip])::before{content:attr(data-tip);position:absolute;left:50%;bottom:calc(100% + 9px);z-index:60;width:max-content;max-width:240px;padding:7px 12px;border-radius:9px;background:var(--ink);color:var(--af-on-ink,var(--bg));font:500 14px/1.35 var(--font-body);text-align:center;white-space:normal;pointer-events:none;opacity:0;visibility:hidden;transform:translate(-50%,4px);transition:opacity .14s,transform .14s,visibility .14s}:where([data-tip]):where(:hover,:focus-visible)::before{opacity:1;visibility:visible;transform:translate(-50%,0);transition-delay:.35s}}
:where(.tabs){display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;border-bottom:1.5px solid var(--line);margin-bottom:26px}:where(.tabs)>:where(button){min-height:46px;padding:10px 14px;border-radius:0;background:none;color:var(--muted);white-space:nowrap;box-shadow:inset 0 0 0 transparent;flex:none}:where(.tabs)>:where(button:first-child){padding-left:2px}:where(.tabs)>:where(button:hover){color:var(--ink)}:where(.tabs)>:where(button[aria-selected=true]){color:var(--ink);box-shadow:inset 0 -3px 0 var(--accent)}:where(.tabs)>:where(button:focus-visible){outline-offset:-3px}:where(.tabs)>:where(button):where(:active){transform:none}
:where(af-tabs){display:block}:where(af-tabs)>:where(section[hidden]){display:none}
:where(af-face){--size:38px;display:inline-grid;place-items:center;flex:none;width:var(--size);height:var(--size);border-radius:50%;overflow:hidden;background:var(--face,var(--c1));color:var(--face-ink,#fff);font:650 calc(var(--size)*.4)/1 var(--font-body);text-transform:uppercase;vertical-align:middle}:where(.faces){display:inline-flex}:where(.faces)>:where(af-face){box-shadow:0 0 0 2.5px var(--bg)}:where(.faces)>:where(af-face + af-face){margin-left:calc(var(--size)*-.26)}
.af-toasts{position:fixed;left:50%;bottom:max(20px,env(safe-area-inset-bottom));z-index:9999;transform:translateX(-50%);display:grid;gap:10px;justify-items:center;width:max-content;max-width:calc(100vw - 28px);border:0;padding:0;margin:0;background:none;inset-inline-end:auto;top:auto;overflow:visible}
.af-toasts>div{display:flex;align-items:center;gap:16px;min-height:52px;box-sizing:border-box;padding:8px 12px 8px 20px;border-radius:min(var(--radius),18px);background:var(--ink);color:var(--af-on-ink,var(--bg));font:500 16px/1.35 var(--font-body);box-shadow:0 18px 44px -14px rgba(8,10,20,.55)}.af-toasts>div[data-is=bad]{background:var(--bad);color:var(--af-paper,var(--bg))}.af-toasts>div>span{padding:6px 8px 6px 0}.af-toasts button{all:unset;box-sizing:border-box;flex:none;display:grid;place-items:center;min-height:38px;padding:6px 14px;border-radius:min(var(--radius-button),14px);background:color-mix(in oklab,var(--bg) 18%,transparent);font:650 15.5px/1 var(--font-body);cursor:pointer}.af-toasts button:hover{background:color-mix(in oklab,var(--bg) 28%,transparent)}.af-toasts button:focus-visible{outline:2px solid currentColor;outline-offset:2px}
@media(prefers-reduced-motion:no-preference){.af-toasts>div{animation:af-up .26s cubic-bezier(.2,.9,.3,1)}}
@media print{:where(button,.button,.af-toasts){display:none}}`;
dress("ui", LOOK);
measure();

/** Sliders show how far along they are; a select gets its arrow; − and + count. */
const track = (r: HTMLInputElement) => { const a = Number(r.min || 0), b = Number(r.max || 100); r.style.setProperty("--at", `calc(${((Number(r.value) - a) / (b - a || 1)) * 100}% + ${13 - ((Number(r.value) - a) / (b - a || 1)) * 26}px)`); };
function ready(root: ParentNode) {
  root.querySelectorAll<HTMLInputElement>("input[type=range]").forEach((r) => {
    track(r);
    // A script that sets the value fires no event, and the filled part has to follow all the same.
    if (Object.hasOwn(r, "value")) return;
    const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!;
    Object.defineProperty(r, "value", { configurable: true, enumerable: true, get() { return own.get!.call(this); }, set(v) { own.set!.call(this, v); track(this); } });
  });
  root.querySelectorAll<HTMLSelectElement>("select:not([multiple],[size])").forEach((x) => { if (!x.parentElement?.matches(".select")) { const w = h("span", { class: "select" }); x.before(w); w.append(x); } });
  root.querySelectorAll<HTMLElement>(".count").forEach((c) => { if (c.querySelector("button")) return; const i = c.querySelector("input"); if (!i) return; const what = i.getAttribute("aria-label") ?? i.closest("label")?.textContent?.trim() ?? "number"; const l = i.closest("label"); i.setAttribute("aria-label", what); if (l && !l.htmlFor) l.htmlFor = i.id ||= `n-${Math.random().toString(36).slice(2, 8)}`; i.before(h("button", { type: "button", "aria-label": `Less: ${what}` }, "−")); i.after(h("button", { type: "button", "aria-label": `More: ${what}` }, "+")); });
}
addEventListener("input", (e) => { const t = e.target as HTMLInputElement; if (t?.type === "range") track(t); }, true);
document.addEventListener("click", (e) => {
  const t = (e.target as Element).closest?.<HTMLElement>("button,a,[data-open],[data-close]"); if (!t) { const d = e.target as HTMLElement; if (d instanceof HTMLDialogElement && d.open && !d.hasAttribute("data-stay")) { const r = d.getBoundingClientRect(), m = e as MouseEvent; if (m.clientX < r.left || m.clientX > r.right || m.clientY < r.top || m.clientY > r.bottom) d.close(); } return; }
  const count = t.parentElement?.matches(".count") ? t.parentElement.querySelector("input") : null;
  if (count) { e.preventDefault(); t === t.parentElement!.firstElementChild ? count.stepDown() : count.stepUp(); for (const n of ["input", "change"]) count.dispatchEvent(new Event(n, { bubbles: true })); return; }
  const id = t.dataset.open;
  if (id) { e.preventDefault(); const d = document.getElementById(id); if (d instanceof HTMLDialogElement) { if (!d.open) d.showModal(); } else console.error(`data-open: there's no <dialog id="${id}">.`); }
  else if (t.hasAttribute("data-close")) t.closest("dialog")?.close();
  else if (t.matches(".menu>*")) t.closest<HTMLElement>("[popover]")?.hidePopover();
});
// A menu opens by the button that opened it, on whichever side has room.
document.addEventListener("toggle", (e) => {
  const m = e.target as HTMLElement; if (!m.matches?.(".menu[popover]") || (e as ToggleEvent).newState !== "open") return;
  const b = document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(m.id)}"]`)?.getBoundingClientRect(); if (!b) return;
  const w = m.offsetWidth, hh = m.offsetHeight, down = b.bottom + 8 + hh < innerHeight - 8 || b.top < hh + 16;
  m.style.left = `${Math.max(10, Math.min(b.left + w > innerWidth - 10 ? b.right - w : b.left, innerWidth - w - 10))}px`; m.style.top = `${down ? b.bottom + 8 : b.top - hh - 8}px`;
  m.querySelector<HTMLElement>("button,a")?.focus({ preventScroll: true });
}, true);
document.addEventListener("keydown", (e) => {
  const m = (e.target as Element).closest?.<HTMLElement>(".menu[popover],.tabs"); if (!m) return;
  const all = [...m.querySelectorAll<HTMLElement>(":scope>button,:scope>a")], i = all.indexOf(e.target as HTMLElement), tabs = m.matches(".tabs"), by = e.key === (tabs ? "ArrowRight" : "ArrowDown") ? 1 : e.key === (tabs ? "ArrowLeft" : "ArrowUp") ? -1 : 0;
  if (by && i >= 0) { e.preventDefault(); const n = all[(i + by + all.length) % all.length]; n.focus(); if (tabs) n.click(); }
});

/** <af-tabs key="view"><section data-tab="Today">…: one section at a time; with a key, the address remembers which. */
class Tabs extends HTMLElement {
  private bar?: HTMLElement;
  connectedCallback() { if (this.bar) return; parsed(() => this.build()); }
  private build() {
    const all = () => [...this.querySelectorAll<HTMLElement>(":scope>section")], key = this.getAttribute("key"), pill = this.getAttribute("look") === "pill";
    const from = () => (key ? new URLSearchParams(location.hash.slice(1)).get(key) : null);
    const show = (i: number, say = true) => { all().forEach((x, k) => { x.hidden = k !== i; }); [...this.bar!.children].forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); (b as HTMLElement).tabIndex = k === i ? 0 : -1; }); if (say) { if (key) { const p = new URLSearchParams(location.hash.slice(1)); p.set(key, all()[i].dataset.tab!); history.replaceState(null, "", `#${p}`); } this.dispatchEvent(new CustomEvent("change", { detail: all()[i].dataset.tab, bubbles: true })); } };
    this.bar?.remove();
    this.bar = h("div", { class: pill ? "pick" : "tabs", role: "tablist", style: pill ? "margin-bottom:24px" : "" }, ...all().map((x, i) => { x.setAttribute("role", "tabpanel"); x.id ||= `tab-${Math.random().toString(36).slice(2, 8)}`; x.setAttribute("aria-label", x.dataset.tab ?? ""); return h("button", { type: "button", role: "tab", "aria-controls": x.id, onclick: () => show(i) }, x.dataset.tab ?? `Part ${i + 1}`); }));
    this.prepend(this.bar);
    const now = all().findIndex((x) => x.dataset.tab === (from() ?? all().find((y) => y.hasAttribute("data-on"))?.dataset.tab));
    show(Math.max(0, now), false);
  }
}
/** <af-face name="Mina Park"> or <af-face user="id">: a person, in their own colour. */
class Face extends HTMLElement {
  static observedAttributes = ["name", "user"];
  connectedCallback() { this.draw(); }
  attributeChangedCallback() { if (this.isConnected) this.draw(); }
  private async draw() {
    let name = this.getAttribute("name") ?? "", color = this.getAttribute("color");
    const id = this.getAttribute("user");
    if (id) { try { const p: any = (await af.people([id]) as any)[id]; name ||= p?.name ?? ""; color ??= p?.color; } catch {} }
    const bits = name.trim().split(/\s+/), n = [...name].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    this.textContent = (([...(bits[0] ?? "")][0] ?? "?") + (bits.length > 1 ? ([...bits.at(-1)!][0] ?? "") : "")).toUpperCase();
    this.setAttribute("role", "img"); this.setAttribute("aria-label", name || "Someone"); this.title = name;
    // The page's own colours, darkened enough for the letters to read.
    const c = color ?? `var(--c${(n % 6) + 1})`;
    this.style.setProperty("--face", `color-mix(in oklab,${c} 24%,var(--bg))`); this.style.setProperty("--face-ink", `color-mix(in oklab,${c} 40%,var(--ink))`);
  }
}
let shelf: HTMLElement | undefined;
/** Everything outside an open dialog is blurred and can't be pressed, so what's being said moves inside it, and out again when it closes. */
function host() {
  if (!shelf) return;
  const to = [...document.querySelectorAll<HTMLDialogElement>("dialog:modal")].at(-1) ?? document.body;
  if (shelf.parentElement !== to) to.append(shelf);
  // A bar fixed along the bottom keeps its place, and the message sits above it.
  shelf.style.bottom = "";
  if (to === document.body) for (let e = document.elementFromPoint(innerWidth / 2, innerHeight - 6); e && e !== to; e = e.parentElement) {
    const r = e.getBoundingClientRect();
    if (!shelf.contains(e) && /fixed|sticky/.test(getComputedStyle(e).position) && r.bottom >= innerHeight - 2 && r.height < innerHeight * 0.4) { shelf.style.bottom = `${innerHeight - r.top + 12}px`; break; }
  }
  try { shelf.hidePopover(); } catch {}
  try { shelf.showPopover(); } catch {}
}
for (const ev of ["toggle", "close"]) document.addEventListener(ev, (e) => { if ((e.target as Element)?.tagName === "DIALOG" && shelf?.childElementCount) host(); }, true);
/** Says what just happened, and offers the way back: artifactor.toast("Deleted", { action: "Undo", run }). */
function toast(text: string, o: { action?: string; run?: () => void; tone?: "bad"; ms?: number } = {}) {
  shelf ??= h("div", { class: "af-toasts", role: "status", "aria-live": "polite", popover: "manual" });
  host();
  const gone = () => { if (!t.isConnected) return; t.remove(); if (!shelf!.childElementCount) try { shelf!.hidePopover(); } catch {} };
  const t = h("div", { "data-is": o.tone }, h("span", {}, text), o.action && h("button", { type: "button", onclick: () => { gone(); o.run?.(); } }, o.action));
  shelf.append(t); while (shelf.childElementCount > 3) shelf.firstElementChild!.remove();
  let timer = setTimeout(gone, o.ms ?? (o.action ? 8000 : 4000));
  t.addEventListener("pointerenter", () => clearTimeout(timer)); t.addEventListener("pointerleave", () => (timer = setTimeout(gone, 2500)));
  return gone;
}
/** A question that has to be answered: if (await artifactor.ask("Delete the list?", { yes: "Delete it" })) … */
function ask(title: string, o: { text?: string; yes?: string; no?: string; tone?: "bad"; input?: string | { label?: string; value?: string; placeholder?: string } } = {}): Promise<boolean | string | null> {
  return new Promise((done) => {
    const spec = typeof o.input === "string" ? { value: o.input } : o.input, field = spec && h("input", { value: spec.value ?? "", placeholder: spec.placeholder ?? "", "aria-label": spec.label ?? title });
    let answer = false;
    const d = h("dialog", { "aria-label": title }, h("form", { method: "dialog", onsubmit: () => (answer = true) }, h("h2", {}, title), o.text && h("p", { style: "margin:0;color:var(--muted)" }, o.text), field && h("div", { style: "margin-top:18px" }, field), h("div", { class: "actions" }, h("button", { type: "button", class: "quiet", onclick: () => d.close() }, o.no ?? "Cancel"), h("button", { type: "submit", class: o.tone === "bad" ? "sure" : "primary", style: o.tone === "bad" ? "background:var(--bad);color:var(--bg)" : "" }, o.yes ?? "OK"))));
    d.addEventListener("close", () => { d.remove(); done(field ? (answer ? field.value : null) : answer); });
    document.body.append(d); d.showModal(); field?.select();
  });
}
if (af) Object.assign(af, { toast, ask });
define("af-tabs", Tabs);
define("af-face", Face);
const fold = later(() => document.querySelectorAll<HTMLTableElement>("table.table").forEach(stack), 60);
addEventListener("resize", fold);
parsed(() => { ready(document); fold(); document.fonts?.ready.then(fold); new MutationObserver(fold).observe(document.body, { childList: true, subtree: true, characterData: true }); new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n instanceof Element && !n.closest(".select")) ready(n.parentElement ?? document); }).observe(document.body, { childList: true, subtree: true }); });
