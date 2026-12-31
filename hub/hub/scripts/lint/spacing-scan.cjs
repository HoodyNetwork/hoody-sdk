// Fixed spacing numbers in the Hub's stylesheets: one reader for the page rule (src/app/conformance.fixedspacing.test.ts)
// and for the tool that swaps exact ones for the shared steps (scripts/spacing-tokens.mjs). Parsed with postcss and
// postcss-value-parser, never by regular expressions over a file. A value is fixed when it is a px length written as a
// number in a spacing property; the steps are read from kit/tokens.css, never listed here.
'use strict';
const postcss = require('postcss');
const parseValue = require('postcss-value-parser');
const parseSelector = require('postcss-selector-parser');

const SPACING = /^(?:(?:scroll-)?(?:margin|padding)(?:-(?:top|right|bottom|left|(?:inline|block)(?:-(?:start|end))?))?|(?:grid-)?(?:row-|column-)?gap)$/;
const INSET = /^(?:inset(?:-(?:inline|block)(?:-(?:start|end))?)?|top|right|bottom|left)$/;
const MATH = /^(?:calc|min|max|clamp)$/i;

/** The spacing steps of tokens.css as px -> token (--sp-half, --sp-1 ...). --sp-0 and --sp-px are no steps: 0 needs none, 1 px is a hairline. */
function stepsOf(tokensCss) {
  const steps = new Map();
  const seen = new Set();
  postcss.parse(tokensCss).walkDecls(/^--sp-/, (d) => {
    if (d.parent.type !== 'rule' || d.parent.selector !== ':root' || d.parent.parent.type !== 'root') throw new Error(`${d.prop} is set again outside :root (line ${d.source.start.line}): a step is no longer one number`);
    if (seen.has(d.prop)) throw new Error(`${d.prop} is set twice (line ${d.source.start.line}): a step is no longer one number`);
    seen.add(d.prop);
    const u = parseValue.unit(d.value.trim());
    if (!u || u.unit !== 'px' || Number(u.number) === 1) return;
    if (steps.has(Number(u.number))) throw new Error(`two steps of ${u.number}px: ${steps.get(Number(u.number))}, ${d.prop}`);
    steps.set(Number(u.number), d.prop);
  });
  if (steps.size < 5) throw new Error('tokens.css: the --sp-* steps were not found');
  return steps;
}

const kindOf = (prop) => (SPACING.test(prop) ? 'spacing' : INSET.test(prop) ? 'inset' : null);

/** Every fixed px number in one declaration value: { px, node, math, fallback }. url() and strings are not read. */
function fixedIn(value) {
  const parsed = parseValue(value);
  const out = [];
  const walk = (nodes, math, fallback) => {
    for (const node of nodes) {
      if (node.type === 'word') {
        const u = parseValue.unit(node.value);
        if (u && u.unit.toLowerCase() === 'px' && Number(u.number) !== 0) out.push({ px: Number(u.number), node, math, fallback });
      } else if (node.type === 'function') {
        const name = node.value.toLowerCase();
        if (name === 'url') continue;
        if (name === 'var' || name === 'env') {
          const comma = node.nodes.findIndex((n) => n.type === 'div' && n.value === ',');
          if (comma >= 0) walk(node.nodes.slice(comma + 1), math, true);
        } else walk(node.nodes, math || MATH.test(name) || name === '', fallback);
      }
    }
  };
  walk(parsed.nodes, false, false);
  return { parsed, found: out };
}

/** Drawings: a picture's own lengths, in its own scale. A theme's spacing must not stretch them, so their numbers stay
 *  numbers and no rule counts them. true = the whole file, else the classes whose rules draw
 *  ('dots gap': of that class only the gap). */
const DRAWN = {
  'pages/board/parts/drawn.module.css': true, // the sample's pages in a tile, in shares of the tile's width
  'kit/steps/AppSketch.module.css': true, // Telegram, Discord and Slack in small
  'pages/ai/beside/Sample.module.css': true, // a sample website, terminal and desktop
  'pages/board/parts/ready.module.css': ['preview', 'paneHead', 'pane', 'sample', 'shell', 'code', 'bar', 'sheet', 'stats', 'guide', 'login', 'talk', 'did'], // the ready Boards in small
  'pages/dashboards/List.module.css': ['picture', 'tile', 'inside', 'lines'], // a dashboard's tiles in small
  'pages/ai/knowledge/shelves/shelves.module.css': ['drawing'],
  'pages/computers/parts/inside/all/all.module.css': ['monitor', 'glass', 'windows', 'window', 'windowLink'], // a computer's screen and case
  'pages/computers/parts/wall/wall.module.css': ['monitor', 'glass'],
  'pages/computers/parts/inside/overview/overview.module.css': ['monitor', 'chin'],
  'kit/states/OffScreen.module.css': ['off padding', 'dots gap'], // the case of a screen that is off, and its three lights
  'pages/computers/parts/inside/desktop/desktop.module.css': ['dots gap'], // the same three lights
  'pages/files/flow/flow.module.css': ['trail gap'], // the head of a pixel arrow, one pixel from its line
  'pages/home/parts/yard.module.css': ['yard', 'places', 'thing', 'label', 'number', 'unread'], // the land the computers and Bots stand in
  'kit/overlays/windowSky.css': true, // where the head's picture stands
};

