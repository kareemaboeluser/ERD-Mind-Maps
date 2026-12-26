# Template

This folder is the source of every mind map. It is extracted from the shipped code (tools/extract-template.py)
so it can never drift into a lookalike of the real thing.

- `page.html` — shell and markup, `{{PLACEHOLDER}}` only
- `styles.css` — all CSS
- `app.js` — all interaction
- `data.example.json` — the shape of the content you write
- `assets/` — font + channel avatar, inlined at build time

Build: `node new-map.mjs maps/<lecture>.json <outFolder>`
Read `../STANDARD.md` for the content and interaction rules the generator enforces.
