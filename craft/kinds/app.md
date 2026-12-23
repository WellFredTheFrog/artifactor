Kind: app. A small tool people do something with, probably together.
- The first screen is the tool, working, with believable starting content shown but not saved. No landing page in front of it.
- Decide what each person can change and say it in the manifest: `"db": {"votes": {"write": "own", "perPerson": true}}`.
- Every action answers at once: writes appear immediately, failures say what happened and keep the person's input.
- Design the empty, full, long-text and offline states. An empty state is an invitation with one button.
- Show who did what: names and colours come from `artifactor.people(ids)`. Presence only when it helps ("Mina is typing").
- Undo beats "Are you sure?". Keyboard works. The phone version is the real version.
