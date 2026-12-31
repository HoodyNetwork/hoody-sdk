// @vitest-environment node
// `:has()` makes the browser style large parts of a page again when something inside changes, most of all when another page
// opens. Built without any, version 19 of the Hub showed a page 0.4 to 0.65 s sooner. So no stylesheet gets a new rule with it:
// today's rules stand in conformance/hasRules.allow.json, a count per stylesheet that may only fall (conformance/ratchet.ts); a file
// without a row has none. Write an attribute or a class that the component sets itself, where the answer is known.
// Worst is a rule whose target behind `:has()` has no name (`.a:has(.b) > *`, `> :first-child`, `+ *`): the browser keeps one list
// for all these rules, so one of them makes every change inside any `:has()` style everything below again. Next worst is a target
// named only by its tag (`.a:has(.b) > span`): every such tag below. Both count apart too (`bare`, `tag`).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cssRules, lineOf, splitTop, stripCssComments } from './conformance/cssScan';
import { judge, lowerOnDisk, readTable, strict } from './conformance/ratchet';

const SRC = path.resolve(import.meta.dirname, '..');
const ROWS = path.join(SRC, 'app', 'conformance', 'hasRules.allow.json');

/** The line of each rule whose own selector has `:has()`; a rule counts once, however many it has. */
function hasRules(css: string): number[] {
  const text = stripCssComments(css);
  return [...text.matchAll(/(?:^|[{};])([^{};]*:has\([^{}]*)(?=\{)/g)].map((m) => {
    const sel = m[1] ?? '';
    return lineOf(text, m.index + m[0].length - sel.trimStart().length);
  });
}

/** A selector in its steps, each with the sign before it: `.a:has(.b) > *` is `.a:has(.b)`, then `*` after `>`. */
function steps(sel: string): { sign: string; at: string }[] {
  const out: { sign: string; at: string }[] = [];
  let sign = '', at = '', depth = 0, quote = '';
  for (const c of sel.trim().replace(/\s+/g, ' ').replace(/\s*([>+~])(?!=)\s*/g, '$1')) {
    if (quote) { if (c === quote) quote = ''; at += c; continue; }
    if (c === '"' || c === "'") quote = c;
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (depth === 0 && ' >+~'.includes(c)) { out.push({ sign, at }); sign = c; at = ''; } else at += c;
  }
  return [...out, { sign, at }].filter((x) => x.at !== '');
}
/** The step without these pseudo-classes, and what stood in their brackets. */
function without(step: string, names: string): { rest: string; inner: string[] } {
  const inner: string[] = [];
  let rest = step;
  for (let m = new RegExp(`:(?:${names})\\(`).exec(rest); m; m = new RegExp(`:(?:${names})\\(`).exec(rest)) {
    const from = m.index + m[0].length;
    let to = from;
    for (let depth = 1; to < rest.length; to++) {
      if (rest[to] === '(') depth++;
      if (rest[to] === ')' && --depth === 0) break;
    }
    inner.push(rest.slice(from, to));
    rest = rest.slice(0, m.index) + rest.slice(to + 1);
  }
  return { rest, inner };
}
/** Whether a step names what it means: a class, an id, an attribute or a tag; `:not()` and `:has()` name nothing. */
function named(step: string): boolean {
  const { rest, inner } = without(without(step, 'not|has|nth-[a-z-]+').rest, 'is|where|global|local');
  if (/[.#[]/.test(rest) || /^[a-z]/.test(rest.replace(/::?[\w-]+/g, ''))) return true;
  return inner.some((list) => splitTop(list).every((x) => named(steps(x).at(-1)?.at ?? '')));
}
/** Whether a step names what it means by a tag alone. */
function tagOnly(step: string): boolean {
  const { rest, inner } = without(without(step, 'not|has|nth-[a-z-]+').rest, 'is|where|global|local');
  if (/[.#[]/.test(rest)) return false;
  if (/^[a-z]/.test(rest.replace(/::?[\w-]+/g, ''))) return true;
  return inner.some((list) => splitTop(list).some((x) => /^[a-z][^.#[]*$/.test(steps(x).at(-1)?.at ?? '')));
}
/** Each selector of a stylesheet, one inside another rule written out. */
const selectors = (css: string) => cssRules(css).flatMap((r) => [...new Set(splitTop(r.sel).map((x) => x.trim().replace(/\s+/g, ' ')))]);
/** The selectors in which a step without a name follows one with `:has()`. */
const bareTargets = (css: string) => selectors(css).filter((sel) => {
  const all = steps(sel), last = all.at(-1);
  return all.slice(0, -1).some((x, i) => {
    const next = all[i + 1];
    return x.at.includes(':has(') && (!named(last?.at ?? '') || (!!next && '+~'.includes(next.sign) && !named(next.at)));
  }) || /:has\([^{}]*\)\s*[+~]\s*\*/.test(sel);
});
/** The selectors whose target, behind a step with `:has()`, is named only by its tag. */
const tagTargets = (css: string) => selectors(css).filter((sel) => {
  const all = steps(sel);
  return all.slice(0, -1).some((x) => x.at.includes(':has(')) && tagOnly(all.at(-1)?.at ?? '');
});

describe('rules with :has()', () => {
  it('counts a rule once, inside another rule and inside a condition too', () => {
    expect(hasRules('.a:has(.b) { color: red }\n.c { &:has(> .d, .e):has(.f) { color: red } }\n@media (width < 1px) { .g .h:has([data-x]) { color: red } }')).toEqual([1, 2, 3]);
  });
  it('leaves comments, values and other rules alone', () => {
    expect(hasRules('/* .a:has(.b) { } */ .a:not(.b) { --x: 1; content: "has(" }')).toEqual([]);
  });
  it('finds a target without a name', () => {
    const bare = ['.a:has(.b) > *', '.a:has(.b) > :first-child', '.a:has(.b) > :not(.c)', '.a:has(.b) + * .c', '.a:has(.b) :has(.c)', ':global(:is(.a:has(.b) + *)) .c'];
    for (const sel of bare) expect(bareTargets(`${sel} { color: red }`)).toEqual([sel]);
    expect(bareTargets('.a { &:has(.b) { > * { color: red } } }')).toEqual(['.a:has(.b) > *']);
  });
  it('a class, an attribute or a tag is a name', () => {
    for (const sel of ['.a:has(.b)', '.a:has(.b) > .c', '.a:has(.b) > [data-c]:first-child', '.a:has(.b) > svg', '.a:has(.b) > :is(.c, button)', '.a > *', '.a:has(> *) .c']) expect(bareTargets(`${sel} { color: red }`)).toEqual([]);
  });
  it('finds a target named only by its tag', () => {
    for (const sel of ['.a:has(.b) > span', '.a:has(.b) td:first-child', '.a:has(.b) :is(h2, h3)', '.a:has(.b) .c > svg::before']) expect(tagTargets(`${sel} { color: red }`)).toEqual([sel]);
    for (const sel of ['.a:has(.b)', '.a:has(.b) > span.c', '.a:has(.b) > [data-c]', '.a > span', 'span:has(.b)']) expect(tagTargets(`${sel} { color: red }`)).toEqual([]);
  });
});

it('no stylesheet has more rules with :has() than its row', () => {
  const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.css')).map((f) => f.split(path.sep).join('/'));
  expect(files.length).toBeGreaterThan(400);
  const counts: Record<'has' | 'bare' | 'tag', Record<string, number>> = { has: {}, bare: {}, tag: {} };
  const where: Record<string, Record<string, string>> = { has: {}, bare: {}, tag: {} };
  for (const f of files) {
    const css = readFileSync(path.join(SRC, f), 'utf8');
    const lines = hasRules(css);
    if (lines.length === 0) continue;
    counts.has[f] = lines.length;
    where.has![f] = `line ${lines.join(', ')}`;
    for (const [rule, found] of [['bare', bareTargets(css)], ['tag', tagTargets(css)]] as const) {
      if (found.length > 0) { counts[rule][f] = found.length; where[rule]![f] = found.join(' | '); }
    }
  }
  const rows = readTable(ROWS);
  const { grew, stale } = judge(counts, rows, (rule, file) => ` (${where[rule]?.[file] ?? ''})`);
  expect(grew, 'let the component set an attribute or a class, and style by that; a row in hasRules.allow.json never rises').toEqual([]);
  if (lowerOnDisk(ROWS, counts, rows)) return;
  if (strict()) expect(stale, 'lower these rows (HUB_RATCHET_LOWER=1)').toEqual([]);
});
