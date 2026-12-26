// The page gate over a whole page (goldens.ts runPageGoldens): a state that draws the default screen fails until the page's
// allowance lists it, and a listed state that draws its own again is stale. It draws the demo page seven times, about two
// and a half minutes on one core; the rule itself, on small inputs, is state-cases.term.test.ts.
import { afterAll, expect, test } from 'bun:test';
// The fixture clock is pinned below: the real clock goes back to the next file of the process.
afterAll(async () => { (await import('./clock')).thawClock(); });
import fs from 'node:fs';
import path from 'node:path';
import { casesOf } from './goldens';

const TMP = path.join(import.meta.dir, '..', '..', '.term-cache', 'tmp', `state-cases-gate-${process.pid}`);
afterAll(() => fs.rmSync(TMP, { recursive: true, force: true }));

test('the page gate fails a state that draws the default screen until the allowance lists it', async () => {
  const { runPageGoldens } = await import('./goldens');
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  const dir = path.join(TMP, 'demo');
  fs.mkdirSync(dir, { recursive: true });
  const allow = path.join(dir, 'allowance.json');
  // Two states of the demo page are made to draw the default: the gate must tell them from a state that draws its own.
  let twins: string[] = [];
  const defFx = (await casesOf('demo'))[0]!.fx;
  const def: Record<string, string> = {};
  const render: Parameters<typeof runPageGoldens>[1]['render'] = async (o) => {
    const s = await renderPage(o);
    const k = `${o.cols}x${o.rows}`;
    if (o.fx === defFx) def[k] = s.frame;
    else if (o.fx !== null && twins.includes(o.fx) && def[k]) Object.defineProperty(s, 'frame', { value: def[k], configurable: true });
    return s;
  };
  const rules = (r: { problems: { rule: string; message: string }[] }, rule: string) => r.problems.filter((p) => p.rule === rule).map((p) => /state "([^"]+)"/.exec(p.message)?.[1]).sort();
  // The first allowance (--update) is written with what the page shows today.
  const first = await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  const states = first.states.slice(1);
  expect(states.length).toBeGreaterThan(2);
  const base: string[] = (JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? [];
  const own = states.filter((s) => !base.includes(s));
  expect(own.length).toBeGreaterThan(0);
  const green = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(green, 'state-same-as-default')).toEqual([]);
  // A state that used to draw its own screen now draws the default: red, named, and --update does not add it.
  twins = [own[0]!];
  const red = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(red, 'state-same-as-default')).toEqual([own[0]!]);
  const up = await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  expect(rules(up, 'state-same-as-default')).toEqual([own[0]!]);
  expect((JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? []).toEqual(base);
  // Listed by hand (reviewed): green. Then the state draws its own again: the row is stale, and --update drops it.
  const a = JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] };
  fs.writeFileSync(allow, JSON.stringify({ ...a, sameAsDefault: [...base, own[0]!] }, null, 2));
  const listed = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(rules(listed, 'state-same-as-default')).toEqual([]);
  twins = [];
  const stale = await runPageGoldens('demo', { update: false, strict: false, render, dir, loading: [] });
  expect(stale.problems.filter((p) => p.rule === 'same-as-default-stale').length).toBe(1);
  await runPageGoldens('demo', { update: true, strict: false, render, dir, loading: [] });
  expect((JSON.parse(fs.readFileSync(allow, 'utf8')) as { sameAsDefault?: string[] }).sameAsDefault ?? []).toEqual(base);
}, 900_000);
