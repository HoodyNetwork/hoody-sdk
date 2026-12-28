// useBotNamed: the one Bot a chat belongs to, for the header of that chat (pages/ai/parts/ChatBot.tsx). Its name comes from its
// computer's list, which the side bar's badge reads already; the Bot itself is asked once, when that list does not name it or
// could not be read again. It is found only as the very instance asked for: a Bot deleted and made again under its old id is
// another Bot, and one whose answer does not say which it is stays unsure.
import { QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { botGetRoute, botsListRoute, useBotNamed, type BotNamed } from './bots';
import type { Target } from './ctx';
import { bootFixtureCore } from './fixture-boot';
import { queryClient } from './query';
import { reply } from './transport';

const R = '0123456789abcdef01234567';
const target: Target = { project: { id: 'p1' }, container: { id: 'c7', server_name: 's1' } };
const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
async function flush(): Promise<void> { for (let i = 0; i < 40; i++) await act(async () => { await new Promise((r) => setTimeout(r, 1)); }); }
const CHIEF = { id: 'chief', realm: R, name: 'Chief', uid: 'u-1' };

interface Answers { list?: unknown; listStatus?: number; one?: unknown; oneStatus?: number; code?: string }
async function named(o: Answers & { uid?: string; bot?: null; at?: Target | null }): Promise<{ states: BotNamed[]; asked: string[]; now: Answers }> {
  const asked: string[] = [];
  const now: Answers = { ...o };
  bootFixtureCore({
    rules: [
      reply(botsListRoute, () => { asked.push('list'); return { status: now.listStatus ?? 200, body: now.listStatus ? { error: { code: 'internal_error' } } : now.list ?? { items: [] } }; }),
      reply(botGetRoute, (req) => { asked.push(`one ${req.path}`); return { status: now.oneStatus ?? 200, body: now.oneStatus ? { error: { code: now.code ?? 'not_found' } } : now.one ?? {} }; }),
    ],
  });
  queryClient.clear();
  const states: BotNamed[] = [];
  const bot = o.bot === null ? null : { realm: R, id: 'chief', uid: o.uid ?? 'u-1' };
  function Probe() { states.push(useBotNamed(o.at === undefined ? target : o.at, bot)); return null; }
  render(<Probe />, { wrapper: wrap });
  await flush();
  return { states, asked, now };
}
const last = (x: { states: BotNamed[] }) => x.states[x.states.length - 1];

describe('useBotNamed', () => {
  it('takes the name from the computer\'s list, and asks nothing more', async () => {
    const x = await named({ list: { items: [CHIEF] } });
    expect(x.states[0]).toEqual({ k: 'reading' });
    expect(last(x)).toEqual({ k: 'found', name: 'Chief' });
    expect(x.asked).toEqual(['list']);
  });

  it('a Bot of the same id in another realm is not it', async () => {
    const x = await named({ list: { items: [{ ...CHIEF, realm: 'global' }] }, oneStatus: 404 });
    expect(last(x)).toEqual({ k: 'gone' });
  });

  it('an answer without a uid does not prove it is this Bot: unsure, never named', async () => {
    expect(last(await named({ list: { items: [{ ...CHIEF, uid: undefined }] } }))).toEqual({ k: 'unsure' });
    expect(last(await named({ one: { ...CHIEF, uid: undefined } }))).toEqual({ k: 'unsure' });
  });

  it('a Bot made again under the same id is another one: the chat\'s own is gone', async () => {
    const x = await named({ list: { items: [{ ...CHIEF, uid: 'u-2' }] } });
    expect(last(x)).toEqual({ k: 'gone' });
    expect(x.asked).toEqual(['list']);
  });

  it('a list that does not name it: the Bot itself is asked, once', async () => {
    const x = await named({ one: CHIEF });
    expect(last(x)).toEqual({ k: 'found', name: 'Chief' });
    expect(x.asked.filter((a) => a.startsWith('one'))).toHaveLength(1);
  });

  it('it is not there: gone', async () => {
    expect(last(await named({ oneStatus: 404 }))).toEqual({ k: 'gone' });
  });

  it('it cannot be read, or its computer gives no answer: unread, never gone', async () => {
    expect(last(await named({ listStatus: 500, oneStatus: 500, code: 'internal_error' }))).toEqual({ k: 'unread' });
    expect(last(await named({ listStatus: 403, oneStatus: 403, code: 'forbidden' }))).toEqual({ k: 'unread' });
    expect(last(await named({ one: { id: 'other', realm: R, name: 'Other', uid: 'u-1' } }))).toEqual({ k: 'unread' });
  });

  it('the list fails after it named the Bot: its old rows prove nothing, the Bot is asked, and the name stands meanwhile', async () => {
    const x = await named({ list: { items: [CHIEF] } });
    x.now.listStatus = 500;
    x.now.one = { ...CHIEF, name: 'Chief of staff' };
    const from = x.states.length;
    await act(async () => { await queryClient.invalidateQueries(); });
    await flush();
    expect(x.asked.filter((a) => a.startsWith('one'))).toHaveLength(1);
    expect(last(x)).toEqual({ k: 'found', name: 'Chief of staff' });
    expect(x.states.slice(from).map((s) => s.k)).not.toContain('reading');
  });

  it('a Bot another agent program serves is there, but its name is not told here', async () => {
    expect(last(await named({ list: { items: [{ id: 'chief', realm: R, uid: 'u-1', owned_elsewhere: true }] } }))).toEqual({ k: 'found', name: '' });
  });

  it('no Bot, a Bot without a uid, or no computer yet: nothing is asked', async () => {
    const none = await named({ bot: null });
    expect(last(none)).toEqual({ k: 'reading' });
    expect(none.asked).toEqual([]);
    expect((await named({ uid: '' })).asked).toEqual([]);
    expect((await named({ at: null })).asked).toEqual([]);
  });
});
