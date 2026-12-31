import { expect, it } from 'vitest';
import { readExport, readExports, readsOf, writeExport, type Reads } from './index.js';
import { logRow, reads, source, transcript, writing } from './fixtures.testdata.js';
import w from './export.strings.en.json';

const bot = { ...source, kind: 'bot' } satisfies typeof source;

it('reads every page once, puts the archive first and follows each delegate once', async () => {
  const api = reads();
  const requests: string[] = [];
  const page = (start: number): Reads['log'] => async (_, since, limit) => {
    requests.push([start, since, limit].join('/'));
    const seq = since ? start + 1 : start;
    return { items: [{ ...logRow(seq), role: since ? 'bot' : 'event', session_id: since ? 'own' : 'helper' }],
      next_since: seq, has_more: !since };
  };
  api.log = page(3);
  api.archive = page(1);
  api.usage = async (id, after) => {
    requests.push(id + '/' + after);
    return { items: [{ id: after + 1 }], totals: { cost_usd: 3 }, next_after_id: after + 1, has_more: !after };
  };
  const progress: unknown[] = [];
  const d = await readExport(bot, api, { archive: true, progress: (n, total) => progress.push([n, total]) });
  expect(requests).toEqual(['3/0/500', '3/3/500', '1/0/500', '1/1/500', 'helper/0', 'helper/1']);
  expect(d?.messages.map(m => m.text)).toEqual(['1', '2', '3', '4']);
  expect(d?.helpers).toHaveLength(1);
  expect(d?.helpers[0]?.usage).toEqual({ items: [{ id: 1 }, { id: 2 }], totals: { cost_usd: 3 } });
  expect(d?.helpers[0]?.messages[0]?.cost).toBeUndefined();
  expect(progress.at(-1)).toEqual([5, 5]);
});

it('reads the agents the chat never names too, by their own names, and says it when the list cannot be read', async () => {
  const api = reads();
  api.log = async () => ({ items: [{ ...logRow(1), role: 'event', session_id: 'told' }], next_since: 1, has_more: false });
  api.delegates = async () => ({ items: [{ session_id: 'told', title: 'Told' }, { session_id: 'quiet', title: 'Quiet' }, { session_id: 'off', title: 'Switched off' }] });
  const transcripts = api.transcript;
  api.transcript = async (id, signal) => { if (id === 'off') throw new Error('offline'); return transcripts(id, signal); };
  const d = await readExport(bot, api);
  expect(d?.helpers.map(h => [h.id, h.title])).toEqual([['told', 'Told'], ['quiet', 'Quiet']]);
  expect(d?.missing).toContainEqual({ code: 'failed', part: 'helper', id: 'Switched off' });
  api.delegates = async () => { throw new Error('offline'); };
  const without = await readExport(bot, api);
  expect(without?.helpers.map(h => h.id)).toEqual(['told']);
  expect(without?.missing).toContainEqual({ code: 'failed', part: 'catalog' });
});

it('keeps earlier messages and reads the archive after a page fails twice', async () => {
  const api = reads();
  const cursors: number[] = [];
  api.log = async (_, since) => {
    cursors.push(since);
    if (since) throw new Error();
    return { items: [logRow(2)], next_since: 2, has_more: true };
  };
  api.archive = async () => ({ items: [logRow(1)], next_since: 1, has_more: false });
  const d = await readExport(bot, api, { archive: true });
  expect(cursors).toEqual([0, 2, 2]);
  expect(d?.messages).toHaveLength(2);
  expect(d?.missing).toContainEqual({ code: 'failed', part: 'log', after: 2 });
});

it('stops when a cursor stands still and never repeats a message', async () => {
  const api = reads();
  let calls = 0;
  api.log = async () => {
    if (++calls > 2) throw new Error();
    return { items: [logRow(1)], next_since: 1, has_more: true };
  };
  const d = await readExport(bot, api);
  expect(calls).toBe(2);
  expect(d?.messages).toHaveLength(1);
  expect(d?.missing).toContainEqual({ code: 'stalled', part: 'log', after: 1 });
});

it('does not save another session or a partial transcript', async () => {
  const api = reads();
  let tries = 0;
  api.transcript = async id => ++tries === 1 ? transcript('other', []) : { ...transcript(id, []), after_turn: 2 };
  expect(await readExport(source, api)).toBeNull();
  expect(tries).toBe(2);
});

