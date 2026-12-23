/** What each of the kits' own elements listens to. Anything else written on one does nothing, and the check says so. */
export const KNOWN: Record<string, string> = {
  "af-chart": "type label unit height format min max curve highlight total target from columns fill x-format x-unit trend today",
  "af-stat": "value was label format note spark good",
  "af-deck": "foot motion",
  "af-doc": "toc plain paper collection",
  "af-board": "label inline quiet votes cols collection flow",
  "af-canvas": "inline label",
  "af-row": "name note",
  "af-frame": "name device size width height bare url look row status note",
  "af-link": "from to",
  "af-note": "row width height name",
  "af-sheet": "label plain fill title rows cols list collection used",
  "af-art": "kind seed density fade inline soft still live",
  "af-qr": "value label address",
  "af-tabs": "key label",
  "af-face": "name user color",
};
/** Everyday attributes any element may carry. */
const EVERYONE = /^(id|class|style|slot|hidden|title|lang|dir|role|tabindex|part|is|inert|popover|draggable|contenteditable|spellcheck|placeholder|autofocus|nonce|on\w+|data-.*|aria-.*)$/;
/** Set by the elements on themselves. */
const OWN = /^(alone|rolls|overview|touch|empty|readonly|dim|style-af|used)$/;
export const strays = (tag: string, attrs: string[]) => { const k = KNOWN[tag]?.split(" "); return k ? attrs.filter((a) => !k.includes(a) && !EVERYONE.test(a) && !OWN.test(a)) : []; };
