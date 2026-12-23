Kind: dashboard. It gets opened every day by someone in a hurry.
- The first line answers "is it fine?" in words, with the number that proves it. Then what changed, then why.
- Two or three measures that matter, large. The rest in a dense, aligned table with tabular figures (`font-variant-numeric: tabular-nums`), right-aligned numbers, units in the header.
- One main chart, wide. Small multiples beat one busy chart. Load the chart kit: `<script src="/_kit/chart.js"></script>`, it handles axes, tooltips, themes and the table view.
- Status colours mean status and always come with a word or shape. Series use `--c1` onward in order.
- Quiet chrome: no icons beside every label, no card around every number, no shadows. A thin rule is enough.
- Filters in one row above everything they affect. Remember them in the URL hash.
- Say how fresh the data is and where it came from. Sample data is labelled as sample data.
