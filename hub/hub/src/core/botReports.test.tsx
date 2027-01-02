// drawn: what is counted comes out of the shared list reads, which only a mounted hook makes.
// A Bot's report nobody has looked at (`unseen_report`): only a whole one counts, failed runs stand first, nothing is said for a
// computer that did not answer, and one that this window has shown never comes back with an older list.
import { QueryClientProvider } from '@tanstack/react-query';
import { versionRoute } from './kit-io';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { botMessageOf, botReportOf, noteReportSeen, sendReportSeen, resetReportsSeen, stillUnseen, type UnseenReports } from './botReports';
import { botsListRoute, useUnseenReports } from './bots';
import { containersRoute } from './computer';
import { bootFixtureCore } from './fixture-boot';
import { queryClient } from './query';
import { answers, reply } from './transport';

afterEach(resetReportsSeen);
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 30; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
const box = (id: string) => ({ id, status: 'running', project_id: 'p-' + id, server_name: 's-' + id });
const report = (over: Record<string, unknown> = {}) => ({ seq: 5, at: '2026-12-28T03:00:00Z', title: 'Daily check', first_line: 'All is well.', failed: false, ...over });
const bot = (id: string, over: Record<string, unknown> = {}) => ({ id, uid: `u-${id}`, realm: 'global', name: id, pending_gate: null, channels: [], ...over });

function read(lists: Record<string, unknown[] | 'refused'>, available = true): () => UnseenReports | undefined {
  bootFixtureCore({
    rules: [
      reply(versionRoute, answers.ok({ capabilities: [{ name: 'bot_unseen_report', supported: true, available }] })),
      reply(containersRoute, answers.ok({ data: { computers: Object.keys(lists).map(box), pagination: { total: Object.keys(lists).length, page: 1, limit: 100, totalPages: 1 } } })),
      reply(botsListRoute, (req) => {
        const items = lists[req.target?.container.id ?? ''];
        return Array.isArray(items) ? { status: 200, body: { items } } : answers.refused(500, 'SERVER_ERROR');
      }),
    ],
  });
  queryClient.clear();
  let got: UnseenReports | undefined;
  function Probe() { got = useUnseenReports(); return null; }
  render(<Probe />, { wrapper: wrap });
  return () => got;
}

describe('one report in a Bot\'s row', () => {
  it('is read whole, its words on one line', () => {
    expect(botReportOf({ unseen_report: report({ first_line: ' All\n is  well. ' }) })).toEqual({ seq: 5, at: Date.UTC(2026, 11, 28, 3), title: 'Daily check', firstLine: 'All is well.', failed: false });
  });
  it('no field, or one that is not whole, is no report', () => {
    for (const unseen_report of [undefined, null, [], 'x', report({ seq: '5' }), report({ seq: -1 }), report({ seq: 1.5 }), report({ at: 'soon' }), report({ title: undefined }), report({ first_line: 3 }), report({ failed: 'no' })])
      expect(botReportOf({ unseen_report }), JSON.stringify(unseen_report)).toBeUndefined();
  });
});

describe('all of them', () => {
  it('stand failed ones first, then the newest; a Bot another program serves is left out', async () => {
    const got = read({ c1: [
      bot('old', { unseen_report: report({ at: '2026-12-27T03:00:00Z' }) }), bot('new', { unseen_report: report() }), bot('none'),
      bot('bad', { unseen_report: report({ at: '2026-12-26T03:00:00Z', failed: true }) }), bot('else', { owned_elsewhere: true, unseen_report: report() }),
    ] });
    await flush();
    expect(got()?.rows.map((r) => r.name)).toEqual(['bad', 'new', 'old']);
    expect(got()?.rows[0]?.key).toBe('c1~global~bad');
    expect(got()?.atLeast).toBe(false);
  });
  it('a computer that did not answer adds nothing, and none that answered is nothing at all', async () => {
    const some = read({ c1: [bot('a', { unseen_report: report() })], c2: 'refused' });
    await flush();
    expect(some()).toMatchObject({ rows: [{ name: 'a' }], atLeast: true });
    const none = read({ c1: 'refused' });
    await flush();
    expect(none()).toBeUndefined();
  });
  it('one that was on the screen goes at once and stays gone while the list still holds it; a later one, or a Bot made anew, is new', async () => {
    const got = read({ c1: [bot('a', { unseen_report: report() })] });
    await flush();
    expect(got()?.rows).toHaveLength(1);
    act(() => noteReportSeen('c1~global~a', 'u-a', 5));
    expect(got()?.rows).toEqual([]);
    const r = botReportOf({ unseen_report: report() }), later = botReportOf({ unseen_report: report({ seq: 6 }) });
    expect(stillUnseen('c1~global~a', 'u-a', r)).toBeUndefined();
    expect(stillUnseen('c1~global~a', 'u-a', later)).toBe(later);
    expect(stillUnseen('c1~global~a', 'u-b', r)).toBe(r);
  });
});

it('a report without the capability adds nothing', async () => {
  const got = read({ c1: [bot('a', { unseen_report: report() })] }, false);
  await flush();
  expect(got()?.rows).toEqual([]);
});

it('retries once after another read, then stops even when another window cleared it first', async () => {
  const sent: number[] = [];
  const readAt = (at: number) => sendReportSeen('c1~global~a', 'u-a', 5, at, async () => {
    sent.push(at);
    if (sent.length === 1) throw new Error();
    return { cleared: false };
  });
  readAt(1);
  await flush();
  readAt(1);
  readAt(2);
  readAt(2);
  await flush();
  readAt(3);
  expect(sent).toEqual([1, 2]);
});

describe('what a Bot has written', () => {
  const said = (over: Record<string, unknown> = {}) => ({ count: 1, first_seq: 7, seq: 7, at: '2026-12-28T03:00:00Z', first_line: 'The tests are green.', kind: 'answer', ...over });

  it('an answer and a failed one are read, a question is none: it waits by its own sign', () => {
    expect(botMessageOf({ unseen_messages: said() })).toMatchObject({ seq: 7, firstLine: 'The tests are green.', failed: false, message: true });
    expect(botMessageOf({ unseen_messages: said({ kind: 'error' }) })).toMatchObject({ failed: true });
    expect(botMessageOf({ unseen_messages: said({ kind: 'later' }) })).toMatchObject({ failed: false });
    expect(botMessageOf({ unseen_messages: said({ kind: 'question' }) })).toBeUndefined();
    expect(botMessageOf({ unseen_messages: said({ seq: '7' }) })).toBeUndefined();
    expect(botMessageOf({})).toBeUndefined();
  });

  it('a Bot with a report and a message stands in one list only, and both go with the later one', async () => {
    const got = read({ c1: [bot('a', { unseen_report: report(), unseen_messages: said() }), bot('b', { unseen_messages: said() })] });
    await flush();
    expect(got()?.rows.map((r) => r.name)).toEqual(['a']);
    expect(got()?.wrote?.map((r) => r.name)).toEqual(['b']);
    act(() => noteReportSeen('c1~global~a', 'u-a', 7));
    expect(got()?.rows).toEqual([]);
    expect(got()?.wrote?.map((r) => r.name)).toEqual(['b']);
  });
});
