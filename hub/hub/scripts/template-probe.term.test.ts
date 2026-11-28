// template-probe.ts anatomyHits: the template manifests are judged at the page paths they become, so a manifest the
// anatomy ratchet would refuse on a scaffolded page (no screens) fails the template check first. The ESLint half
// (lintAsPages) is tested in vitest, src/app/conformance.templates.test.ts: ESLint's plugins read DOM globals this
// preload traps.
import { expect, test } from 'bun:test';
import fs from 'node:fs';
import path from 'node:path';
import { MANIFEST_RULES, anatomyDebt, anatomyHits, probeFiles, readBaseline, shrunkBaseline } from './template-probe';

const LAYOUTS = fs.readdirSync(path.join(import.meta.dir, '..', 'templates')).filter((d) => d.startsWith('page-'));

test('every template manifest declares its screens; a manifest without them is a manifest hit', () => {
  const probes = Object.fromEntries(LAYOUTS.map((t) => [t, probeFiles(t)]));
  expect(anatomyHits(probes).filter((h) => MANIFEST_RULES.includes(h.rule))).toEqual([]);
  const page = probeFiles('page-table')['page.ts']!;
  const bare = page.replace(/\n\s*\/\/ One screen:[^\n]*\n\s*screens: \[[^\n]*\],/, '');
  expect(bare).not.toBe(page);
  const hits = anatomyHits({ 'page-table': { ...probeFiles('page-table'), 'page.ts': bare } });
  expect(hits.some((h) => h.rule === 'layout.screens')).toBe(true);
}, 300_000);

test('the layout debt of the templates is exactly the shrink-only baseline; a new hit grows it, a fixed one makes a row stale', () => {
  const probes = Object.fromEntries(LAYOUTS.map((t) => [t, probeFiles(t)]));
  const hits = anatomyHits(probes);
  const baseline = readBaseline();
  expect(Object.keys(baseline).length).toBeGreaterThan(0);
  expect(anatomyDebt(hits, baseline)).toMatchObject({ grew: [], stale: [] });
  // One more legacy <Section> in the wizard: a new non-manifest hit, refused.
  const view = probeFiles('page-wizard')['view.tsx']!;
  const more = view.replace('<Section title={t(\'review.title\')}', '<Section title={t(\'review.title\')}><Section title={t(\'review.title\')} /></Section><Section title={t(\'review.title\')}');
  expect(more).not.toBe(view);
  const grown = anatomyDebt(anatomyHits({ ...probes, 'page-wizard': { ...probes['page-wizard']!, 'view.tsx': more } }), baseline);
  expect(grown.grew.some((k) => k.startsWith('templates/page-wizard/view.tsx layout.legacy'))).toBe(true);
  // A baseline row above what is found is stale (the record must shrink with the fix).
  const key = Object.keys(baseline)[0]!;
  expect(anatomyDebt(hits, { ...baseline, [key]: baseline[key]! + 1 }).stale.some((s) => s.startsWith(`${key}:`))).toBe(true);
}, 300_000);

// --write-anatomy-baseline once serialised this run's counts, then judged the run against what it had just written: a
// new violation became prior debt in one command.
test('rewriting the baseline only lowers or drops rows: a new hit is never recorded, and still fails against what was written', () => {
  const prev = { 'a.tsx layout.state main': 3, 'b.tsx layout.slot main': 1, 'c.tsx layout.legacy main': 2 };
  const counts = { 'a.tsx layout.state main': 4, 'c.tsx layout.legacy main': 1, 'd.tsx layout.state main': 1 };
  const next = shrunkBaseline(prev, counts);
  // a grew (kept at 3), b is fixed (dropped), c shrank (1), d is new (not added).
  expect(next).toEqual({ 'a.tsx layout.state main': 3, 'c.tsx layout.legacy main': 1 });
  const hits = Object.entries(counts).flatMap(([k, n]) => { const [file, rule, scope] = k.split(' ') as [string, string, string]; return Array.from({ length: n }, (_, i) => ({ file, rule, scope, line: `${file}:${i + 1} ${rule}` })); });
  const debt = anatomyDebt(hits as never, next);
  expect(debt.stale).toEqual([]);
  expect(debt.grew.map((g) => g.split(':')[0]).sort()).toEqual(['a.tsx layout.state main', 'd.tsx layout.state main']);
  // The gate's write path goes through it, reading the record as it was.
  const src = fs.readFileSync(path.join(import.meta.dir, 'check-templates.ts'), 'utf8');
  expect(src).toContain('shrunkBaseline(readBaseline(), anatomyDebt(hits, {}).counts)');
  expect(src).not.toMatch(/writeFileSync\(BASELINE_FILE, JSON\.stringify\(Object\.fromEntries/);
});
