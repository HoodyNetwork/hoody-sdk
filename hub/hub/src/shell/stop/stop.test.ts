// "Stop everything" over all computers and realms: what it stops, and what it says of a computer that does not answer.
import { describe, expect, it } from 'vitest';
import type { agent } from '@core';
import type { Need, Work } from '../bar/now/useNow';
import { planOf, type StopHost, type StopPlace } from './plan';
import { createSweep } from './sweep';

const A = 'a'.repeat(24), B = 'b'.repeat(24);
const host = (id: string, realms: string[] | null): StopHost => ({ id, project: 'p1', name: id, node: 'node-1', realms });
const hosts = [host('atlas', [A]), host('borealis', [B]), host('granite', [B]), host('harbor', [A])];
const bot = (computer: string, realm: string, name: string): Work => ({ kind: 'bot', key: `bot:${name}`, bot: `${computer}~${realm}~${name}`, name, note: '', stop: '' });
const chat = (computer: string, realm: string, sid: string): Work => ({ kind: 'chat', key: sid, name: sid, note: '', chat: { ref: { computer: `${computer}.0001`, realm, sid }, at: { project: 'p1', id: computer, name: computer } } });
const works = [bot('atlas', A, 'Chief'), chat('atlas', A, 'Fix the sign-up tests'), chat('borealis', B, 'Add an offline mode')];
const needs: Need[] = [
  { kind: 'bot', key: 'n1', bot: `atlas~${A}~Scout`, name: 'Scout', note: '', gate: 'g1' },
  { kind: 'bot', key: 'n2', bot: `harbor~${A}~Quiet`, name: 'Quiet', note: '', why: 'limit' },
];
const plan = (o: Partial<Parameters<typeof planOf>[0]> = {}) => planOf({ hosts, realm: 'all', works, needs, silent: [], here: 'atlas', ...o });

describe('what it stops', () => {
  it('under all realms: every computer where something works, in each of its realms, with the number the bar counts', () => {
    const p = plan();
    expect(p.filter((x) => !x.idle).map((x) => x.id)).toEqual(['atlas', 'borealis']);
    expect(p.reduce((n, x) => n + x.working.length, 0)).toBe(works.length);
    expect(p[0]!.realms).toEqual([{ id: A, sure: true }, { id: 'global', sure: false }]);
    expect(p[0]!.waiting).toEqual(['Scout']);
  });

  it('every other running computer is asked too, in each of its realms: one that did not answer, and one where nothing shows as working', () => {
    const p = plan({ silent: ['granite'] });
    expect(p.map((x) => [x.id, x.silent, x.idle])).toEqual([['atlas', false, false], ['borealis', false, false], ['granite', true, false], ['harbor', false, true]]);
    expect(p[3]!.realms).toEqual([{ id: A, sure: false }, { id: 'global', sure: false }]);
  });

  it('in one realm: only that realm', () => {
    const p = plan({ realm: B });
    expect(p.map((x) => [x.id, x.idle])).toEqual([['borealis', false], ['granite', true]]);
    expect(p[0]!.realms).toEqual([{ id: B, sure: true }]);
  });

  it("a computer whose realms are not told is stopped where its work runs", () => {
    expect(plan({ hosts: [host('atlas', null)] })[0]!.realms.map((r) => r.id)).toEqual([A, 'global']);
  });
});

const page = (o: object = {}) => ({ ok: true as const, body: { items: [], started_during_call: [], behind_cursor: [], complete: true, not_covered: [], ...o } });
const stopped = (...ids: string[]) => page({ items: ids.map((id) => ({ kind: 'session', id, outcome: 'stopped' })) });
const refused = (code: string, status: number) => ({ ok: false as const, err: { kind: 'failed' as const, code, status, retryAfter: null, details: {} } });
const silent = { ok: false as const, err: { kind: 'pending' as const, code: '', status: 0, retryAfter: null, details: {} } };
type Answer = Awaited<ReturnType<agent.StopApi['stop']>>;

