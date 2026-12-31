// A chat that is open here knows its question before the lists of chats do: the number, the menu and the rows say the same at once.
import { describe, expect, it } from 'vitest';
import type { ChatSession } from '@core';
import { chatRows, type Session } from '../pages/ai/parts/chats.logic';
import { waitingRows, type WaitingIn } from './waitingChats.logic';

const chat = (id: string, more: Partial<ChatSession> = {}): ChatSession =>
  ({ id, realm: 'r1', cwd: '/', startedAt: 1, lastAt: 1, claude: false, state: 'running', pendingGate: false, origin: null, ...more });
const on = (more: Partial<WaitingIn>): WaitingIn => ({ id: 'c1', handle: 'atlas.0001', sessions: [], gates: [], gatesNewer: true, bots: [], ...more });
const rows = (c: WaitingIn) => waitingRows([c], 'all', { waits: (s) => s.pendingGate, title: (s) => s.id }).map((r) => r.sid);

describe('a chat that is open and asks', () => {
  it('waits in the count, though its list still says it runs', () => {
    expect(rows(on({ sessions: [chat('a')] }))).toEqual([]);
    expect(rows(on({ sessions: [chat('a')], open: ['r1/a'] }))).toEqual(['a']);
  });
  it('is not counted beside the Bot that already waits for it', () => {
    const origin = { botId: 'chief', uid: 'u1', realm: 'r1', ref: 'x' };
    expect(rows(on({ sessions: [chat('a', { origin })], open: ['r1/a'], bots: [{ id: 'chief', uid: 'u1', realm: 'r1', waits: true, tasks: 1 }] }))).toEqual([]);
  });
  it('stands under "Needs you" in the list of chats', () => {
    const list = (asks?: (key: string) => boolean) => chatRows({ sessions: [chat('a', { firstMessage: 'Fix the tests' }) as Session], gates: [], bots: [], delegates: new Map(), states: new Map(), now: 1, asks })[0];
    expect(list()?.mark).toBe('running');
    expect(list((key) => key === 'r1/a')).toMatchObject({ group: 'needs', mark: 'needs' });
  });
});