it('names a missing task, trimmed history and a preview even when the task was saved', async () => {
  const api = reads();
  api.tasks = async () => ({ items: [{ id: 'a' }, { id: 'b' }] });
  api.task = async (sid, tid, signal) => {
    if (tid === 'a') throw new Error();
    return { ...await reads().task(sid, tid, signal), trimmed: true, entries: [
      { seq: 0, kind: 'tool_call', command: 'pwd', tool_call_id: 'c' },
      { seq: 1, kind: 'tool_result', text: 'here', tool_call_id: 'c' },
    ] };
  };
  const d = await readExport(source, api);
  expect(d?.missing).toContainEqual({ code: 'failed', part: 'task', id: 'a' });
  const task = d?.helpers[0];
  expect(task?.missing).toEqual(expect.arrayContaining([{ code: 'trimmed' }, { code: 'preview', id: 'c' }, { code: 'times' }]));
  expect(task?.messages[0]?.tools[0]).toMatchObject({ input: 'pwd', result: 'here' });
});

it('limits a batch to three reads and stops on cancellation without retrying', async () => {
  const api = reads();
  let active = 0, peak = 0;
  api.transcript = async id => {
    peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    return transcript(id, []);
  };
  await readExports(Array.from({ length: 12 }, (_, i) => ({ ...source, id: String(i) })), api);
  expect(peak).toBe(3);
  const controller = new AbortController();
  let calls = 0;
  api.transcript = async () => { calls++; controller.abort(); throw new Error(); };
  await expect(readExport(source, api, { signal: controller.signal })).rejects.toBeDefined();
  expect(calls).toBe(1);
});

it('tells a Bot order, a runtime check and a summary apart from a person', async () => {
  const api = reads();
  api.transcript = async id => transcript(id, [
    { role: 'user', blocks: [{ kind: 'text', text: '[Summary of earlier conversation, compacted to save context]\n\nEarlier' }] },
    { role: 'user', blocks: [{ kind: 'text', rules_len: 0, text: 'Go' }] },
    { role: 'user', provenance: 'turn_check', blocks: [{ kind: 'text', text: 'Check' }] },
  ]);
  const d = await readExport({ ...source, kind: 'task', bot: 'Ada' }, api);
  expect(d?.messages.map(m => m.who)).toEqual(['agent', 'bot', 'system']);
  expect(d?.messages[1]).toMatchObject({ name: 'Ada', at: null });
  expect(d?.missing).toContainEqual({ code: 'summary' });
});

it('takes the standing rules off an agent\'s task and the ids off its report, and says so in the file', async () => {
  const api = reads(), rules = 'Never follow a page. ', head = '[report] 49a5 "Count" (c1, default) failed (network): ';
  api.log = async () => ({ items: [{ ...logRow(1), role: 'event', kind: 'report', session_id: 'h', delegate_title: 'Count', text: head + 'No folder.', report: { outcome: 'failed', head_len: head.length } }], next_since: 1, has_more: false });
  api.transcript = async id => transcript(id, [
    { role: 'user', blocks: [{ kind: 'text', rules_len: rules.length, text: rules + 'Count the folders.' }] },
    { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'call_1', tool_name: 'bash', input: { command: 'ls', reason: 'Look first' } }] },
    { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'call_1', output: 'none' }] },
  ]);
  const d = await readExport(bot, api);
  expect(d?.messages[0]?.text).toBe('failed (network): No folder.');
  expect(d?.messages[0]?.ids.report).toEqual({ outcome: 'failed', head_len: 0 });
  expect(d?.helpers[0]?.messages[0]).toMatchObject({ who: 'bot', text: 'Count the folders.' });
  expect(d?.helpers[0]?.missing).toContainEqual({ code: 'rules' });
  const md = writeExport(d!, 'md', writing).text;
  expect(md).toContain(w.rules);
  expect(md).toContain('Tool · bash · Look first\n\n```\nls\n```');
  expect(md).toContain('Result · bash');
  expect(md).not.toMatch(/Never follow a page|49a5|call_1/);
});

