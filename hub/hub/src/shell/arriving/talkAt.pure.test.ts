import { describe, expect, it } from 'vitest';
import { sameTalk, talkAt, talkOfTail } from './talkAt.pure';

const KEY = 'c0a715000000000000000001~r1~chief';

describe('talkAt', () => {
  it('reads a Bot and a chat, and nothing else', () => {
    expect(talkAt('/bots', { sel: KEY, tab: 'work' })).toEqual({ kind: 'bot', key: KEY });
    expect(talkAt('/ai/c/c-long', { computer: 'atlas', realm: 'r1' })).toEqual({ kind: 'chat', sid: 'c-long', computer: 'atlas', realm: 'r1', idend: '' });
    for (const [path, search] of [['/bots', {}], ['/bots', { sel: 'half~key' }], ['/ai', {}], ['/ai/new', {}], ['/home', { sel: KEY }]] as const) expect(talkAt(path, search)).toBeNull();
  });

  it('keeps a broken address from throwing', () => {
    expect(talkAt('/ai/c/%E0%A4%A', {})).toMatchObject({ kind: 'chat', sid: '%E0%A4%A' });
  });
});

describe('sameTalk', () => {
  const chat = (tail: string) => talkOfTail(tail);
  it('is the same talk on another tab', () => {
    expect(sameTalk(talkAt('/bots', { sel: KEY }), talkAt('/bots', { sel: KEY, tab: 'files' }))).toBe(true);
  });

  it('never takes a chat of the same id from another realm or computer', () => {
    const here = chat('/c/s1?computer=atlas&realm=r1');
    expect(sameTalk(here, chat('/c/s1?computer=atlas&realm=r2'))).toBe(false);
    expect(sameTalk(here, chat('/c/s1?computer=ember&realm=r1'))).toBe(false);
    expect(sameTalk(here, chat('/c/s2?computer=atlas&realm=r1'))).toBe(false);
  });

  it('lets the end of the id decide between two computers of one name', () => {
    expect(sameTalk(chat('/c/s1?computer=atlas&realm=r1&idend=aaa'), chat('/c/s1?computer=atlas&realm=r1&idend=bbb'))).toBe(false);
    expect(sameTalk(chat('/c/s1?computer=old-name&realm=r1&idend=aaa'), chat('/c/s1?computer=atlas&realm=r1&idend=aaa'))).toBe(true);
  });

  it('is not a talk beside one', () => {
    expect(sameTalk(null, chat('/c/s1?computer=atlas&realm=r1'))).toBe(false);
  });
});
