#!/usr/bin/env node
/* new-map.mjs — build one complete, self-contained mind-map folder from a map JSON.
 *
 *   node new-map.mjs <map.json> [outDir]
 *
 * The map JSON is the only thing that changes between maps. Everything else comes from _template/.
 * Output is a single index.html with the font, the avatar, the styles and the script inlined:
 * no build step, no CDN, nothing external at view time.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TPL = path.join(HERE, '_template');
/* assets live with the template so a fresh clone of the repo can build without extra files */
const ASSETS = fs.existsSync(path.join(TPL, 'assets')) ? path.join(TPL, 'assets') : path.join(HERE, 'assets');

const die = (msg) => { console.error('error: ' + msg); process.exit(1); };

/* ---------- read ---------- */
const jsonPath = process.argv[2];
if (!jsonPath) die('usage: node new-map.mjs <map.json> [outDir]');
const spec = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const outDir = process.argv[3] || path.join(HERE, 'out-new', spec.slug || 'map');

/* ---------- validate the content rules from STANDARD.md ---------- */
const problems = [], notes = [];
const slugify = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

if (!spec.title) problems.push('title is required');
if (!Array.isArray(spec.branches) || spec.branches.length < 6 || spec.branches.length > 8)
  problems.push(`branches must be 6-8 (got ${(spec.branches || []).length})`);

const usedIds = new Set();
let nodeCount = 0, maxDepth = 0;

function expand(node, ctx, depth, branchIdx) {
  const out = {};
  let id = slugify(node.t) || 'node';
  if (usedIds.has(id)) { let i = 2; while (usedIds.has(id + '-' + i)) i++; id = id + '-' + i; }
  usedIds.add(id);
  out.id = id;
  out.title = node.t || '';
  out.icon = node.i || (depth === 1 ? '•' : (ctx.branchIcon || '•'));
  out.category = node.cat || ctx.category;
  out.branchIndex = branchIdx;
  out.side = branchIdx % 2 === 0 ? 'right' : 'left';
  out.isHighYield = !!node.hy;
  out.summary = node.s || '';
  out.mechanisms = node.m || [];
  out.clinicalPearls = node.c || [];
  out.values = (node.v || []).map((x) => ({ label: x.l, value: x.v }));
  out.flashcards = (node.f || []).map((x) => ({ q: x.q, a: x.a }));
  const kids = node.k || [];
  out.children = kids.map((k) => expand(k, { category: out.category, branchIcon: out.icon, parentTitle: out.title }, depth + 1, branchIdx).node);

  if (!out.title) problems.push(`node without a title at depth ${depth}`);
  if (out.title.length > 46) notes.push(`long card label (${out.title.length} chars): ${out.title}`);
  if (depth > 0) {
    nodeCount++;
    if (depth > maxDepth) maxDepth = depth;
    if (!out.summary && !out.mechanisms.length && !out.children.length)
      problems.push(`empty node (no summary, no detail, no children): ${out.title}`);
    if (!out.summary) notes.push(`no summary: ${out.title}`);
  }
  const parentTitle = (ctx.parentTitle || '').toLowerCase().trim();
  if (depth > 1 && out.title.toLowerCase().trim() === parentTitle)
    problems.push(`child restates its parent: "${out.title}"`);
  /* runaway guard only: depth follows the content (STANDARD.md), this just catches a map that has
     grown into a chain instead of a map. */
  kids.forEach((k) => { if (depth + 1 > 8) problems.push(`runaway depth past 8 levels (a guard, not a shape rule): ${k.t}`); });
  return { node: out, kids };
}

const branches = (spec.branches || []).map((b, i) => {
  const r = expand(b, { category: b.cat || 'General', branchIcon: b.i || '•', parentTitle: spec.title }, 1, i);
  return r.node;
});

/* no node-count target: a map carries the facts the lecture has, at the depth they need (STANDARD.md).
   What is worth a note is a structural hole: a branch with no children at all. */
if (branches.some((b) => !(b.children || []).length))
  notes.push('a top-level branch has no children: ' + branches.filter((b) => !(b.children || []).length).map((b) => b.title).join(', '));
if (problems.length) {
  console.error('Content check failed:\n  - ' + problems.join('\n  - '));
  process.exit(2);
}

/* ---------- assemble ---------- */
const data = {
  lectureLine: spec.lectureLine || spec.title,
  title: spec.title,
  subject: spec.subject || '',
  root: {
    id: 'root',
    title: spec.title,
    icon: spec.rootIcon || '🧬',
    category: 'Overview',
    branchIndex: 0,
    side: 'right',
    isHighYield: true,
    summary: spec.summary || '',
    /* the root card can carry its own notes too; older maps shipped with them, so the spec may supply
       them as rootM/rootC/rootV/rootF. Specs without those keys are unaffected. */
    mechanisms: spec.rootM || [],
    clinicalPearls: spec.rootC || [],
    values: (spec.rootV || []).map((x) => ({ label: x.l, value: x.v })),
    flashcards: spec.rootF || [],
    children: branches
  }
};

const read = (p) => fs.readFileSync(p, 'utf8');
const page = read(path.join(TPL, 'page.html'));
const styles = read(path.join(TPL, 'styles.css'));
const appJs = read(path.join(TPL, 'app.js'));
const font = fs.readFileSync(path.join(ASSETS, 'inter-400.woff2')).toString('base64');
const avatarFile = path.join(ASSETS, 'avatar96.jpg');
const avatar = fs.existsSync(avatarFile) ? 'data:image/jpeg;base64,' + fs.readFileSync(avatarFile).toString('base64') : '';
const banner = spec.banner || {};

const fills = {
  '{{PAGE_TITLE}}': (spec.title + ' · Mind Map'),
  '{{DESC}}': ('Interactive mind map · ' + spec.title + (spec.subject ? ' · ' + spec.subject : '')),
  '{{TITLE}}': spec.title,
  '{{KICKER}}': spec.kicker || (spec.subject || 'Mind Map'),
  '{{STYLES}}': styles.replace('{{FONT_B64}}', font),
  '{{APP_JS}}': appJs,
  '{{DATA}}': JSON.stringify(data),
  '{{AVATAR_SRC}}': avatar,
  '{{BANNER_TEXT}}': banner.text || '',
  '{{BANNER_URL}}': banner.url || '#',
  '{{BANNER_CTA}}': banner.cta || ''
};

let html = page;
for (const [k, v] of Object.entries(fills)) {
  if (!html.includes(k)) die('template is missing ' + k);
  html = html.split(k).join(v);          // plain split/join: no $-pattern surprises
}
const left = html.match(/\{\{[A-Z_]+\}\}/);
if (left) die('unfilled placeholder ' + left[0]);

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html);
fs.writeFileSync(path.join(outDir, 'map.json'), JSON.stringify(spec, null, 2) + '\n');

const kb = (Buffer.byteLength(html) / 1024).toFixed(0);
console.log(`built ${path.join(outDir, 'index.html')}  nodes=${nodeCount}  branches=${branches.length}  depth=${maxDepth}  ${kb}KB`);
if (notes.length) console.log('notes:\n  - ' + notes.slice(0, 12).join('\n  - '));
