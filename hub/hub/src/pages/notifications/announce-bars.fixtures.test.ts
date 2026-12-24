// The page's summary answer carries the announcement bars the address asks for (`?announce=`), so the shell's bar
// states draw in the whole-Hub run, where this page's rules answer the summary ahead of core's own.
import { afterEach, describe, expect, it } from 'vitest';
import { bootPageOrder, loadCoreRules } from '@app/fixtures';
import { notificationSummaryRoute, type FixtureRule } from '@core';
import fixtures from './fixtures';

const req = { route: notificationSummaryRoute, method: 'GET', path: '/notifications/summary', query: {}, body: undefined, target: null };
type Summary = { status: number; body: { data: { bars?: { id: string }[] } } };
async function summaryOf(rules: readonly FixtureRule[]): Promise<Summary> {
  const rule = rules.find((r) => r.route === notificationSummaryRoute);
  if (!rule) throw new Error('no summary rule');
  const a = rule.answer;
  return (await (typeof a === 'function' ? a(req as never) : a)) as Summary;
}
const ids = (s: Summary) => (s.body.data.bars ?? []).map((b) => b.id);
const at = (search: string) => window.history.replaceState(null, '', '/' + search + '#/home');

afterEach(() => at(''));

describe('the summary answer carries the address bars', () => {
  it('no ?announce=: no bars key, as before', async () => {
    at('');
    const s = await summaryOf(fixtures.states[fixtures.default]);
    expect(s.status).toBe(200);
    expect('bars' in s.body.data).toBe(false);
  });

  it('?announce=incident: the incident nobody may close', async () => {
    at('?announce=incident');
    expect(ids(await summaryOf(fixtures.states[fixtures.default]))).toEqual(['ann_incident']);
  });

  it('?announce=stack: the three bars, in the fixture order', async () => {
    at('?announce=stack');
    expect(ids(await summaryOf(fixtures.states[fixtures.default]))).toEqual(['ann_incident', 'ann_maintenance', 'ann_good_news']);
  });

  it('a state with its own bar keeps it, whatever the address asks', async () => {
    at('?announce=incident');
    const own = ids(await summaryOf(fixtures.states.campaign));
    expect(own).toHaveLength(1);
    expect(own).not.toContain('ann_incident');
  });

  it('the whole-Hub rule order (Home first, then this page; core\'s own rules come after them): the first summary answer carries the bar', async () => {
    at('?announce=incident');
    const order = bootPageOrder(['notifications', 'home'], '#/home');
    expect(order[0]).toBe('home');
    expect(ids(await summaryOf(await loadCoreRules(order, null)))).toEqual(['ann_incident']);
  });
});
