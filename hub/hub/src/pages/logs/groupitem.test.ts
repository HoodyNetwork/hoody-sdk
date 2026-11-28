// Vitest: Explain on a problem group sends the group's newest row mapped like any list row (time, request, status).
import { describe, expect, it } from 'vitest';
import { entryFor, groupItem, type Tx } from './logic';
import { groups, predicate, type Predicate } from './rules';

const t: Tx = (k) => k;
const P = (predicate({ source: 'visits', severity: 'problems', window: '24h' }, Date.now()) as { P: Predicate }).P;

describe('groupItem', () => {
  it('maps the newest row through entryFor: time, method, path and status reach the helper', () => {
    const tsMs = Date.now() - 60_000;
    const g = groups({ entries: [{ id: 7, tsMs, tsIso: new Date(tsMs).toISOString(), status: 502, url: '/api/x', method: 'POST', serviceName: 'web', level: 'error' }], total: 1 }, P).groups[0]!;
    const e = entryFor(groupItem(g), { ips: false, t });
    expect(e.time).toBe(new Date(tsMs).toISOString());
    expect(e.attrs).toMatchObject({ method: 'POST', path: '/api/x', status: 502 });
    expect(groupItem(g)).toMatchObject({ kind: 'kit', id: 7, t: tsMs });
  });
});
