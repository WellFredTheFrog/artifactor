Kind: game. It has to feel good in the first five seconds.
- Start with one tap or key; teach by letting them do it, not with a rules screen. Works with touch, mouse and keyboard.
- Fixed-step update, `requestAnimationFrame` draw, `devicePixelRatio` handled, pause when hidden.
- Juice within reason: a squash on landing, a short hit-stop, particles in the page's own colours, sound from WebAudio with a visible mute, off until the first input.
- Give it an original world. Not a neon arcade grid, not a clone of a known game's characters or name.
- Rising difficulty, a clear end, instant restart. Scores: `artifactor.db("scores")` with `"write": "own"`, showing names.
- Think who holds it. One thumb on a phone: big targets near the bottom, nothing under the hand. Small children can't read a hint, so show it. In a car or on a train, keep the background still and don't need the network: `localStorage` for scores, no loading between rounds. Two people, one phone: "Pass it over. Who's next?"
- Name the other screens in the artifactor block (`"screens"`: playing, about to lose, lost, won), so each is checked and photographed. The first screen is the one that needs it least.
- Stop the page from scrolling under fingers: `touch-action: none` on the play area only.
