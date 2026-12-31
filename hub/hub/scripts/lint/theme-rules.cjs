// What a look cannot reach. A look (shell/looks.ts) changes the tokens of kit/tokens.css and nothing else, so a color, a
// corner, an outline or a font family written out in a stylesheet stays as it is in every look. This counts them per file
// and holds the counts to theme-rules.debt.json, whose numbers may only fall. A value that is right as it stands (a
// drawing, a brand, the color of a thing) stands in theme-rules.exceptions.json with its reason.
//   node scripts/lint/theme-rules.cjs [--src <hub/src>] [--files a.css,b.css] [--list] [--lower]
// Exit 0: nothing new. Reads stylesheets as text, without packages: about a second for the whole Hub.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

/** The token files: a look writes its values there. */
const TOKEN_FILES = /^kit\/(?:tokens|night|looks\.after|skins)\.css$|^kit\/(?:themes|pro)\//;
const COLOR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\((?!from\b)[^()]*\)/gi;
const NAMED = /(?<![\w-])(?:white|black|red|green|blue|yellow|orange|gray|grey|silver)(?![\w-])/gi;
const LENGTH = /(?<![\w-])(?:\d*\.)?\d*[1-9]\d*(?:px|rem|em)\b/i;
const FAMILY = /(?<![\w-])(?:geist|oxanium|inter|arial|helvetica|georgia|menlo|consolas|courier|roboto|monospace|sans-serif|serif|system-ui)(?![\w-])/i;
const HINT = {
  color: 'take a role: --hx-ink, --hx-muted-text, --hx-card, --hx-line, --here-bg, --menu-line ...',
  corner: 'take --r-1 (a button, a field, a row), --r-2 (a panel), --r-swatch (a small tile), --r-chip (a tag), --r-pill',
  outline: 'take --shape-card, --shape-pop, --shape-field or --shape-screen',
  font: 'take --font-text, --font-head or --font-mono',
};

/** Every value in a stylesheet a look cannot reach: { kind, line, value }. */
function hits(text) {
  const out = [];
  // Comments and the inside of url() go, their line breaks stay: a drawing in a data address is no color of the page.
  const body = text.replace(/\/\*[\s\S]*?\*\/|url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g, (m) => m.replace(/[^\n]/g, ' '));
  const line = (i) => body.slice(0, i).split('\n').length;
  for (const m of body.matchAll(/(?<=[{;\s])(-{0,2}[a-z][\w-]*)\s*:\s*([^;{}]+)(?=[;}])/gi)) {
    const [, prop, value] = m, at = m.index + m[0].indexOf(value);
    const add = (kind, v, i = 0) => out.push({ kind, line: line(at + i), value: v.replace(/\s+/g, ' ').slice(0, 60) });
    if (!/mask/.test(prop)) {
      for (const c of value.matchAll(COLOR)) if (!/^#0000$|(?:\/|,)\s*0%?\s*\)$/.test(c[0])) add('color', c[0], c.index);
      if (/color|background|border|shadow|fill|stroke|outline/.test(prop)) for (const c of value.matchAll(NAMED)) add('color', c[0], c.index);
    }
    if (/radius$/.test(prop) && LENGTH.test(value.replace(/var\([^()]*\)/g, ''))) add('corner', value);
    // --own-steps and --own-notch are read in Studio only: every other look gives --pro-card, --pro-pop and --pro-screen (kit/pro/pro.css).
    if (/polygon\(/.test(value) && LENGTH.test(value) && !/^--own-/.test(prop)) add('outline', value);
    if (/^font(-family)?$/.test(prop) && FAMILY.test(value)) add('font', value);
  }
  return out;
}

function files(src) {
  const out = [];
  const walk = (d) => {
    for (const e of fs.readdirSync(path.join(src, d), { withFileTypes: true })) {
      const f = d ? `${d}/${e.name}` : e.name;
      if (e.isDirectory()) { if (e.name !== 'gallery' && e.name !== 'node_modules') walk(f); }
      else if (f.endsWith('.css') && !TOKEN_FILES.test(f)) out.push(f);
    }
  };
  walk('');
  return out.sort();
}

/** The table's rows are { kind: { file: count } }; an exception is { file, kind, count, why }. */
function judge(found, debt, exceptions) {
  const grew = [], fell = [];
  const right = new Map(exceptions.map((e) => [`${e.kind} ${e.file}`, e.count]));
  const keys = new Set([...Object.keys(found), ...Object.entries(debt).flatMap(([k, rows]) => Object.keys(rows).map((f) => `${k} ${f}`)), ...right.keys()]);
  for (const key of keys) {
    const [kind, file] = key.split(' '), n = found[key] ?? 0, may = (debt[kind]?.[file] ?? 0) + (right.get(key) ?? 0);
    if (n > may) grew.push({ kind, file, n, may });
    else if (n < may) fell.push({ kind, file, n, may });
  }
  return { grew, fell };
}

function read(src, only) {
  const found = {}, all = [];
  for (const f of files(src)) {
    if (only && !only.includes(f)) continue;
    for (const h of hits(fs.readFileSync(path.join(src, f), 'utf8'))) {
      const key = `${h.kind} ${f}`;
      found[key] = (found[key] ?? 0) + 1;
      all.push({ file: f, ...h });
    }
  }
  return { found, all };
}

module.exports = { hits, files, judge, read, HINT };

if (require.main === module) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? undefined : process.argv[i + 1]; };
  const src = path.resolve(arg('--src') ?? path.join(__dirname, '../../src')), only = arg('--files')?.split(',');
  const DEBT = path.join(__dirname, 'theme-rules.debt.json'), RIGHT = path.join(__dirname, 'theme-rules.exceptions.json');
  const { found, all } = read(src, only);
  if (process.argv.includes('--list')) for (const h of all) console.log(`${h.file}:${h.line}  ${h.kind}  ${h.value}`);
  const debt = JSON.parse(fs.readFileSync(DEBT, 'utf8')), right = JSON.parse(fs.readFileSync(RIGHT, 'utf8'));
  let { grew, fell } = judge(found, debt, right);
  if (only) { grew = grew.filter((g) => only.includes(g.file)); fell = []; }
  for (const g of grew) {
    console.log(`${g.file}: ${g.n} ${g.kind}${g.n === 1 ? '' : 's'} written out, ${g.may} allowed. ${HINT[g.kind]}`);
    for (const h of all) if (h.file === g.file && h.kind === g.kind) console.log(`   line ${h.line}: ${h.value}`);
  }
  if (process.argv.includes('--lower') && !grew.length && fell.length) {
    const right2 = new Map(right.map((e) => [`${e.kind} ${e.file}`, e.count]));
    for (const f of fell) {
      const rest = f.n - (right2.get(`${f.kind} ${f.file}`) ?? 0);
      if (rest > 0) debt[f.kind][f.file] = rest;
      else delete debt[f.kind]?.[f.file];
    }
    fs.writeFileSync(DEBT, `${JSON.stringify(debt, null, 2)}\n`);
  }
  const sum = (k) => Object.entries(found).reduce((n, [key, v]) => n + (key.startsWith(`${k} `) ? v : 0), 0);
  console.log(`written out: ${Object.keys(HINT).map((k) => `${sum(k)} ${k}`).join(', ')}; ${grew.length} files over their number${fell.length ? `, ${fell.length} under it (--lower)` : ''}`);
  process.exit(grew.length ? 1 : 0);
}
