Kind: design. Screens, mockups, options side by side, brand sheets, storyboards, posters in several sizes. Load `<script src="/_kit/canvas.js"></script>` and build each screen in real HTML at its true size; people pan, zoom and step through them.

```html
<af-canvas>
  <h1>Buying a ferry ticket</h1>
  <p>Two directions for the same job.</p>
  <af-row name="A. Pick a sailing" note="The timetable is the shop.">
    <af-frame name="Today's sailings" id="times" device="phone"><div class="screen">…</div></af-frame>
    <af-frame name="Pay" id="pay" device="phone"><div class="screen">…</div></af-frame>
    <af-note><h3>Why it works</h3><p>Most people arrive knowing which boat they want.</p></af-note>
    <af-link from="times" to="pay">Tap a time</af-link>
  </af-row>
  <af-row name="B. Start on the website"><af-frame name="Home page" device="browser" url="skerry.example">…</af-frame></af-row>
</af-canvas>
```
- `device`: `phone` 390×844, `tablet`, `browser` 1280×800, `watch`; or `size`: `desktop`, `a4`, `card`, `square`, `story`; or `width` and `height`. Without a height a frame is as tall as what's in it. `bare` takes the paper away.
- Frames share the page's CSS, so write one set of styles for all of them. Percent heights and `cqw` measure the frame; don't use `vw`, `vh` or `position: fixed`. A `phone` comes with its clock and home bar drawn in; keep 56px clear at the top and 30px at the bottom for them (`status="none"` leaves them out).
- Finish the screens: real words, real figures, states that happen, controls from the controls kit. A frame should pass for a screenshot of the shipped thing.
- Alternatives differ in structure, not colour: another first step, another shape, another idea of what matters. Two or three. Say in a note beside each, or in the row's `note`, what it's good at and where it's weak, and which you'd pick.
- People arrive on the first row of screens, and everything is one press away. Two to four frames in a row, more rows rather than longer ones, and the notes in a row of their own or short beside each screen.
- **Each option in its own look**: `<af-frame look="herbarium">` gives everything in that frame another look's colours, type and shape, by the names used in `/_look/NAME.css`. Your own tokens work too: set them on a class around the screen.
- As files: `export` as png with `frame: "Pay"`, or `frame: "all"` for one each. `square`, `story` and any frame 1000px wide or more come out at exactly their own size.
- After publishing you get every frame up close. `look --slide 2` shows one alone; clicks inside a frame bring it close first.
- Fill the frame. Check that nothing is cut off at the bottom and that no screen is half empty.
