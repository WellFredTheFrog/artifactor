Kind: deck. Load `<script src="/_kit/deck.js"></script>` and say what each slide is; the kit composes it at 1920×1080 and scales it to any screen. Charts and drawings are included.

```html
<af-deck foot="Lease proposal, January 2027">
<section data-layout="cover" data-tone="band"><af-art kind="rays" seed="dawn"></af-art><h1>Give the dark unit a light at 5am</h1><p>A proposal to take number 14</p></section>
<section data-layout="number"><b>14</b><h2>months the unit has stood empty</h2><p>At the asking rent that is £18,200 nobody has earned.</p></section>
<section data-layout="statement" data-tone="accent"><h2>We bake for five shops out of a kitchen built for one</h2></section>
<section data-layout="chart"><h2>We sell out before eleven, six days a week</h2><p>Loaves left, average of November Saturdays.</p><af-chart type="area" label="Loaves left" fill>{"x":["7","8","9","10","11"],"values":[240,196,121,48,6]}</af-chart><aside class="notes">Pause here.</aside></section>
<section data-layout="split"><div><h2>Three rooms' worth of use</h2><p>Ovens at the back, a counter on the street.</p></div><figure><svg …>the floor plan</svg></figure></section>
</af-deck>
```
| `data-layout` | Holds |
|---|---|
| `cover`, `end` | `h1`, `p`, a drawing or `<img>` behind |
| `statement` | one `h2`, as large as it will go; a `p` if needed |
| `number` | `<b>` the figure, `h2`, `p` |
| `chart` | `h2`, `p`, then `<af-chart fill>` or a `<div>` with a table (`data-num` cells, `<tr data-hot>`) |
| `split` | `<div>` of words and a `<figure>` to the edge, in either order |
| `columns` | `h2` and `<ul>` of 2 to 4 `<li>`: `<b>` figure or a picture, `h3`, `p` |
| `steps`, `timeline` | `h2` and `<ol>`; in steps each `<li>` is a `<b>` and a short `<p>` on a stair of its own; in a timeline each `<li>` starts with `<b>2027</b>`, `data-next` for what's to come |
| `compare` | `h2` and two `<div>`s, the one you argue for second |
| `list` | `h2` and `<ol>` or `<ul>` of up to 5: `<b>` the point, then a line |
| `quote` | `blockquote`, `p` who said it; the quote marks are drawn for you |
| `actions` | `h2` and `<ul>` of up to 5 `<li>`: `<b>` what to do, a `<p>`. Each line gets a Who and a By when that people fill in on the slide, together, and it's kept (`data-who`, `data-by` to start them off) |
| `full` | a drawing (`<af-art>`: waves, ridges, terrain, contours, mesh, flow, rays, orbits, bloom, halftone, tiles, blocks), `<svg>`, `<img>` or video to every edge, `h2` over it |
| `mosaic` | `<div>` of words and up to 5 `<figure>`s |

- One claim per slide, as a sentence in the title. Read the titles alone, in order: they should tell the whole story.
- Vary it. Across ten slides use at least six layouts and two or three tones; never the same layout twice running. Most slides plain, one or two in `accent` or `band`, `dark` for a turn in the story.
- Show it. A figure, a chart, a diagram you drew. A list is a last resort. Diagrams are inline SVG sized for the stage: text 30px and up, `currentColor` and tokens.
- Few words: 25 or so beside the title. The rest goes in `<aside class="notes">`, which shows in the presenter's window (key P) and never on the slide. It isn't private: anyone who can open the deck can read it.
- Your own CSS works in stage pixels: body text 32px and up. Leave out `data-layout` to compose a slide from nothing. A slide has 120px of padding, so a drawing of your own that should reach the edge is `position:absolute;inset:0`.
- `data-step` reveals an element on the next press. `foot` is the running line. Included: arrow keys, overview (O), presenter view (P), people following live, print, PDF and PowerPoint export with editable text.
- Look at the slides at full size: `look` with `slide: 3`.
