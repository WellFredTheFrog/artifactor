import { APP_ORIGIN } from "./config.ts";

/** A page that wears a brand, for the brand editor. It takes new CSS by message, so edits show before they're saved. */
export const SPECIMEN = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Specimen</title>
<style id="brand"></style><style>
*{box-sizing:border-box}body{margin:0;padding:clamp(20px,5vw,44px);font-size:16px;line-height:1.55}
header{display:flex;justify-content:space-between;align-items:center;gap:16px;margin-bottom:clamp(28px,6vw,56px)}nav{display:flex;gap:18px;font-size:15px}nav a{color:var(--ink);text-decoration:none}
.name{font-family:var(--font-display);font-weight:var(--display-weight);letter-spacing:var(--display-tracking);font-size:20px}
h1{font-size:clamp(38px,8.5vw,72px);line-height:1.02;margin:0 0 18px;max-width:12ch}.lede{font-size:18px;color:var(--muted);max-width:44ch;margin:0 0 26px}.go{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:clamp(32px,6vw,56px)}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px;margin-bottom:16px}.two h2{font-size:21px;margin:0 0 12px;line-height:1.2}
svg{display:block;width:100%;height:auto}svg text{fill:var(--muted);font:12px var(--font-body)}label{display:block;font-size:14px;font-weight:600;margin-bottom:6px}
table{width:100%;border-collapse:collapse;font-size:15px}td{padding:9px 0;border-top:max(var(--border),1px) solid var(--line)}tr:first-child td{border-top:0}td:last-child{text-align:right;font-family:var(--font-mono);font-variant-numeric:tabular-nums}
.st{display:flex;gap:16px;flex-wrap:wrap;font-size:14px;margin-top:14px}.st span::before{content:"";display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--k);margin-right:7px}
</style><body>
<header><span class="name" id="name">Brand</span><nav><a href="#">Menu</a><a href="#">Visit</a><a href="#">Hours</a></nav></header>
<h1>Bread on the counter by seven</h1><p class="lede">Twelve loaves a day, two ovens, one long table by the window. <a href="#">See what's baking</a></p>
<div class="go"><button class="af-btn">Reserve a loaf</button><button class="af-btn" data-quiet>Find the shop</button></div>
<div class="two"><section class="af-card"><h2>Loaves sold this week</h2><svg viewBox="0 0 300 150" role="img" aria-label="Loaves sold each day by kind"><g id="bars"></g></svg></section>
<section class="af-card"><h2>Today</h2><table><tr><td>Country loaf</td><td>14</td></tr><tr><td>Rye, seeded</td><td>9</td></tr><tr><td>Focaccia</td><td>6</td></tr></table><div class="st"><span style="--k:var(--good)">Fresh</span><span style="--k:var(--warn)">Last few</span><span style="--k:var(--bad)">Gone</span></div></section></div>
<section class="af-card"><label for="em">Tell me when the rye is out</label><input id="em" class="af-field" placeholder="you@example.com"></section>
<script>
const D=[["Mon",[5,4,3]],["Tue",[6,3,4]],["Wed",[4,5,3]],["Thu",[7,4,4]],["Fri",[8,6,5]],["Sat",[10,7,6]]];
document.getElementById("bars").innerHTML=D.map(([d,v],i)=>{let y=124;return v.map((n,k)=>{const h=n*5;y-=h;return '<rect x="'+(8+i*50)+'" y="'+y+'" width="32" height="'+(h-1.5)+'" style="fill:var(--c'+(k+1)+')"/>'}).join("")+'<text x="'+(24+i*50)+'" y="143" text-anchor="middle">'+d+'</text>'}).join("");
addEventListener("click",e=>{if(e.target.closest("a"))e.preventDefault()});
addEventListener("message",e=>{if(e.origin!==${JSON.stringify(APP_ORIGIN)})return;const m=e.data||{};if(m.css!==undefined)document.getElementById("brand").textContent=m.css;if(m.name)document.getElementById("name").textContent=m.name;if(m.theme)document.documentElement.dataset.theme=m.theme});
parent.postMessage({specimen:"ready"},${JSON.stringify(APP_ORIGIN)});
</script></body></html>`;
