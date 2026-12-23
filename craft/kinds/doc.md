Kind: doc. Something people read closely, over several screens: a report, proposal, memo, brief, policy, guide. (A one-page notice, schedule or summary is better as kind `page`: it can be composed.) Load `<script src="/_kit/doc.js"></script>` and write ordinary HTML inside `<af-doc>`; the kit sets the type and the page. Charts and drawings are included.

```html
<af-doc>
<header><h1>A second ferry for the winter timetable</h1><p class="lead">Run two boats from 4 November. It costs £212,000 and pays for itself if one in nine of last winter's lost passengers comes back.</p>
<dl class="meta"><div><dt>For</dt><dd>The board, 9 October</dd></div><div><dt>Decide by</dt><dd>16 October</dd></div></dl></header>
<h2>What went wrong last winter</h2>
<p>One boat did the whole timetable. When she was off, <mark>so was the island</mark>.</p>
<p class="side">A margin note, beside the paragraph above.</p>
<dl class="facts"><div><dt>sailings cancelled</dt><dd>118</dd></div><div><dt>for want of a boat</dt><dd>71</dd></div></dl>
<figure class="wide"><af-chart type="bar" label="Cancelled by month" height="300">{…}</af-chart><figcaption>January was the gearbox.</figcaption></figure>
<blockquote>I'm not asking for a bridge. I'm asking for a second boat.<cite>Season ticket holder</cite></blockquote>
<table><thead><tr><th>Item</th><th class="num">19 weeks</th></tr></thead><tbody><tr><th>Charter</th><td class="num">£121,600</td></tr><tr data-hot><th>Fuel</th><td class="num">£30,550</td></tr></tbody><tfoot><tr><th>Total</th><td class="num">£212,000</td></tr></tfoot></table>
<aside data-kind="warn"><strong>The number to argue with</strong><p>Fuel. A fifth more on diesel adds £6,100.</p></aside>
</af-doc>
```
- **It opens on a band** of the page's big colour, edge to edge: whatever is in the first `<header>` (or a lone first `<h1>`) goes on it. Keep that to the title, a lead and up to three facts. `<af-art kind="waves" seed="x">` as the first thing in the header draws above the title (kinds: waves, ridges, terrain, contours, mesh, flow, rays, orbits, bloom, halftone, tiles, blocks; pick one that says something about the subject). `data-tone="accent"` or `"dark"` on the header changes the ground; `<af-doc plain>` leaves the band out, for a letter or minutes.
- Also: `.wide` and `.full` on figures, tables, drawings and sections; `.cols` for two or three short columns; checklists (`<li><input type="checkbox">`); `details`; `pre data-label="Terminal"`; `aside data-kind="good|warn|bad"`; `<section class="full" data-tone="band">`.
- `toc="on"` adds a contents list in the left margin of a wide screen, once the opening has scrolled past; it steps aside for wide figures (automatic in long documents). `paper` sets it on a sheet, for letters, contracts and CVs.
- **Give it something to look at, early.** The figure it all rests on, set very large (`<p class="huge">£212,000<small>for nineteen weeks, if we sign by Friday</small></p>`); the dates as `<af-chart type="timeline">`; the table that carries the argument drawn as a chart above it (`from="#its-id"`); or a `full` band with the claim in it. A proposal that is only headings, bullets and tables is a proposal people skim.
- The first paragraph carries the conclusion. A reader who stops there should know what you think and what you want.
- Prose for reasons, tables for comparisons, a chart where the shape is the argument. Something other than a paragraph about once per screen, and only where it earns its place.
- Headings say something ("Fuel is the risk", not "Risks"). Three to six of them.
- No scripts inside `<af-doc>`.
- **People write in it together.** Anyone with `contributor` access or more types straight into the page and it saves as they go, with faces where others are working; viewers read, commenters comment. So "my team should be able to edit it" is `share` with a link and the role contributor, no accounts needed, or invitations by email. Two people in different paragraphs never clash. `readonly` turns it off. A chart drawn `from` a table follows when someone changes a figure.
- **Once somebody has typed, what they wrote is the document**, and publishing again doesn't replace it. Read it with `data` (collection `doc`: one record per paragraph or block, `{html, pos}`), and change just what you mean to: `{"op": "update", "id": "b7", "data": {"html": "<p>New words</p>"}}`.
- **It prints as it looks**: the opening band to the edge of the sheet, headings kept with what follows, long tables with their headings repeated. A picture of the sheets comes back with every publish. Leave `@media print` alone unless that picture shows something to fix.
