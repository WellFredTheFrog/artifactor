## Charts

`<script src="/_kit/chart.js"></script>`, then one element per chart. It follows the theme and the brand, resizes, labels itself directly, has hover and keyboard readouts and a table for screen readers.

```html
<h2>Wednesday lunch is where we lose people</h2>
<af-chart type="line" label="Orders by day" unit="Orders" height="340">
  {"x": ["Mon","Tue","Wed"], "series": [{"name": "This week", "values": [31, 22, 38]}, {"name": "Last week", "values": [28, 30, 41], "quiet": true}],
   "mark": {"y": 40, "label": "Kitchen limit"}}
</af-chart>
```
Pick by what you're saying:

| To show | `type` | Data |
|---|---|---|
| change over time | `line`, `area`, `bar` | `x`, `series` or `values`. Dates as `YYYY-MM-DD` |
| what happens when | `timeline` | `spans: [{name, from, to, note, group}]`; leave out `to` for a single day. `mark` shades a period; `today` on the element draws the line for now |
| who's biggest | `hbar` | `x`, `values`; add `"highlight": "Rye"` |
| parts of a whole over time | `stack` | `x`, `series` |
| shares, side by side | `split` | `x`, `series` |
| two moments compared | `range` (a gap per row), `slope` (ranks changing) | `x`, two `series`; for slope two `x` and many `series` |
| what added up to the total | `waterfall` | `x`, `values`, `"total": ["End"]` |
| where people drop out | `funnel` | `labels`, `values` |
| one share or a target | `gauge` | `value`, `target` |
| a few parts of one thing | `donut` (up to 5), `units` (one square each) | `labels`, `values` |
| many parts of one thing | `treemap` | `labels`, `values` |
| where it comes from and goes | `flow` | `links: [{from, to, value}]` |
| whether two things go together | `scatter` | `points: [{x, y, r, label, group}]`; `trend`, `x-unit` |
| a pattern across two things | `heat`; days of a year: `calendar` | `rows`, `cols`, `values`; or `x` dates, `values` |

- `format="$0,0"`, `"0.0%"`, `"0a"` (12K), `"0 min"`. `unit` names the measure. `min`, `max`, `height`; `fill` takes the parent's height.
- A line is smooth where the figures move gently and straight where they jump about; `curve="straight"`, `"smooth"` or `"step"` decides it.
- `highlight` one thing and the rest go quiet: the quickest way to make a chart say something. It can stand in the data or in the tag (`highlight="Actual"`). Plan against actual is an `hbar` of two with the actual lit. `"quiet": true` on a series does the same. `mark` adds a line (`y`), a moment (`x`, `text`) or a span (`from`, `to`, `label`), or a list of them.
- `<af-stat label="On time" value="0.914" was="0.89" format="0.0%" spark="4 6 5 8 9">` is one figure with its change and a small line. `good="down"` when less is better; `size="xl"` for the one that matters; `note` for words.
- **From a table on the page**: `<af-chart type="stack" from="#rota" columns="Early,Late"></af-chart>` draws that table and follows it when someone edits a figure. Without `columns` it takes every column of numbers.
- From script: `el.data = {...}`.
- The heading above says the finding, not the chart's name. One axis only; for two units, two charts. Give the important chart real size: full width and 340px or more. A row of small equal charts says nothing is important.