function sweeper(answer: (computer: string, realm: string, nth: number) => Answer | Promise<Answer>) {
  const asked: string[] = [];
  const sweep = createSweep((p: StopPlace) => ({
    stop: async (_after, realm = '') => {
      asked.push(`${p.id}/${realm}`);
      return answer(p.id, realm, asked.filter((x) => x === `${p.id}/${realm}`).length);
    },
  }));
  return { sweep, asked };
}

describe('stopping', () => {
  it('two realms, one computer that does not answer: the other stops at once, the silent one is named and can be tried again', async () => {
    let answers = false;
    const { sweep, asked } = sweeper((c, r) => (c === 'borealis' && !answers ? silent : r === 'global' ? page() : stopped('s1')));
    await sweep.run(plan().filter((p) => !p.idle));
    expect(asked.sort()).toEqual([`atlas/${A}`, 'atlas/global', `borealis/${B}`, 'borealis/global'].sort());
    expect(sweep.view().get('atlas')).toEqual({ is: 'stopped', stopped: 1 });
    expect(sweep.view().get('borealis')).toEqual({ is: 'silent', stopped: 0 });
    answers = true;
    await sweep.run([plan()[1]!]);
    expect(sweep.view().get('borealis')).toEqual({ is: 'stopped', stopped: 1 });
    expect(asked.filter((x) => x.startsWith('atlas'))).toHaveLength(2);
  });

  it('a silent computer holds nobody up', async () => {
    const { sweep } = sweeper((c) => (c === 'borealis' ? new Promise<Answer>(() => {}) : stopped('s1')));
    void sweep.run(plan());
    await expect.poll(() => sweep.view().get('atlas')?.is).toBe('stopped');
    expect(sweep.view().get('borealis')?.is).toBe('stopping');
  });

  it('what may still work is named, and never counted as stopped', async () => {
    const { sweep } = sweeper((_c, r) => (r === 'global' ? page() : page({ items: [{ kind: 'session', id: 's1', outcome: 'stopped' }, { kind: 'workflow_run', id: 'r1', outcome: 'failed', detail: 'still running' }] })));
    await sweep.run([plan()[0]!]);
    expect(sweep.view().get('atlas')).toEqual({ is: 'left', stopped: 1, left: [{ kind: 'workflow_run', id: 'r1' }], more: false });
  });

  it('what began while it stopped is stopped as well', async () => {
    const { sweep } = sweeper((_c, r, nth) => (r === 'global' ? page() : nth === 1
      ? page({ items: [{ kind: 'session', id: 's1', outcome: 'stopped' }], started_during_call: [{ kind: 'session', id: 's1' }], complete: false }) : stopped('s1')));
    await sweep.run([plan()[0]!]);
    expect(sweep.view().get('atlas')).toEqual({ is: 'stopped', stopped: 2 });
  });

  it('a realm the agent does not serve is no failure where nothing of it was listed, and one where something was', async () => {
    const { sweep } = sweeper((_c, r) => (r === 'global' ? refused('realm_denied', 404) : stopped('s1')));
    await sweep.run([plan()[0]!]);
    expect(sweep.view().get('atlas')).toEqual({ is: 'stopped', stopped: 1 });
    const other = sweeper(() => refused('realm_denied', 404)).sweep;
    await other.run([plan()[0]!]);
    expect(other.view().get('atlas')).toEqual({ is: 'refused', stopped: 0, code: 'realm_denied' });
  });

  it('a computer whose agent serves none of its realms is never said to have stopped', async () => {
    const { sweep } = sweeper(() => refused('not_found', 404));
    await sweep.run([plan().find((p) => p.id === 'harbor')!]);
    expect(sweep.view().get('harbor')).toEqual({ is: 'refused', stopped: 0, code: 'not_found' });
  });

  it('a computer whose server is not known is never said to have stopped', async () => {
    const sweep = createSweep(() => null);
    await sweep.run([plan()[0]!]);
    expect(sweep.view().get('atlas')).toEqual({ is: 'silent', stopped: 0 });
  });
});
