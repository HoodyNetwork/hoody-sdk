import { beforeEach, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import { capture, computersList, queryClient, type CallInput, type Route } from '@core';
import { boot } from '@core/test/env';
import { readSelection, type ChatSelection } from './exportReads';
import { transcript } from './export/fixtures.testdata';
import { output } from './exportOutput';
import { installLanguage } from '../lang';
import ja from './export/export.strings.ja.json';

const call = vi.hoisted(() => vi.fn());
vi.mock('@core', async original => ({ ...await original<typeof Core>(), api: call }));

const chat = (computer: string, realm = 'global'): ChatSelection => ({
  title: 'Check model ' + computer, kind: 'chat', id: 'same-id', realm,
  target: { project: { id: 'project' }, container: { id: computer } },
});

beforeEach(() => {
  boot();
  call.mockReset();
  call.mockImplementation(async (route: Route, input: CallInput) => {
    const computer = input.target!.container.id;
    if (route.path.endsWith('/transcript')) {
      if (computer === 'offline') throw new Error('offline');
      return { status: 200, body: { ...transcript('same-id', [
        { role: 'assistant', blocks: [{ kind: 'text', text: computer }] },
      ]), realm: input.realm } };
    }
    if (route.path.endsWith('/tasks')) return { items: [] };
    if (route.path.endsWith('/usage')) return { items: [], totals: {}, has_more: false, next_after_id: 0 };
    const archived = route.path.endsWith('/archive');
    return { items: [{ seq: archived ? 1 : 2, at: '2026-12-28T14:00:00Z', role: 'user',
      text: archived ? 'before Forget' : 'after Forget' }], next_since: 2, has_more: false };
  });
});

it('reads matching chat ids from their own computers and realms and names the failed one', async () => {
  const realm = 'a'.repeat(24);
  const batch = await readSelection([chat('first'), chat('offline'), chat('second', realm)], capture(), new AbortController().signal, vi.fn());
  expect(batch.docs.map(d => [d.realm, d.messages[0]?.text])).toEqual([['global', 'first'], [realm, 'second']]);
  expect(batch.unread.map(u => u.title)).toEqual(['Check model offline']);
  const file = output(batch, { format: 'md', helpers: false, hideKeys: true, bulk: true }, false);
  expect(file.name).toMatch(/\.zip$/);
  expect(new TextDecoder().decode(file.data as Uint8Array)).toContain('Check model offline');
});

it('reads Bot messages from before Forget even when no helpers are present', async () => {
  const batch = await readSelection([{ ...chat('first'), kind: 'bot' }], capture(), new AbortController().signal, vi.fn());
  expect(batch.docs[0]?.messages.map(m => m.text)).toEqual(['before Forget', 'after Forget']);
});

it('exports a Bot chat with no messages from the empty pages the agent sends', async () => {
  call.mockResolvedValue({ items: [], next_since: 0, has_more: false });
  const batch = await readSelection([{ ...chat('first'), kind: 'bot' }], capture(), new AbortController().signal, vi.fn());
  expect(batch.docs[0]?.messages).toEqual([]);
  expect(batch.docs[0]?.missing).toEqual([]);
});

it.each(['chat', 'bot'] as const)('tells an answer it cannot read from a lost connection (%s)', async kind => {
  call.mockResolvedValue(kind === 'bot' ? { items: [], has_more: false } : { status: 200, body: {} });
  await expect(readSelection([{ ...chat('first'), kind }], capture(), new AbortController().signal, vi.fn()))
    .rejects.toMatchObject({ name: 'UnreadableAnswer' });
});

it('explains a failed answer without changing a matching line in a user message', async () => {
  const marker = '[response failed: rate_limit]';
  const body = transcript('same-id', [
    { role: 'user', blocks: [{ kind: 'text', text: marker }] },
    { role: 'assistant', blocks: [{ kind: 'text', text: 'One result.\n' + marker }] },
  ]);
  call.mockResolvedValueOnce({ status: 200, body });
  const batch = await readSelection([chat('first')], capture(), new AbortController().signal, vi.fn());
  const [user, answer] = batch.docs[0]!.messages;
  expect(user?.text).toBe(marker);
  expect(answer?.text).toContain('One result.');
  expect(answer?.text).not.toContain(marker);
  expect(answer?.steps.at(-1)).toMatchObject({ diagnostic: true, code: 'rate_limit' });
});

const limit = { status: 200, kind: 'too_large', code: 'too_large' };

it('does not retry an oversized transcript and keeps HTTP errors distinct', async () => {
  call.mockRejectedValueOnce(limit);
  const batch = await readSelection([chat('first')], capture(), new AbortController().signal, vi.fn());
  expect(call).toHaveBeenCalledTimes(1);
  expect(batch.unread[0]?.reason).toBe('This chat is too large to export here.');
  const error = { ...limit, status: 413 };
  call.mockRejectedValue(error);
  await expect(readSelection([chat('first')], capture(), new AbortController().signal, vi.fn())).rejects.toBe(error);
  expect(call).toHaveBeenCalledTimes(3);
});

it('names the oversized chat of three in the ZIP and gets the computer name from its target', async () => {
  call.mockRejectedValueOnce(limit);
  queryClient.setQueryData(computersList.key(undefined), { data: { computers: [{ id: 'second', name: 'atlas' }] } });
  const named = { ...chat('second'), target: { project: { id: 'p' }, container: { id: 'second', server_name: 'node-example' } } };
  const batch = await readSelection([chat('first'), named, chat('third')], capture(), new AbortController().signal, vi.fn());
  expect(batch.docs).toHaveLength(2);
  expect(batch.docs[0]?.computerName).toBe('atlas');
  const zip = output(batch, { format: 'md', hideKeys: true, bulk: true, helpers: true }, false);
  const contents = new TextDecoder().decode(zip.data as Uint8Array);
  expect(contents).not.toContain('node-example');
  expect(contents).toContain('Check model first · This chat is too large to export here.');
});

it('keeps the language at the start of the read for unread titles and reasons', async () => {
  const built = ['en', 'ja'];
  try {
    installLanguage('ja', { 'kit/agent/export/export.strings.en.json': ja }, built);
    const pending = readSelection([chat('first'), { ...chat('offline'), title: '' }],
      capture(), new AbortController().signal, vi.fn());
    installLanguage('en', null, built);
    const batch = await pending;
    expect(batch.words).toEqual(ja);
    expect(batch.unread).toEqual([{ title: ja.untitled, reason: ja.unreadChat }]);
    const zip = output(batch, { format: 'md', helpers: true, hideKeys: true, bulk: true }, false);
    expect(new TextDecoder().decode(zip.data as Uint8Array)).toContain(ja.untitled + ' · ' + ja.unreadChat);
  } finally {
    installLanguage('en', null, ['en']);
  }
});
