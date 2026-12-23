## Chart kit

`<script src="/_kit/chart.js"></script>`, then one element per chart. It draws SVG, follows the theme and brand, resizes, has hover and keyboard readouts, a legend when there are two or more series, and a table view for screen readers.

```html
<af-chart type="line" label="Weekly orders" unit="orders" height="320">
  {"x": ["Mon","Tue","Wed"], "series": [{"name": "This week", "values": [31, 44, 38]}, {"name": "Last week", "values": [28, 30, 41], "quiet": true}],
   "mark": {"y": 40, "label": "Kitchen limit"}}
</af-chart>
```
Types: `line`, `area`, `bar`, `hbar` (long names, rankings), `stack`, `scatter` (`points: [{x, y, r, label, group}]`), `donut` (2 to 5 parts of a whole), `spark` (no axes, inline), `heat` (`rows`, `cols`, `values`). Dates as `YYYY-MM-DD` get a time axis. From script: `el.data = {...}`. Options: `format="$0.0a"`, `"0%"`, `"0,0"`; `min`, `max`; `"note"` under the chart.
Say the finding in the heading above the chart ("Wednesday lunch is where we lose people"), not the chart's name. One axis only. If two measures have different units, draw two charts.
