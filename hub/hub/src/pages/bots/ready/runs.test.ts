// @vitest-environment node
// What a search makes of the list: the search may be wrong, so no Bot is ever hidden by it, and it says how sure it is.
import { describe, expect, it } from 'vitest';
import { isShown, parseCatalogue, type ReadyBot } from './catalogue';
import raw from './catalogue.gen.json';
import ownWords from './Pages.strings.en.json';
import words from './Ready.strings.en.json';
import { answerRuns, groupsOf, isByKind, isParted, kindOptions, runIds } from './runs';
import { inOrder, type Own, type T } from './words';

const t = ((key: string) => (words as Record<string, string>)[key] ?? key) as unknown as T;
const own = ((key: string) => (ownWords as Record<string, string>)[key] ?? key) as unknown as Own;
const BOTS = parseCatalogue(raw as unknown).filter((b) => isShown(b, false));
const runs = (q: string, kind = '') => answerRuns(t, own, BOTS, q, kind);
const ids = (bots: readonly ReadyBot[]) => bots.map((b) => b.id);
const sorted = (all: readonly string[]) => [...all].sort();

describe('the runs of the list', () => {
  it('are the kinds while nothing is typed, each with its Bots, in the list’s own order', () => {
    const all = runs('  ');
    expect(all.map(({ id, label }) => ({ value: id, label }))).toEqual(kindOptions(t, BOTS));
    expect(all.length).toBeGreaterThan(1);
    for (const run of all) expect(run.bots.every((b) => b.kind === run.id)).toBe(true);
    expect(ids(all.flatMap((run) => run.bots))).toEqual(ids(inOrder(BOTS)));
    expect([isParted(all), isByKind(all)]).toEqual([true, true]);
  });
  it('are one without a heading for one kind alone, and a search’s answer is no list of kinds', () => {
    const one = runs('', 'keeping_watch');
    expect(one.map((run) => run.id)).toEqual(['all']);
    expect([isParted(one), isByKind(one)]).toEqual([false, false]);
    for (const q of ['my invoices', 'zebra']) expect(isByKind(runs(q))).toBe(false);
  });
  it('hold every Bot exactly once, whatever is typed', () => {
    for (const q of ['my invoices', 'website down', 'something for my shop', 'zebra', 'a', '???']) expect({ q, ids: sorted(ids(runs(q).flatMap((run) => run.bots))) }).toEqual({ q, ids: sorted(ids(BOTS)) });
  });
  it('put what fits on top and the others below', () => {
    const found = runs('my invoices');
    expect(found.map((run) => run.id)).toEqual(['fits', 'rest']);
    expect(found[0]?.bots[0]?.slug).toBe('invoice-desk');
    expect(isParted(found)).toBe(true);
  });
  it('name at most three as a guess, and say that it is one', () => {
    const [near, rest] = runs('something for my shop');
    expect([near?.id, near?.label, rest?.id]).toEqual(['near', ownWords.near, 'rest']);
    expect(near?.bots.length).toBeLessThanOrEqual(3);
  });
  it('say that nothing fits, and give that heading no number', () => {
    const none = runs('zebra');
    expect(none.map((run) => run.id)).toEqual(['none']);
    expect(isParted(none)).toBe(true);
    expect(groupsOf(none)[0]).toMatchObject({ label: words['noHit.title'], countLabel: '' });
    expect(groupsOf(runs('my invoices'))[0]).not.toHaveProperty('countLabel');
  });
  it('keep to a kind, with words and without', () => {
    for (const { value } of kindOptions(t, BOTS)) {
      const ofKind = sorted(ids(BOTS.filter((b) => b.kind === value)));
      for (const q of ['', 'my invoices', 'zebra']) expect(sorted(ids(runs(q, value).flatMap((run) => run.bots)))).toEqual(ofKind);
    }
  });
  it('are none where there is no Bot of the kind', () => {
    expect(runs('', 'no-such-kind')).toEqual([]);
    expect(isParted([])).toBe(false);
  });
  it('are found again by a Bot’s id', () => {
    const found = runs('my invoices');
    const at = runIds(found);
    for (const run of found) for (const b of run.bots) expect(at.get(b.id)).toBe(run.id);
  });
});
