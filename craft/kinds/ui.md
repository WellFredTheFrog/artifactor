## Controls

`<script src="/_kit/ui.js"></script>` makes ordinary HTML controls look finished, in the page's own look. No classes needed for fields, checkboxes, sliders, selects, `progress`, `dialog`.

```html
<label>What are you bringing?<input name="dish" placeholder="Lentil salad"><small>Everyone can read this.</small></label>
<label>How many will it feed?<span class="count"><input type="number" value="6" min="1"></span></label>
<label><input type="checkbox">It has no nuts in it</label>
<label class="row">Remind me on Friday<input type="checkbox" role="switch"></label>
<fieldset class="pick"><legend>Show</legend><label><input type="radio" name="v" checked>All</label><label><input type="radio" name="v">Mine</label></fieldset>
<button class="primary">Put it on the table</button>
```
- **Buttons**: plain, `primary` (one per view), `outline`, `quiet`, `danger`; sizes `big`, `small`, `wide`; `icon` with an `aria-label`; `aria-busy="true"` while it works. Links: `<a class="button primary">`.
- **Choosing**: `fieldset.pick` for 2 to 4 short options (its legend is only read aloud: put the question above it); `<div class="choices">` holding `<label><input type="radio"><span>Name<small>Detail</small></span></label>` for bigger ones; a select past seven.
- **Dialog**: `<dialog id="new">` opens from `<button data-open="new">`, closes with `data-close`, and is a sheet from the bottom on phones. Buttons go in `<div class="actions">`.
- **Menu**: `<button popovertarget="m">` and `<menu popover id="m" class="menu"><button>Rename</button><hr><button>Delete</button></menu>`.
- **Tabs**: `<af-tabs key="view"><section data-tab="Today">…</section><section data-tab="All">…</section></af-tabs>`; `look="pill"`. With `key`, the address remembers which.
- **Showing**: `ul.list > li` rows with `<span class="grow">Name<small>Detail</small></span>`; `<af-face user="ID">` or `name="Mina Park"`, several in `<span class="faces">`; `<span class="tag" data-is="good|warn|bad|accent">`; `table.table` with `.num` cells; `details.fold`; `.panel`; `.empty` holding `<strong>`, `<p>` and a button; `data-tip="…"` on anything.
- **Saying**: `artifactor.toast("Deleted", { action: "Undo", run: () => … })`. `if (await artifactor.ask("Close the vote?", { text, yes: "Close it", tone: "bad" })) …`; with `input: ""` it returns what was typed, or null.

The kit owns these class names, so don't use them for something else: `button primary outline quiet danger big small wide icon count row pick choices actions menu list grow faces tag table num fold panel empty`.

It gives you parts, not a layout. Lay the screen out yourself, and let one thing on it be large.