/** What a selector says about the element it styles: true or false when it names a class of it (or, for an element without one,
 *  of the nearest element around it), null when it names none. Siblings (+, ~) are not around it; :not() and :has() name others. */
function drawnBySelector(sel, isDrawing, around) {
  const parts = [{ nodes: [], by: '' }];
  sel.each((n) => { if (n.type === 'combinator') parts.push({ nodes: [], by: n.value.trim() }); else parts.at(-1).nodes.push(n); });
  // From part i outwards. In :is(), :where() and :global() every branch counts; one that names no class is judged by what is around.
  const from = (i) => {
    if (i < 0) return around;
    const { nodes } = parts[i];
    const outwards = () => {
      let k = i;
      while (k > 0 && /[+~]/.test(parts[k].by)) k -= 1;
      if (k < i && k === 0 && (parts[0].nodes.length === 0 || parts[0].nodes.some((n) => n.type === 'nesting'))) return false;
      return from(k - 1);
    };
    const classes = nodes.filter((n) => n.type === 'class');
    if (classes.some((n) => isDrawing(n.value))) return true;
    const groups = nodes.filter((n) => n.type === 'pseudo' && /^:(?:is|where|global)$/.test(n.value))
      .map((n) => n.nodes.map((s) => drawnBySelector(s, isDrawing, null))).filter((g) => g.some((b) => b !== null));
    if (groups.some((g) => g.every((b) => b === true))) return true;
    // A branch without a class (:is(.glass, button)) is judged by what is around, but only when nothing else on the element names a class that is no drawing.
    if (groups.length && !classes.length && groups.every((g) => g.every((b) => b !== false)) && nodes.every((n) => n.type !== 'nesting')) return outwards();
    if (nodes.some((n) => n.type === 'nesting')) return around === true;
    return classes.length || groups.length ? false : outwards();
  };
  return from(parts.length - 1);
}
/** Whether a declaration draws: every selector of its rule styles an element of one of the file's drawing classes. */
function drawn(file, rule, prop) {
  const d = DRAWN[file];
  if (!d || d === true) return d === true;
  const isDrawing = (name) => d.some((entry) => { const [cls, only] = entry.split(' '); return cls === name && (!only || prop.startsWith(only)); });
  const ofRule = (r) => {
    if (!r || r.type === 'root') return null;
    const around = ofRule(r.parent);
    if (r.type !== 'rule') return around;
    const each = [];
    parseSelector((root) => root.each((sel) => { each.push(drawnBySelector(sel, isDrawing, around)); })).processSync(r.selector);
    return each.every((v) => v === true);
  };
  return ofRule(rule) === true;
}

const rawOf = (decl) => (decl.raws.value && decl.raws.value.value === decl.value ? decl.raws.value.raw : decl.value);

/** The fixed spacing numbers of a stylesheet, in order. `kind`: 'spacing' (margin, padding, gap) or 'inset' (positions). */
function scan(css, from) {
  const root = postcss.parse(css, { from });
  const hits = [];
  root.walkDecls((decl) => {
    const kind = kindOf(decl.prop.toLowerCase());
    if (!kind) return;
    const { parsed, found } = fixedIn(rawOf(decl));
    for (const f of found) hits.push({ ...f, kind, prop: decl.prop, line: decl.source.start.line, selector: decl.parent.selector || `@${decl.parent.name} ${decl.parent.params}`, value: rawOf(decl), decl, parsed });
  });
  return { root, hits };
}

/** Where the steps and the looks themselves are written. */
const isLook = (file) => file === 'kit/tokens.css' || file.startsWith('kit/themes/');

/** What the page rule counts: every fixed margin, padding and gap of one stylesheet, without drawings and hairlines. */
const fixedSpacing = (file, css) => (isLook(file) ? [] : scan(css, file).hits.filter((h) => h.kind === 'spacing' && Math.abs(h.px) !== 1 && !drawn(file, h.decl.parent, h.prop)));

/** The token text for one hit, or null when its number is no step. */
function tokenFor(hit, steps) {
  const step = steps.get(Math.abs(hit.px));
  if (!step) return null;
  return hit.px < 0 ? `calc(-1 * var(${step}))` : `var(${step})`;
}

module.exports = { DRAWN, drawn, isLook, fixedSpacing, stepsOf, kindOf, fixedIn, scan, tokenFor, SPACING, INSET };
