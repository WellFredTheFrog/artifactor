## Drawings

`<script src="/_kit/art.js"></script>`, then put a drawing inside any element: it fills that element, behind its text, in the page's own colours, and changes with the theme. The same seed always draws the same picture, so use a word from the subject.

```html
<header data-tone="band" style="padding: 9vw 6vw">
  <af-art kind="ridges" seed="skerry" fade="left"></af-art>
  <h1>Twenty-five minutes to Skerry</h1>
</header>
```
Kinds, and what they suit: `waves` water, sound; `ridges` landscape, distance; `terrain` a town seen from above; `contours` maps, walking, growth; `mesh` soft light, quiet; `flow` wind, movement, crowds; `rays` sunrise, energy; `orbits` systems, time; `bloom` plants, food, spring; `halftone` print, music; `tiles` craft, interiors, pattern; `blocks` building, product, bold brands.
- `fade="left|right|top|bottom|center"` clears that side for words. Put text there, never across the busiest part. `density="0.5"` to `"2"`. `live` moves it gently.
- `inline` makes it an ordinary block you can size, instead of a ground.
- One per page, large, and only if it says something about the subject. If the subject itself can be drawn (a boat, a loaf, a floor plan), draw that in SVG instead, big and simple, in `--accent`, `--band`, `--c1`…

**Tones.** `data-tone` on any element resets its colours and everything inside: `dark` near black; `band` the brand's big colour; `accent` the accent as a ground; `tint` a pale wash of it; `surface` a step off the page.
