// What waits for an answer at the end of a failed thread (logic unansweredOf): the owner's own words only. What came from a chat
// app, a key or a call is another sender's; given out here, the plan card would send it in the owner's name.
import { describe, expect, it } from 'vitest';
import { unansweredOf, updatedSince, withoutWentAgain } from './logic';

type Row = NonNullable<Parameters<typeof unansweredOf>[0]>[number];
const user = (seq: number, text: string, sender: Row['sender'] = null, files?: readonly unknown[]): Row => ({ seq, kind: 'user', text, sender, ...(files ? { files } : {}) });
const bot = (seq: number): Row => ({ seq, kind: 'bot', text: 'Here you are.' });
const failed = (seq: number): Row => ({ seq, kind: 'error', text: 'limit', errorCode: 'rate_limit' });
const NOTHING = { text: '', files: false, foreign: true };

describe('unansweredOf', () => {
  it.each([
    ['typed here', null],
    ['typed here, with an empty sender', { via: '', who: '' }],
    ['typed in the terminal app', { via: 'tui', who: '' }],
    ['spoken here', { via: 'voice', who: '' }],
  ])('the owner\'s own words, %s, wait to go again', (_n, sender) => {
    expect(unansweredOf([user(1, 'mine', sender, [{}]), failed(2)])).toEqual({ seq: 2, code: 'rate_limit', text: 'mine', files: true, foreign: false, mine: 'mine' });
  });

  // By voice the agent writes no name for the owner, nor for a program that sends a clip: the row's own origin tells them apart.
  it.each([
    ['ws', false], ['realtime', false], ['rest', false],
    ['mcp', true], ['twilio', true], ['unknown', true],
  ] as const)('a message by voice without a name, come in by %s: another sender\'s: %s', (origin, foreign) => {
    const voice = { origin, durationMs: 1200, lang: null, conn: null, utt: null };
    expect(unansweredOf([{ ...user(1, 'said', { via: 'voice', who: '' }), voice }, failed(2)])).toMatchObject({ text: foreign ? '' : 'said', foreign, mine: foreign ? '' : 'said' });
  });

  it.each([
    ['Telegram', { via: 'telegram', who: 'Ana' }],
    ['a chat app that gave no name', { via: 'slack', who: '' }],
    ['a key', { via: 'openai', who: 'key:shop' }],
    ['a program whose key has no name', { via: 'mcp', who: '' }],
    ['a key, spoken', { via: 'voice', who: 'key:shop' }],
    ['a phone call', { via: 'twilio', who: '' }],
    ['a door this page does not know', { via: 'pager', who: '' }],
    ['a name with no door', { via: '', who: 'Ana' }],
  ])('%s: no words and no files of theirs, only that they are another sender\'s', (_n, sender) => {
    expect(unansweredOf([user(1, 'theirs', sender, [{}]), failed(2)])).toMatchObject(NOTHING);
  });

  it('the owner\'s message, then another sender\'s: neither goes again, and the owner\'s words are named for the box', () => {
    expect(unansweredOf([user(1, 'mine'), user(2, 'theirs', { via: 'telegram', who: 'Ana' }), failed(3)])).toMatchObject({ ...NOTHING, mine: 'mine' });
    expect(unansweredOf([user(1, 'mine'), bot(2), user(3, 'theirs', { via: 'telegram', who: 'Ana' }), failed(4)])).toMatchObject({ ...NOTHING, mine: '' });
  });

  it('another sender\'s message, then the owner\'s: the owner\'s', () => {
    expect(unansweredOf([user(1, 'theirs', { via: 'telegram', who: 'Ana' }), user(2, 'mine'), failed(3)])).toMatchObject({ text: 'mine', foreign: false });
  });

  it('another sender\'s message that was answered is nobody\'s now', () => {
    expect(unansweredOf([user(1, 'theirs', { via: 'telegram', who: 'Ana' }), bot(2), failed(3)])).toMatchObject({ text: '', foreign: false });
  });
});

describe('updatedSince', () => {
  const refused = (seq: number, errorCode: string): Row => ({ seq, kind: 'error', text: 'no', errorCode });

  it('Claude Code was too old, and the Bot has answered since: that row asks for nothing any more', () => {
    expect(updatedSince([user(1, 'a'), refused(2, 'delegated_version_unsupported'), user(3, 'b'), refused(4, 'step_limit_unavailable'), user(5, 'c'), bot(6)])).toEqual([2, 4]);
  });

  it('not answered since, or another failure: nothing changes', () => {
    expect(updatedSince([bot(1), user(2, 'a'), refused(3, 'delegated_version_unsupported'), user(4, 'b')])).toEqual([]);
    expect(updatedSince([user(1, 'a'), failed(2), user(3, 'b'), refused(4, 'child_lost'), user(5, 'c'), bot(6)])).toEqual([]);
  });
});

// A refused message that went again: the thread keeps the one that counts.
describe('withoutWentAgain', () => {
  const refused = (seq: number, errorCode = 'step_limit_unavailable'): Row => ({ seq, kind: 'error', text: 'no', errorCode });
  const task = (seq: number): Row => ({ seq, kind: 'report', text: 'done' });
  const left = (rows: readonly Row[]) => withoutWentAgain(rows).map((r) => r.seq);

  it.each(['step_limit_unavailable', 'delegated_version_unsupported', 'auth', 'delegated_not_enabled', 'delegated_not_installed'])('%s, and the same words again: the refused pair goes', (code) => {
    expect(left([bot(1), user(2, 'hi'), refused(3, code), user(4, 'hi'), bot(5)])).toEqual([1, 4, 5]);
  });

  it('refused twice: only the last one stays', () => {
    expect(left([user(1, 'hi'), refused(2), user(3, 'hi'), refused(4)])).toEqual([3, 4]);
  });

  it('a task\'s news between the refusal and the words sent again changes nothing', () => {
    expect(left([user(1, 'hi'), refused(2), task(3), user(4, 'hi')])).toEqual([3, 4]);
  });

  it.each<[string, Row[]]>([
    ['nothing went again', [user(1, 'hi'), refused(2)]],
    ['other words came after it', [user(1, 'hi'), refused(2), user(3, 'and now?'), bot(4)]],
    ['a limit, which is not the plan\'s sign-in or version', [user(1, 'hi'), failed(2), user(3, 'hi')]],
    ['a failure without a code', [user(1, 'hi'), { seq: 2, kind: 'error', text: 'no' }, user(3, 'hi')]],
    ['the turn had begun work', [user(1, 'hi'), task(2), refused(3), user(4, 'hi')]],
    ['it carried a file', [user(1, 'hi', null, [{}]), refused(2), user(3, 'hi')]],
    ['another sender wrote the first', [user(1, 'hi', { via: 'telegram', who: 'Ana' }), refused(2), user(3, 'hi')]],
    ['another sender wrote the second', [user(1, 'hi'), refused(2), user(3, 'hi', { via: 'telegram', who: 'Ana' })]],
  ])('all of it stays: %s', (_n, rows) => {
    expect(withoutWentAgain(rows)).toBe(rows);
  });
});
