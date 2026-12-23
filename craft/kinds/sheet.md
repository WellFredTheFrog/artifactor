Kind: sheet. A spreadsheet people fill in together, or a calculator with its working shown. Load `<script src="/_kit/sheet.js"></script>` and put a plain `<table>` in `<af-sheet>`. The first cell is A1.

```html
<h1><span data-cell="D8">…</span> for <span data-cell="B1">…</span> guests</h1>
<label>Guests <input type="range" min="30" max="160" data-cell="B1"></label>
<af-sheet label="Costs"><table>
<tr><th data-k="note">Guests</th><td class="in">84</td></tr>
<tr><td></td></tr>
<tr><th data-k="head">Item</th><th data-k="head">Each</th><th data-k="head">Count</th><th data-k="head" data-bar>Cost</th></tr>
<tr><td>Hall</td><td data-format="£0,0">2400</td><td>1</td><td data-format="£0,0">=B4*C4</td></tr>
<tr><td>Dinner</td><td data-format="£0,0">55</td><td>=B1</td><td data-format="£0,0">=B5*C5</td></tr>
…
<tfoot><tr><td>Total</td><td></td><td></td><td data-format="£0,0">=SUM(D4:D7)</td></tr></tfoot>
</table></af-sheet>
<af-chart type="hbar" label="Where it goes" format="£0,0" data-x="A4:A7" data-y="D4:D7"></af-chart>
```
- **The page follows the cells** (the controls kit is included). Anything with `data-cell="D8"` shows that cell, live; an input or slider with it changes the cell; an `<af-stat data-cell>` counts it; a chart with `data-x` and `data-y` draws a range. `data-local` keeps a person's slider to themselves. This is what makes a sheet worth opening: put the answer above it, large, and let people move what it depends on.
- **Cells**: `class="in"` for the few people should change; `data-k="head|total|title|note"`; `data-format="£0,0"`, `"0.0%"`, `"0 kg"`, `"check"` (TRUE and FALSE as ticks).
- **On a heading cell**, for its whole column: `data-bar` (bars behind the numbers), `data-heat`, `data-options="Keep, Drop, Reprice"` (a menu), `data-format`.
- **Formulas**: arithmetic, ranges, `SUM AVERAGE MIN MAX COUNT COUNTIF SUMIF SUMPRODUCT IF IFERROR ROUND ROUNDUP VLOOKUP`, dates, text. Count rows carefully, header rows included, and check every result in the picture.
- `plain` hides the letters and formula bar, for a table that only needs filling in. `fill` makes the sheet the whole page.
- Never type a number a formula should work out. Units in headers. Say in a line what it decides and which cells to change.
- From script: `sheet.value("D8")`, `sheet.set("B1", 90)`, `sheet.range("A4:A7")`, and the `cells` event.
