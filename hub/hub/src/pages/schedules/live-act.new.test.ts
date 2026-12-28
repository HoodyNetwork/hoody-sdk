// Vitest: what the New schedule window sends: a web address that repeats (POST /api/v1/curl/schedule) and a command that runs once
// (its entry goes a day later). One send per press; a lost answer is held, and only a rise in a fresh, complete list proves it.
import { answers, bootFixtureCore, reply } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { liveSave } from './live-act';
import { createBaseline, createProven, type RawSchedules } from './logic';
import { routes } from './routes';

let sent: { route: string; body: unknown }[];
function boot(answer: Parameters<typeof reply>[1]) {
  sent = [];
  bootFixtureCore({ rules: (['create', 'curlCreate'] as const).map((name) => reply(routes[name], (req) => { sent.push({ route: name, body: req.body }); return typeof answer === 'function' ? answer(req) : answer; })) });
}
const web = { row: null, name: '', command: '', schedule: '0 */5 * * * *', runAs: 'user' as const, computer: 'c-1', web: { url: 'https://example.com/health', post: false, body: '' } };

describe('a new web address', () => {
  beforeEach(() => boot(answers.ok({ message: 'Schedule created', schedule_id: 'j9', success: true })));
  it('is sent once, as its program takes it, and names the row it made', async () => {
    const r = await liveSave(web);
    expect(r).toMatchObject({ outcome: 'done', made: 'curl:j9' });
    expect(sent).toEqual([{ route: 'curlCreate', body: { cron: '0 */5 * * * *', request: { url: 'https://example.com/health', method: 'GET' } } }]);
  });
  it('POST sends the data as typed; JSON is named as JSON', async () => {
    await liveSave({ ...web, web: { url: 'https://example.com/hook', post: true, body: 'a=1' } });
    await liveSave({ ...web, schedule: '0 */10 * * * *', web: { url: 'https://example.com/hook', post: true, body: '{"a":1}' } });
    expect(sent.map((x) => (x.body as { request: unknown }).request)).toEqual([
      { url: 'https://example.com/hook', method: 'POST', data: 'a=1' },
      { url: 'https://example.com/hook', method: 'POST', data: '{"a":1}', headers: { 'Content-Type': 'application/json' } },
    ]);
  });
  it('a lost answer is held: a second press sends nothing', async () => {
    boot(answers.lost());
    expect((await liveSave(web)).outcome).toBe('pending');
    expect((await liveSave(web)).outcome).toBe('not_sent');
    expect(sent).toHaveLength(1);
  });
});

describe('a new command', () => {
  beforeEach(() => boot(answers.ok({ id: 'e7', user: 'user', schedule: '0 8 * * *' })));
  it('names the row it made', async () => {
    expect(await liveSave({ row: null, name: 'n', command: 'ls', schedule: '0 8 * * *', runAs: 'user', computer: 'c-2' })).toMatchObject({ outcome: 'done', made: 'cron:user/e7' });
  });
  it('that runs once carries the day it goes from the list; one that repeats carries none', async () => {
    await liveSave({ row: null, name: '', command: 'ls', schedule: '30 22 31 12 *', runAs: 'user', computer: 'c-3', expires: Date.UTC(2027, 0, 1, 22, 30) });
    await liveSave({ row: null, name: '', command: 'pwd', schedule: '0 8 * * *', runAs: 'user', computer: 'c-3' });
    expect(sent[0]!.body).toMatchObject({ schedule: '30 22 31 12 *', expires_at: '2027-01-01T22:30:00.000Z' });
    expect(sent[1]!.body).not.toHaveProperty('expires_at');
  });
});

describe('proof of a web address whose answer was lost', () => {
  const list = (items: unknown[], o: object = {}): RawSchedules => ({ curl: { state: 'ok', complete: true, items, ...o } }) as unknown as RawSchedules;
  const a = { user: 'user', schedule: web.schedule, command: '', name: '', web: web.web };
  const job = { id: 'j', cron: web.schedule, request: { url: web.web.url, method: 'GET' } };
  it('a complete list with one more of it than before', () => {
    const before = createBaseline(list([]), a);
    expect(before).toBe(0);
    expect(createProven(before, createBaseline(list([job]), a))).toBe(true);
    expect(createProven(before, createBaseline(list([{ ...job, cron: '0 */6 * * * *' }]), a))).toBe(false);
    expect(createProven(before, createBaseline(list([{ ...job, request: { url: web.web.url, method: 'POST' } }]), a))).toBe(false);
  });
  it('a list that is not complete proves nothing', () => {
    expect(createBaseline(list([job], { complete: false }), a)).toBeNull();
    expect(createBaseline(list([job], { state: 'failed' }), a)).toBeNull();
    // Its program stands still with nothing saved in it: none of it is there yet, and that is known.
    expect(createBaseline(list([], { state: 'stopped' }), a)).toBe(0);
  });
});
