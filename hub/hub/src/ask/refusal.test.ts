// A turn that xAI refused on the person's Grok sign-in: the chat says the cause and what can be done, whether the error frame or the
// receipt told it. The same names from another provider change nothing, and a 402 of the sign-in is no payment failure of a key.
import { describe, expect, it } from 'vitest';
import words from '../kit/pickers/Grok.strings.en.json';
import { links as aiLinks } from '../pages/ai/links';
import * as C from './conv';
import { ConversationStore } from './conversation';
import { refusalWays } from './refusal';
import { savedOf, transcript, turnIds } from './saved';
import { blocksOf } from './source';
import strings from './strings.en.json';

let seq = 0;
const frame = (type: string, data: unknown) => ({ type: 'frame', name: type.slice(6), data: { seq: ++seq, incarnation: 'i1', turn_id: 'T1', event: { type, data } } }) as never;
const error = (d: object) => frame('event.error', d);
const receipt = (d: object = {}) => ({ type: 'receipt', body: { turn_id: 'T1', state: 'failed', ...d } }) as never;
function turn(...actions: never[]): C.Conv {
  let c = C.addUser(C.emptyConv('s1'), { id: '1', text: 'fix the build', at: 0, key: 'k1', via: 'create', state: 'sending', turnId: null, commandId: null, reason: '' });
  c = C.addTurn(c, { turnId: 'T1', user: '1', now: 1000 });
  c = C.patchUser(c, '1', { state: 'sent', turnId: 'T1' });
  for (const a of actions) c = C.onTurn(c, a, 2000);
  return c;
}
const drawn = (c: C.Conv, switchHref?: string) => blocksOf(C.blocks(c, 3000), switchHref ? { switchHref } : {});
const line = (c: C.Conv, switchHref?: string) => drawn(c, switchHref).find((b) => b.k === 'line' && b.tone === 'bad');
const actions = (c: C.Conv) => { const u = drawn(c).find((b) => b.k === 'user'); return u?.k === 'user' ? u.actions ?? [] : []; };
const xai = (http_status: number) => ({ provider: 'xai', http_status });

