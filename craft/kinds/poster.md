Kind: poster. One composition, read across a room, then up close.
- Compose for a fixed ratio inside the viewport (say 4:5) and size everything in container units (`container-type: size`, `cqw`, `cqh`), so it's the same poster at every size. On a phone it fills the screen.
- One element takes half the area or more: a word, a number, a drawing. Everything else is small and exact. If you can't say which element, start again.
- Fill the sheet. Colour runs to the edges. Break the grid once, on purpose: crop something, let type and image touch, turn a line of text on its side.
- Draw the subject, large and simple, in two or three flat colours, with shapes that come from it. Or let the letters be the picture. The drawing kit makes a good ground, and is rarely enough alone.
- Facts (date, place, price) in one tidy block, never sprinkled.
- Two colours and the paper is plenty.
- Several sizes (square post, story, A3)? Recompose for each one: a poster scaled into a story is a small poster. Put them side by side with the canvas kit (kind `design`), one frame per size, and take them out as files with `export` as png and `frame: "all"`; or make a second HTML file beside this one and export it with `path`, `width` and `height` for exactly that many pixels.
- `<af-qr value="https://…" label="Book a place"></af-qr>` from `/_kit/qr.js` is a code to scan, in the poster's colours. Without `value` it opens this page.
- For print, `@page { size: A3; margin: 0 }`, and in `@media print` the poster exactly one sheet: `width: 100vw; height: 100vh`. The picture of the printed sheet comes back when you publish.
