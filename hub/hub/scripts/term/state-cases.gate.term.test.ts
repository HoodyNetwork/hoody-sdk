// The page gate over real states (goldens.ts drawPage, judgePage): a state that draws the default screen fails until the
// page's allowance lists it, and a listed state that draws its own again is stale. Some states of the demo page are drawn
// twice, once as they are and once with one of them drawing the default; the rule itself, on small inputs, is
// state-cases.term.test.ts.
import { afterAll, expect, test } from 'bun:test';
// The fixture clock is pinned below: the real clock goes back to the next file of the process.
afterAll(async () => { (await import('./clock')).thawClock(); });
import fs from 'node:fs';
import path from 'node:path';
import { casesOf, drawPage, judgePage } from './goldens';

const TMP = path.join(import.meta.dir, '..', '..', '.term-cache', 'tmp', `state-cases-gate-${process.pid}`);
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

test('the page gate fails a state that draws the default screen until the allowance lists it', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const dir = path.join(TMP, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  const allow = path.join(dir, 'allowance.json');
  const cases = (await casesOf('demo')).filter((c) => c.state && !c.loading).slice(0, 6);
  // One state of the demo page is made to draw the default: the gate must tell it from a state that draws its own.
  let twins: string[] = [];
  const defFx = cases[0]!.fx;
  const def: Record<string, string> = {};
  const render: Parameters<typeof drawPage>[1]['render'] = async (o) => {
    const s = await renderPage(o);
    const k = `${o.cols}x${o.rows}`;
    if (o.fx === defFx) def[k] = s.frame;
    else if (o.fx !== null && twins.includes(o.fx) && def[k]) Object.defineProperty(s, 'frame', { value: def[k], configurable: true });
    return s;
  };
  const rules = (r: { problems: { rule: string; message: string }[] }, rule: string) => r.problems.filter((p) => p.rule === rule).map((p) => /state "([^"]+)"/.exec(p.message)?.[1]).sort();
  const listedNow = (): string[] => (JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? [];
  // The first allowance (--update) is written with what the page shows today.
  const plain = await drawPage('demo', { update: true, strict: false, render, dir, loading: [], cases });
  const first = await judgePage('demo', [plain], { update: true, dir });
  const states = first.states.slice(1);
  expect(states.length).toBeGreaterThan(2);
  const base = listedNow();
  const own = states.filter((s) => !base.includes(s));
  expect(own.length).toBeGreaterThan(0);
  expect(rules(await judgePage('demo', [plain], { update: false, dir }), 'state-same-as-default')).toEqual([]);
  // A state that used to draw its own screen now draws the default: red, named, and --update does not add it.
  twins = [own[0]!];
  const twin = await drawPage('demo', { update: false, strict: false, render, dir, loading: [], cases });
  expect(rules(await judgePage('demo', [twin], { update: false, dir }), 'state-same-as-default')).toEqual([own[0]!]);
  expect(rules(await judgePage('demo', [twin], { update: true, dir }), 'state-same-as-default')).toEqual([own[0]!]);
  expect(listedNow()).toEqual(base);
  // Listed by hand (reviewed): green. Then the state draws its own again: the row is stale, and --update drops it.
  const a = JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] };
  fs.writeFileSync(allow, JSON.stringify({ ...a, sameAsDefault: [...base, own[0]!] }, null, 2));
  expect(rules(await judgePage('demo', [twin], { update: false, dir }), 'state-same-as-default')).toEqual([]);
  const stale = await judgePage('demo', [plain], { update: false, dir });
  expect(stale.problems.filter((p) => p.rule === 'same-as-default-stale').length).toBe(1);
  await judgePage('demo', [plain], { update: true, dir });
  expect(listedNow()).toEqual(base);
}, 900_000);
