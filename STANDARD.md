# Mind map standard

Every mind map built for this project comes out of `_template/` through `new-map.mjs`. This file is the
contract: if a map does not meet it, it is not finished.

```
_template/page.html          page shell + markup, placeholders only
_template/styles.css         all styling (font inlined as {{FONT_B64}})
_template/app.js             all interaction (layout, camera, drawer, search, outline, theme)
_template/data.example.json  the shape of the content you write
_template/assets/            the font and the channel avatar, inlined at build time
new-map.mjs                  content JSON -> one complete, self-contained folder
maps/*.json                  the content, one file per lecture
```

Build a map:

```
node new-map.mjs maps/<lecture>.json <folder>
# writes <folder>/index.html  (single file: font, avatar, CSS and JS inlined, no network at view time)
```

Copy the folder into the site, add it to the index page, publish. The output is static: no build step,
no CDN, no external request when a student opens it.

## Content

- One lecture per map.
- 6 to 8 top-level branches.
- Every card carries a fact of its own: a mechanism step, a value, a distinction, a clinical point.
- A card that only holds a word or two, or that restates the card above it, is merged into that card
  instead of standing on its own.
- A group of siblings that each hold a single short fact becomes one card holding all of them.
- Depth follows the content. Some maps run three levels and some four; a level is never added to reach a
  shape, and a thin card is never kept to fill one.
- A merge never drops a fact: everything a merged card said moves into the card that absorbs it.
- Card labels stay short enough to read at 390 px. The generator warns above 46 characters.
- Every fact must be traceable to the lecture. Nothing invented, nothing from general knowledge that the
  lecture did not say.

The generator refuses to build when: fewer than 6 or more than 8 branches, a node with no title, a node
with no summary/detail/children, a child whose title repeats its parent, or depth past 8 levels. That
depth guard is a runaway guard only, not a shape rule: it catches a map that has grown into a chain,
and any depth up to 8 is allowed because depth follows the content.

## Study order

- The connector from the central node to each branch carries its study-order number, and the branch card
  carries the same number. Numbering restarts per parent, so "open the 2nd child next" is unambiguous.
- Order follows the lecture's own teaching sequence, not alphabetical order and not importance.
- The outline view shows the same numbering: branches 1..6, their children 1.1, 1.2.

## Interaction (mobile first; this is the part that gets used on a phone)

- Loads with the camera fitting the map, root centred, nothing folded.
- Every card with children carries a 38-40 px number button on its corner: dashed ring when folded,
  solid when open. Tapping it unfolds one level and moves the camera so that node and its children fill
  the free area. Tapping it again, once its children are already on screen, folds it.
- The circle keeps that size on screen. The tap box around it is an invisible overlay driven by the
  camera zoom, so the target is at least 44 px on screen at the load zoom and at every zoom above it,
  and shrinks with the map below 45%. It opens right and down only, so its top edge never rises above
  the badge: it never covers the end of the card's title, never reaches left into the card body, and
  never takes a tap meant for a neighbouring card.
- Tapping the card body opens the reading drawer. On a phone the drawer tops out at 62% of the viewport
  height, and the map above it stays live.
- Every tap that opens something brings what it opened fully on screen, at every level: after a branch
  opens, that card and the children that just appeared sit inside the visible area with a margin, and a
  touch that cuts the camera's move short completes it instead of leaving it half-way. Nothing that was
  opened is ever clipped or off-screen, and nothing needs a pan to reach.
- No scrim anywhere. A tap on the map while the drawer is open dismisses the drawer and the same tap
  lands on whatever was under the finger.
- The card being read is never left behind the drawer: opening a card re-centres it in the space the
  drawer leaves, and stepping through cards with Previous/Next does the same.
- Titles never truncate mid-word.
- Pinch to zoom, drag to pan, double-tap empty canvas to fit, buttons for zoom in/out/fit.
- Acceptance bar: any fourth-level node is reachable in at most 3 taps from load, measured on a 390 px
  viewport, with no panning and no pinching.

## Visual

- Light and dark, dark is the default on a device that prefers dark.
- One accent colour per top-level branch, inherited by that branch's whole subtree.
- Soft surfaces, 12-16 px radius, generous padding, no hard borders on the cards.
- Connectors are smooth curves, never elbows.
- Motion on every unfold: cards ease into place and the camera animates. No jump cuts.

## Delivery

- Static site: one folder per map, one `index.html` in it.
- An index page listing every map by lecture name, linking to the folders.
- Self-contained: the font, the avatar, the styles and the script are inlined. No build step and no
  fragile external dependency at view time.
- Share the live GitHub Pages link only, never the repository link.

## QA checklist before publishing

1. Tap count from load to the deepest node: 3 or fewer, on a 390 px viewport, taps only - and to a
   fourth-level node where the map has one. After each opening tap, the card that appeared is fully
   inside the viewport with a margin, measured on the rendered element at 390x844.
2. The number circle looks exactly as designed, and its tap box measures at least 44 px at the load
   zoom and above, checked on the rendered element in a browser at 390x844, never from the CSS. A tap
   on the card's title still opens the card; a tap just outside the circle opens the branch; no tap box
   covers card text or takes a neighbouring card's tap.
3. No card title truncated and no word broken mid-word at 390 px.
4. The drawer never covers the card being read - including every card reached with Previous/Next - and
   the map responds while it is open.
5. Node count recorded, and no child repeats its parent.
6. Both themes checked.
7. Index page: every link resolves, no dead entries.
