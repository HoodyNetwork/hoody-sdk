// Vitest: what the map of a Bot says about each task comes from the task's own row, and what the agent did not say stays empty.
import { describe, expect, it } from 'vitest';
import type { Translate } from '@kit';
import type { Delegate } from '../data';
import type strings from '../strings.en.json';
import { BOT_NODE, botMapOf, heldAsk, NOBODY } from './read';

const t = ((key: string) => key) as unknown as Translate<typeof strings>;
const NOW = Date.parse('2026-12-30T10:00:00Z');
const ago = (min: number): string => new Date(NOW - min * 60_000).toISOString();
const task = (id: string, more: Partial<Delegate>): Delegate => ({ sessionId: id, title: id, state: 'idle', computerId: '', model: '', waitingOn: null, startedAt: ago(60), ...more });
const read = (tasks: Delegate[], bot = {}) => botMapOf({
  bot: { name: 'Chief', model: '', gate: null, turnRunning: false, pausedAtLimit: false, queued: 0, ...bot }, rows: undefined, tasks, home: 'c-1',
  placeOf: (id) => ({ 'c-1': { name: 'atlas', color: '#112233' }, 'c-2': { name: 'cinder' } })[id], t, now: NOW,
});

describe('the map of a Bot', () => {
  it('what waits stands first, then what works, then the rest', () => {
    const map = read([task('rest', {}), task('work', { state: 'working' }), task('wait', { state: 'waiting', asks: [{ id: 'g', kind: 'approval', summary: 'bash: npm test' }] })]);
    expect(map.tasks.map((x) => [x.id, x.group])).toEqual([['wait', 'needs'], ['work', 'works'], ['rest', 'done']]);
    expect(map.needs).toBe(1);
  });

  it('a request says the command itself, and how many more wait behind it', () => {
    const [x] = read([task('wait', { state: 'waiting', now: { kind: 'gate', tool: '', since: ago(3) }, asks: [{ id: 'g', kind: 'approval', summary: 'bash: npm test' }, { id: 'h', kind: 'question', summary: 'Which one?' }] })]).tasks;
    expect(x).toMatchObject({ moreAsks: 1, ask: { id: 'g' }, detail: { wants: 'npm test', since: ago(3) } });
  });

  it('a task that says nothing has nothing said about it', () => {
    const [x] = read([task('quiet', { state: 'working' })]).tasks;
    expect(x!.detail).toMatchObject({ wants: '', said: '', doing: '', since: '', model: '', steps: null, failed: null });
  });

  it('a task that failed says what failed: its own last report, or its last workflow', () => {
    const failed = (more: Partial<Delegate>) => read([task('a', more)]).tasks[0]!.detail.failed;
    expect([failed({ lastReport: 'failed: no room left' }), failed({ lastReport: 'done: it runs' }), failed({ state: 'working', lastReport: 'failed: no room left' })]).toEqual(['report', null, null]);
  });

  it('a model is named as people know it, not by its id', () => {
    expect(read([task('a', { backend: 'acp', delegatedAgent: 'claude', model: 'claude-sonnet-5-5' })]).tasks[0]!.detail.model).toBe('Claude Sonnet 5.5');
  });

  it('it stands on the computer it runs on, else on the Bot’s own', () => {
    expect(read([task('a', { computerId: 'c-2' }), task('b', {})]).tasks.map((x) => x.detail.computer)).toEqual([{ name: 'cinder', color: undefined }, { name: 'atlas', color: '#112233' }]);
  });

  it('the last message leaves out the short "done", and keeps "failed"', () => {
    expect(read([task('a', { lastReport: 'done: the job runs' }), task('b', { lastReport: 'failed: no room left' })]).tasks.map((x) => x.detail.said)).toEqual(['The job runs', 'failed: no room left']);
  });

  it('the request being answered stays while others come, also of the same task, and then the next one follows', () => {
    const wait = (id: string, ...asks: string[]) => task(id, { state: 'waiting', asks: asks.map((a) => ({ id: a, kind: 'question' as const, summary: a })) });
    const gate = { gate: { id: 'g', generation: 1, type: 'confirm', summary: 'bash: ls', tool: null, advanced: null, cut: false } };
    const first = heldAsk(read([wait('a', 'a1')]), NOBODY);
    expect(first).toEqual({ at: 'a', ask: 'a1' });
    expect(heldAsk(read([wait('b', 'b1'), wait('a', 'a0', 'a1')], gate), first)).toBe(first);
    expect(heldAsk(read([wait('a', 'a2')], gate), first)).toEqual({ at: 'a', ask: 'a2' });
    expect(heldAsk(read([wait('b', 'b1'), task('a', {})], gate), first)).toEqual({ at: BOT_NODE, ask: '' });
    expect(heldAsk(read([task('a', {})]), first)).toBe(NOBODY);
  });

  it('without room for it no request opens by itself, and one opened by a press stays', () => {
    const map = read([task('a', { state: 'waiting', asks: [{ id: 'a1', kind: 'question', summary: 'a1' }] })]);
    expect(heldAsk(map, NOBODY, false)).toBe(NOBODY);
    const pressed = { at: 'a', ask: 'a1' };
    expect(heldAsk(map, pressed, false)).toBe(pressed);
  });

  it('a Bot with a request of its own counts among what waits', () => {
    const map = read([], { gate: { id: 'g', generation: 1, type: 'confirm', summary: 'bash: ls', tool: null, advanced: null, cut: false } });
    expect(map).toMatchObject({ needs: 1, tasks: [], bot: { asks: true, group: 'needs' } });
  });
});
