# What a page can do here

A page is HTML you publish, with any other files beside it. It runs on its own address, apart from everything else. Inline scripts and styles are fine. Libraries load from cdnjs, jsDelivr, unpkg, esm.sh, or Google Fonts; other hosts are blocked unless the page declares them.

Declare abilities in one block inside the page. Leave out what you don't use:

```html
<script type="application/json" id="artifactor">
{
  "db": { "guests": { "write": "own" }, "settings": { "write": "editor" } },
  "connect": ["api.open-meteo.com"],
  "tweaks": [{ "var": "--accent", "label": "Accent", "type": "color", "value": "#0a7a5a" }]
}
</script>
```

`window.artifactor` is already there. Nothing to import.

**Shared data.** Records are plain objects; everyone sees changes at once, and the page sees its own writes immediately.
```js
const guests = artifactor.db("guests");
const stop = guests.live(rows => draw(rows), { where: { coming: true }, orderBy: "-_made", limit: 200 });
await guests.add({ name, dish });            // → { id, name, dish, _by, _at, _made }
await guests.update(id, { dish, seats: { $inc: 1 }, tags: { $push: "vegan" } });
await guests.remove(id);
```
Rules per collection: `read` and `write` are `viewer`, `contributor`, `editor` or `owner`; `write: "own"` lets people change only what they added (editors can tidy up), `"author"` is stricter; `"read": "own"` keeps records private to each person; `"perPerson": true` allows one record each, for votes and RSVPs. Default: viewers read, contributors write. The owner chooses in Share whether people with the link are viewers or contributors, so check `artifactor.me.can.write` and say so kindly when it's false. Never write when the page loads.

**People.** `await artifactor.ready`, then `artifactor.me` is `{id, name, guest, color, can: {write, edit, comment}}`. `await artifactor.people(ids)` gives names and colours for `_by`.

**Right now.** `const r = artifactor.room("table")`; `r.set({x, y})` shares your state, `r.onPeers(peers => …)` gives everyone's (`peer.user.name`, `peer.state`, `peer.me`), `r.send("cheer", data)` and `r.on("cheer", (data, from) => …)` for passing messages. Nothing here is stored.

**A model.** `await artifactor.ai(prompt, { onText: soFar => …, schema, images })`. Returns text, or the parsed value with a JSON schema. Needs `"ai": true`. The page's owner pays; always call it from a click, and show a clear failure.

**Files.** `const f = await artifactor.files.upload(file)`, then use `f.url` in `src`. `artifactor.download("plan.csv", text)` saves to the viewer's device.

**APIs with a key.** Declare a route and keep the key on the server: `"api": {"weather": {"url": "https://api.example.com/v1", "headers": {"authorization": "Bearer ${WEATHER_KEY}"}, "cache": 300}}`, then `artifactor.api("weather/today?city=Oslo")`. The owner saves WEATHER_KEY in Settings.

**Tweaks** are controls the owner gets beside the page: `color`, `range` (min, max, step, unit), `select` (options), `toggle`, each bound to a CSS variable (`var`) or a `data-` attribute on the root (`attr`). Give each the `value` your CSS already has; it only takes over once the owner changes it, so dark mode keeps its own colours. Offer three to six that are really worth changing.

**New versions** replace the page in open windows without losing form input or scroll. To carry more across: `artifactor.keep(() => state, old => state = old)`.

**Kits**, for things that are hard to get right: `/_kit/chart.js`, `/_kit/deck.js`, `/_kit/board.js`, `/_kit/sheet.js`, `/_kit/doc.js`, `/_kit/canvas.js`. Ask `start` with the kind to get the instructions.

Pages written for Claude artifacts (`window.claude.use("db")` and friends) run here as they are.
