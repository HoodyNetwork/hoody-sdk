import { scriptedSource } from '@kit/agent/scriptedSource.fixture';
import * as C from './conv';
import { savedOf } from './saved';
import { blocksOf } from './source';
import strings from './strings.en.json';

export const senders = [
  ['the user', 'You'], ['the user, via your Bot', 'through Chief'], ['your Bot', 'Chief'],
  ['another session', 'Another chat'], ['the system', 'Hoody'],
] as const;

export const time = '2026-12-28T13:34:18Z';
export const envelope = (who: string, working = false) =>
  '[Message from ' + who + (working ? ' while you were working' : '') + ', sent ' + time +
  (working ? ' — it may change or replace what you are doing' : '') + ']\n';
export const almost = envelope('your Bot', true).replace(' — ', ' - ') + 'Almost';
export const batch = envelope('your Bot') + 'First request\n\n' + envelope('the system', true) + 'Second request';
export const failures = [
  ['quota_wait_too_long', strings['ask.rateLimited']], ['unlisted-code', strings['ask.o.failed']],
] as const;

/** Every way a finished answer can end, and whether it has words of its own to copy. Each one carries its turn's menu. */
export const endings: readonly (readonly [name: string, answer: string, copy: boolean])[] = [
  ['an answer', 'All done.', true], ['words before the code', 'So far\n[response failed: network]', true],
  ['a quoted code', 'See\n[response failed: network]\nabove', true],
  ...['context_overflow', 'quota_wait_too_long', 'hoody_budget_exceeded', 'unlisted-code'].map(code => ['only ' + code, '[response failed: ' + code + ']', false] as const),
  ['only an interruption', '[response interrupted: stopped]', false],
];

export function conversation(prompt: string, answer = '', liveCode?: string): C.Conv {
  const h = C.historyFrom({ messages: [
    { role: 'user', blocks: [{ kind: 'text', text: prompt }] },
    { role: 'assistant', blocks: [{ kind: 'text', text: answer }] },
  ], turn_boundaries: [1] }, { idOf: String, at: 0, liveTail: false });
  if (!liveCode) return { ...C.emptyConv('s1'), users: { 0: h.users[0]! }, turns: h.turns };
  const c = C.addTurn(C.addUser(C.emptyConv('s1'), { ...h.users[0]!, key: 'local', turnId: 'T1' }), { user: '0', turnId: 'T1', now: 1 });
  const chunk = C.onTurn(c, { type: 'frame', name: 'stream_chunk', data: {
    turn_id: 'T1', seq: 1, incarnation: 'i1', event: { type: 'event.stream_chunk', data: { text: answer } },
  } });
  return C.onTurn(chunk, { type: 'receipt', body: { turn_id: 'T1', state: 'failed', error_code: liveCode } });
}

export function sourceFor(c: C.Conv) {
  const source = scriptedSource([]);
  const snapshot = { ...source.snapshot(), blocks: blocksOf(C.blocks(c, 2)), meta: {
    computer: 'atlas', realm: 'global', status: 'idle' as const, botName: 'Chief',
  } };
  return Object.assign(source, { snapshot: () => snapshot });
}

/** Two saved failures after a recovered turn, then another failure whose saved id is missing. */
export function failuresAfterRecovery(): C.Conv {
  const words = ['Recovered request', 'Check files', 'Check folders', 'Check again', 'Last request'];
  const marker = '[response failed: quota_wait_too_long]';
  const c = { ...C.emptyConv('s1'), memory: true };
  words.forEach((text, i) => {
    const one = conversation(text, marker, 'quota_wait_too_long');
    const id = String(i), turnId = 'T' + id;
    c.users[id] = { ...one.users[0]!, id, turnId };
    const turn = one.turns[0]!;
    c.turns.push({ ...turn, users: [id], s: { ...turn.s, turnId }, ...(i === 0 ? { recovered: true as const } : {}) });
  });
  const saved = savedOf({
    session_id: 's1', after_turn: 0, turns_total: 5, turns_returned: 5, turn_boundaries: [1, 3, 5, 7, 9],
    messages: words.flatMap(text => [
      { role: 'user' as const, blocks: [{ kind: 'text', text }] },
      { role: 'assistant' as const, blocks: [{ kind: 'text', text: marker }] },
    ]),
  }, 0, new Set(), ['T0', 'T1', 'T2', '', 'T4']);
  return { ...c, saved };
}
