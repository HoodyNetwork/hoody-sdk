import { describe, expect, it } from 'vitest';
import type { ChatSession } from '@core';
import { waitingRows, type WaitingIn } from './waitingChats.logic';

const chat = (id: string, more: Partial<ChatSession> = {}): ChatSession =>
  ({ id, realm: 'r1', cwd: '/', startedAt: 1, lastAt: 1, claude: false, state: 'idle', pendingGate: false, origin: null, ...more });
const on = (more: Partial<WaitingIn>): WaitingIn => ({ id: 'c1', handle: 'atlas.0001', sessions: [], gates: [], gatesNewer: false, bots: [], ...more });
const from = (botId: string, uid = 'u1') => ({ botId, uid, realm: 'r1', ref: 'x' });
const rows = (c: WaitingIn[], realm = 'all') => waitingRows(c, realm, { waits: (s) => s.pendingGate || s.state === 'parked', title: (s) => s.id }).map((r) => r.id + ':' + r.sid);

describe('waitingRows', () => {
  it('takes every computer, each chat once, from its row or its request', () => {
    expect(rows([
      on({ sessions: [chat('a', { pendingGate: true }), chat('b')], gates: [{ sid: 'a', realm: 'r1' }, { sid: 'far', realm: 'r1' }] }),
      on({ id: 'c2', sessions: [chat('a', { state: 'parked' })], gates: null }),
      on({ id: 'c3', sessions: null, gates: null }),
    ])).toEqual(['c1:a', 'c1:far', 'c2:a']);
  });
  it('counts a Bot once with its agents', () => {
    const kids = [chat('k1', { pendingGate: true, origin: from('chief') }), chat('k2', { pendingGate: true, origin: from('chief') })];
    const bot = { id: 'chief', uid: 'u1', realm: 'r1', tasks: 2 };
    expect(rows([on({ sessions: kids, bots: [{ ...bot, waits: true }] })])).toEqual([]);
    expect(rows([on({ sessions: kids, bots: [{ ...bot, waits: false, tasks: 0 }] })])).toEqual(['c1:k1']);
    // The Bot was deleted and made again: these agents are not its own.
    expect(rows([on({ sessions: kids, bots: [{ ...bot, uid: 'u2', waits: true, tasks: 0 }] })])).toEqual(['c1:k1', 'c1:k2']);
  });
  it('does not count an unread agent of a waiting Bot a second time', () => {
    const bots = [{ id: 'chief', uid: 'u1', realm: 'r1', waits: true, tasks: 1 }];
    expect(rows([on({ sessions: null, gates: [{ sid: 'k', realm: 'r1' }, { sid: 'own', realm: 'r1' }], bots })])).toEqual(['c1:own']);
  });
  it('leaves out a Bot\'s own request, another realm and what was answered since', () => {
    expect(rows([on({ sessions: [chat('b', { agent: 'bot', pendingGate: true }), chat('x', { realm: 'r2', pendingGate: true })], gates: [{ sid: 'own', realm: 'r1', agent: 'bot' }] })], 'r1')).toEqual([]);
    const old = { sessions: [chat('a', { pendingGate: true }), chat('p', { state: 'parked', pendingGate: true })], gates: [] };
    expect(rows([on({ ...old, gatesNewer: true })])).toEqual(['c1:p']);
    expect(rows([on(old)])).toEqual(['c1:a', 'c1:p']);
  });
});
