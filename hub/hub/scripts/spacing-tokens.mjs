#!/usr/bin/env node
// Swaps fixed spacing numbers that are exactly a shared step (kit/tokens.css --sp-*) for that step. Changes nothing one can
// see: 8px becomes var(--sp-2), which is 8px in every look, light and dark and at every width (the scan refuses to run
// when a step is set twice; a look file may set them, the run then says so). Run it again on every joined copy; a second run finds nothing left to do.
//   node scripts/spacing-tokens.mjs <hub folder>            only counts
//   node scripts/spacing-tokens.mjs <hub folder> --write    writes, scratch copies only (never the live tree)
//                                                           and the rows of the page rule (conformance/fixedSpacing.allow.json)
//   ... --list <file>   every fixed number with file, line and what happens to it, as JSON lines
// It swaps margin, padding and gap (scroll- forms too). Listed, never touched: positions (inset, top ...), 1 px, numbers
// between two steps, the look files, drawings (spacing-scan.cjs DRAWN), and numbers inside calc() or a var() fallback: there a
// 16 is mostly an icon's size, not room. The --pad-* and --gap-* roles differ from look to look, so no number equals one.
import { readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const { DRAWN, drawn, fixedSpacing, isLook, stepsOf, scan, tokenFor } = createRequire(import.meta.url)('./lint/spacing-scan.cjs');
const args = process.argv.slice(2);
const write = args.includes('--write');
const listAt = args.indexOf('--list');
const listFile = listAt >= 0 ? args[listAt + 1] : null;
if (listAt >= 0 && (!listFile || listFile.startsWith('--'))) throw new Error('--list needs a file');
const inLive = (p) => p.split(path.sep)[1] === 'Server';
if (listFile && inLive(realpathSync(path.dirname(path.resolve(listFile))))) throw new Error('--list writes outside the live tree only');
const hub = args.find((a, i) => !a.startsWith('--') && (listAt < 0 || i !== listAt + 1));
if (!hub) throw new Error('which Hub folder?');
const SRC = path.join(realpathSync(hub), 'src');
if (write && inLive(SRC)) throw new Error('writes scratch copies only, never the live tree');

const steps = stepsOf(readFileSync(path.join(SRC, 'kit/tokens.css'), 'utf8'));
const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).sort();
const count = { swapped: 0, inset: 0, 'inset exact': 0, 'no step': 0, 'left file': 0, drawing: 0, 'in math': 0, '1px': 0 };
const between = {};
const rows = [];
const allowed = {};
let changed = 0;
for (const f of files) {
  const file = path.join(SRC, f);
  const css = readFileSync(file, 'utf8');
  if (f !== 'kit/tokens.css' && /--sp-/.test(css)) stepsNotSetAgain(f, css);
  const { root, hits } = scan(css, file);
  const left = isLook(f);
  const touched = new Set();
  for (const h of hits) {
    const token = tokenFor(h, steps);
    let what;
    if (left) what = 'left file';
    else if (h.kind === 'inset') what = token ? 'inset exact' : 'inset';
    else if (drawn(f, h.decl.parent, h.prop)) what = 'drawing';
    else if (Math.abs(h.px) === 1) what = '1px';
    else if (!token) { what = 'no step'; between[h.px] = (between[h.px] ?? 0) + 1; }
    else if (h.math || h.fallback) what = 'in math';
    else { what = 'swapped'; h.node.value = token; touched.add(h); }
    count[what] += 1;
    if (listFile) rows.push(JSON.stringify({ file: f, line: h.line, prop: h.prop, px: h.px, what, value: h.value, selector: h.selector, math: h.math, fallback: h.fallback }));
  }
  let after = css;
  if (touched.size) {
    for (const h of touched) h.decl.value = h.parsed.toString();
    changed += 1;
    after = root.toString();
    if (write) writeFileSync(file, after);
  }
  const n = fixedSpacing(f, after).length;
  if (n) allowed[f] = n;
}
if (write) writeFileSync(path.join(SRC, 'app/conformance/fixedSpacing.allow.json'), `${JSON.stringify({ spacing: allowed }, null, 2)}\n`);
for (const f of Object.keys(DRAWN)) if (!files.includes(f)) console.log(`NOT FOUND any more, look where it went: ${f} (spacing-scan.cjs DRAWN)`);
if (listFile) writeFileSync(listFile, `${rows.join('\n')}\n`);
console.log(`${files.length} stylesheets, ${changed} ${write ? 'changed' : 'would change'}`);
console.log(JSON.stringify(count));
console.log(`between two steps: ${Object.entries(between).sort((a, b) => b[1] - a[1]).map(([px, n]) => `${px}px ${n}`).join(', ')}`);

function stepsNotSetAgain(f, css) {
  const { root } = scan(css, f);
  root.walkDecls(/^--sp-/, (d) => {
    // A look may set the steps on purpose (its density): there the swapped rooms follow it, which is what they are for.
    if (isLook(f)) console.log(`${f}:${d.source.start.line} sets ${d.prop}: in this look the swapped numbers follow it`);
    else throw new Error(`${f}:${d.source.start.line} sets ${d.prop} again: a step is no longer one number`);
  });
}
