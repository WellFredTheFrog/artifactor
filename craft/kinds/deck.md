Kind: deck. Load `<script src="/_kit/deck.js"></script>` and write `<af-deck><section>…</section>…</af-deck>`. The stage is always 1920×1080 and scales itself: design in those pixels, body text 32px and up, titles 72 to 140px, margins 96px or more.
- One claim per slide, written as a sentence in the title. If a slide needs two sentences, it's two slides.
- The deck is an argument: read the titles alone, in order, and they should tell the whole story.
- Show it. A number at 400px, one chart, one diagram, one photograph-sized drawing. Bullets are a last resort, three at most.
- Repeat a layout only when the content repeats. Across ten slides use at least five compositions, including one that is nearly empty and one that is full bleed.
- Set the deck's look on `af-deck` and `section` in one style block; change a slide's mood with `data-tone="dark"`, `"accent"` or your own class.
- Reveal with `data-step` on elements only when order matters. Put what the speaker says in `<aside class="notes">`.
- Included: arrow keys, overview (O), presenter view (P), following along live, print and PDF, PowerPoint export with editable text.
