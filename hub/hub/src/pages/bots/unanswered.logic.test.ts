// What waits for an answer at the end of a failed thread (logic unansweredOf): the owner's own words only. What came from a chat
// app, a key or a call is another sender's; given out here, the plan card would send it in the owner's name.
import { describe, expect, it } from 'vitest';
import { unansweredOf } from './logic';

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
