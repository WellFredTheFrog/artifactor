Kind: board. For whiteboards, flowcharts, architecture and process diagrams, retros, roadmaps, mind maps. Load `<script src="/_kit/board.js"></script>` and give it items as JSON. It lays them out, draws arrows that go round things, and everyone moves them live. **Leave out `x` and `y`**: the layout is better than guessed coordinates.

```html
<af-board label="What happens to an order"><script type="application/json">
{"items": [
  {"type": "title", "text": "What happens to an order"},
  {"id": "buy", "type": "round", "text": "Customer taps Buy", "look": "solid", "color": "ink"},
  {"id": "stock", "type": "diamond", "text": "In stock?"},
  {"id": "pay", "type": "box", "text": "Take payment\nCard or wallet, 3 tries", "color": 0},
  {"id": "wait", "type": "box", "text": "Offer a date"},
  {"id": "db", "type": "store", "text": "Orders"}
], "arrows": ["buy -> stock", "stock -> pay: yes", "stock -> wait: no", "wait -> pay", "pay --> db: event"]}
</script></af-board>
```
- **Types**: `box`, `round` (start, end), `diamond` (a question), `store` (a database), `circle`; `note` (sticky), `card` (with `tag`), `title`, `text`, `frame`, `image` (`src`). The first line of `text` is the name, the lines after it are detail.
- **Arrows**: `"a -> b: words"`, dashed with `-->`, both ways with `<->`.
- **Frames** group things: `{"type": "frame", "id": "now", "text": "Now\nJanuary to March"}` and `"in": "now"` on what belongs there. Frames stand side by side in the order written; a frame lays out what's inside, `"cols": 2` to choose. For a retro, a roadmap or a kanban: one frame per column, notes or cards inside. For architecture: a frame per system, arrows across.
- **Colour**: `color` 0 to 7 from the page's palette, or a name (`"yellow"`, `"ink"`). `look`: `soft` (usual), `solid`, `line`. Colour the two or three things that matter and leave the rest plain; say what a colour means.
- `"flow": "down"` on the top object for decision trees and org charts. `votes` on `<af-board>` puts a vote button on notes. `quiet` hides the tools, for a diagram that's only read.
- The board fills the window, so a heading of your own above it won't show: use a `title` item. `<af-board inline>` sits in a page, 72vh tall, between other things.
- It opens showing everything, or on its first frame when everything would be too small to read. Aim for all of it readable at once: fewer things, or two boards. Many steps read best left to right. **A flow beside columns of notes**: put the steps in a frame, `"flow": "down"` on it, and the notes in frames beside it with `"cols": 2`.
- What people move, write and vote stays when you publish again, so to change a board they've used, change the records with `data` (collection `board`).
- A working board starts half finished: a frame per question, a few honest notes, clear room to add. A diagram is complete, has 5 to 15 things, verbs on its arrows, and one obvious place to start.