describe('a turn refused on the Grok sign-in', () => {
  it('used up, told by the error frame: its words, the usage page and another model for this chat; no Retry', () => {
    const c = turn(error({ code: 'provider', reason: 'used_up', diag: xai(402) }), receipt({ error_code: 'provider' }));
    expect(line(c, '/ai/c/s1?details=model')).toMatchObject({
      text: words['no.used_up'], tone: 'bad',
      ways: [{ label: words['do.usage'], href: 'https://grok.com/?_s=usage' }, { label: words['do.model'], href: '/ai/c/s1?details=model', model: true }],
    });
    expect(line(c)).not.toHaveProperty('credit');
    expect(actions(c)).not.toContain('retry');
  });

  it('the reason counts, not the code beside it: a limit\'s code, or none at all', () => {
    const used = turn(error({ code: 'rate_limit', reason: 'used_up', diag: { ...xai(402), err_code: 'rate_limit' } }), receipt({ error_code: 'rate_limit', error_provider: 'xai', error_reason: 'used_up' }));
    expect(line(used)).toMatchObject({ text: words['no.used_up'] });
    expect(actions(used)).not.toContain('retry');
    const out = turn(error({ reason: 'signed_out', diag: xai(401) }), receipt({ error_provider: 'xai', error_reason: 'signed_out' }));
    expect(line(out)).toMatchObject({ text: words['no.signed_out'], ways: [{ label: words['do.sign'] }] });
  });

  it('told by the receipt alone', () => {
    const c = turn(receipt({ error_code: 'auth', error_provider: 'xai', error_reason: 'signed_out' }));
    expect(line(c)).toMatchObject({ text: words['no.signed_out'], ways: [{ label: words['do.sign'], href: aiLinks.connect('xai') }] });
    // Not the sign-in of a Claude or Google plan.
    expect(line(c)).not.toHaveProperty('signIn');
  });

  it('the receipt\'s reason names it, where the turn had ended on a general code', () => {
    const c = turn(receipt({ error_code: 'provider' }), receipt({ error_code: 'provider', error_provider: 'xai', error_reason: 'no_plan' }));
    expect(line(c)).toMatchObject({ text: words['no.no_plan'] });
  });

  it('xAI did not answer: the same message can go again', () => {
    const c = turn(error({ code: 'provider', reason: 'xai_down', diag: xai(503) }), receipt({ error_code: 'provider' }));
    expect(line(c)).toMatchObject({ text: words['no.xai_down'] });
    expect(line(c)).not.toHaveProperty('ways');
    expect(actions(c)).toContain('retry');
  });

  it('a later error of another kind takes the refusal\'s place', () => {
    const c = turn(error({ code: 'provider', reason: 'used_up', diag: xai(402) }), error({ code: 'context_overflow', diag: xai(400) }), receipt({ error_code: 'context_overflow' }));
    expect(line(c)).toMatchObject({ text: strings['ask.tooLong'] });
  });

  it('a later error that comes after the turn\'s receipt takes the refusal\'s place too', () => {
    const st = new ConversationStore('s1');
    const feed = (n: number, type: string, data: object) => {
      const e = { session_id: 's1', seq: n, incarnation: 'i1', turn_id: 'T1', event: { type, data } };
      if (st.merge({ kind: 'frame', env: e, historical: false } as never)) st.merge({ kind: 'turn', id: 'T1', action: { type: 'frame', name: type.slice(6), data: e, now: 1 } } as never);
    };
    feed(1, 'event.user_echo', { text: 'fix the build' });
    feed(2, 'event.error', { code: 'provider', reason: 'used_up', diag: xai(402) });
    st.merge({ kind: 'receipt', id: 'T1', body: { turn_id: 'T1', state: 'failed' }, now: 1 } as never);
    expect(line(st.view)).toMatchObject({ text: words['no.used_up'] });
    feed(3, 'event.error', { code: 'provider', diag: xai(500) });
    expect(line(st.view)).toMatchObject({ text: strings['ask.o.failed'] });
    expect(line(st.view)).not.toHaveProperty('ways');
  });

  // As the agent answers a chat opened again later (used_up, signed_out): the record ends in a general code, the list of turns has the reason.
  it.each([['rate_limit', 'used_up'], ['auth', 'signed_out']] as const)('a chat opened again: the record says %s, the list of turns says %s', (code, reason) => {
    const body = { session_id: 's1', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [1], turn_boundary_ids: ['turn-1'], messages: [
      { role: 'user', blocks: [{ kind: 'text', text: 'Say hello.' }] }, { role: 'assistant', blocks: [{ kind: 'text', text: `[response failed: ${code}]` }] }] };
    const read = transcript(body, 's1')!;
    const st = new ConversationStore('s1');
    st.view = { ...st.view, saved: savedOf(read, 0, undefined, turnIds(body, read)) };
    expect(line(st.view)).not.toMatchObject({ text: words[`no.${reason}`] });
    const row = { turn_id: 'turn-1', state: 'failed', error_reason: reason };
    expect(st.observeRefusals([{ ...row, error_provider: 'openai' }])).toBe(false);
    expect(st.observeRefusals([{ ...row, error_provider: 'xai' }])).toBe(true);
    expect(st.observeRefusals([{ ...row, error_provider: 'xai' }])).toBe(false);
    expect(line(st.view)).toMatchObject({ text: words[`no.${reason}`], tone: 'bad', turn: 0 });
    expect(line(st.view)).toHaveProperty('ways');
    expect(drawn(st.view).filter((b) => b.k === 'line')).toHaveLength(1);
  });

  // The renewal of the sign-in failed, so no request was made: the agent's code is no_credentials, its reason xai_down.
  it.each([['the receipt alone', []], ['an error frame that names xAI', [error({ code: 'no_credentials', reason: 'xai_down', diag: xai(503) })]],
    ['an error frame without the provider', [error({ code: 'no_credentials', reason: 'xai_down' })]]])('a renewal that failed never says that no key is stored: %s', (_, frames) => {
    const c = turn(...frames, receipt({ error_code: 'no_credentials', error_provider: 'xai', error_reason: 'xai_down' }));
    expect(line(c)).toMatchObject({ text: words['no.xai_down'], tone: 'bad' });
    expect(actions(c)).toContain('retry');
  });

  it('the choice between plan and key could not be read: its words in place of "no model", the place to choose, and the message can go again', () => {
    const d = { code: 'no_credentials', reason: 'choice_unreadable', diag: { provider: 'xai' } };
    const rec = receipt({ error_code: 'no_credentials', error_provider: 'xai', error_reason: 'choice_unreadable' });
    for (const c of [turn(error(d), rec), turn(rec)]) {
      expect(line(c)).toMatchObject({ text: words['no.choice_unreadable'], ways: [{ label: words['do.choose'], href: aiLinks.connect('xai') }] });
      expect(actions(c)).toContain('retry');
    }
  });

  it('a key or a sign-in names the chat\'s own computer; another model does not', () => {
    const on = { id: 'c2', project_id: 'p1' };
    expect(refusalWays('grok_no_plan', '/x', on).map((w) => w.on)).toEqual([undefined, on]);
  });

  it('the same name from another provider, or a name this Hub does not know, keeps today\'s words', () => {
    for (const d of [{ code: 'provider', reason: 'used_up', diag: { provider: 'openai', http_status: 429 } }, { code: 'provider', reason: 'something_new', diag: xai(403) }]) {
      const c = turn(error(d), receipt({ error_code: 'provider' }));
      expect(line(c)).toMatchObject({ text: strings['ask.o.failed'] });
    }
  });
});