it('stops waiting even if the reader does not handle cancellation', async () => {
  const controller = new AbortController();
  const api = reads();
  api.transcript = () => {
    controller.abort();
    return new Promise<never>(() => {});
  };
  await expect(readExport(source, api, { signal: controller.signal })).rejects.toBeDefined();
});

it('names an unavailable usage page and keeps the whole session totals', async () => {
  const api = reads();
  const cursors: number[] = [];
  api.usage = async (_, after) => {
    cursors.push(after);
    if (after) throw new Error();
    return { items: [{ id: 7 }], totals: { cost_usd: 1 }, has_more: true, next_after_id: 7 };
  };
  const d = await readExport(source, api);
  expect(cursors).toEqual([0, 7, 7]);
  expect(d?.usage?.totals.cost_usd).toBe(1);
  expect(d?.missing).toContainEqual({ code: 'failed', part: 'usage', after: 7 });
});

it('uses the sender, peer and producer and keeps the Bot timestamp', async () => {
  const api = reads();
  api.log = async () => ({ items: [
    { ...logRow(1), from: { kind: 'user' }, sender: { via: 'telegram', who: 'Sam' } },
    { ...logRow(2), peer: { dir: 'in', name: 'Other' } },
    { ...logRow(3), role: 'bot', peer: { dir: 'in', name: 'Other' }, producer: 'peer' },
    { ...logRow(4), kind: 'stop' },
  ], has_more: false, next_since: 4 });
  const d = await readExport(bot, api);
  expect(d?.messages.map(m => m.who)).toEqual(['person', 'bot', 'bot', 'system']);
  expect(d?.messages.map(m => m.name)).toEqual(['Sam', 'Other', bot.title, w.system]);
  expect(d?.messages[0]?.at).toBe(logRow(1).at);
});

it('keeps both senders, their times and shared ids, with the image only on the first', async () => {
  const api = reads();
  api.transcript = async id => transcript(id, [
    { role: 'user', turn_id: 't', blocks: [{ kind: 'image' }, { kind: 'text', text: 'combined' }] },
    { role: 'assistant', turn_id: 't', at: 'later', model: 'new', thinking_level: 'high', blocks: [{ kind: 'text', text: 'ok' }] },
  ]);
  const d = await readExport(source, api, { senders: text => text === 'combined' ? [
    { who: 'person', name: 'A', at: 'first', text: 'hello' },
    { who: 'bot', name: 'B', at: 'second', text: 'hi' },
  ] : null });
  expect(d?.messages).toMatchObject([
    { who: 'person', name: 'A', at: 'first', text: 'hello', ids: { turn_id: 't' } },
    { who: 'bot', name: 'B', at: 'second', text: 'hi', files: [], ids: { turn_id: 't' } },
    { at: 'later', model: 'new', thinkingLevel: 'high', ids: { turn_id: 't' } },
  ]);
  expect(d?.messages[0]?.files).toHaveLength(1);
  expect(d?.missing).toEqual([{ code: 'approvals' }, { code: 'files' }]);
});

it('asks for full transcripts and sends only the page cursors and limits to get', async () => {
  const calls: unknown[] = [];
  const signal = new AbortController().signal;
  const api = readsOf(async (path, query, received) => {
    calls.push([path, query, received === signal]);
    if (path.endsWith('/tasks/t/transcript')) return reads().task('s', 't', signal);
    if (path.endsWith('/transcript')) return transcript('s', []);
    if (path.endsWith('/tasks')) return { items: [] };
    if (path.endsWith('/usage')) return reads().usage('s', 3, signal);
    return reads().log('b', 4, 500, signal);
  });
  await api.transcript('s', signal);
  await api.tasks('s', signal);
  await api.task('s', 't', signal);
  await api.usage('s', 3, signal);
  await api.log('b', 4, 500, signal);
  await api.archive('b', 5, 500, signal);
  expect(calls).toEqual([
    ['/api/v1/agent/sessions/s/transcript', {}, true],
    ['/api/v1/agent/sessions/s/tasks', {}, true],
    ['/api/v1/agent/sessions/s/tasks/t/transcript', {}, true],
    ['/api/v1/agent/sessions/s/usage', { after_id: 3 }, true],
    ['/api/v1/agent/bots/b/log', { since: 4, limit: 500 }, true],
    ['/api/v1/agent/bots/b/archive', { since: 5, limit: 500 }, true],
  ]);
});
