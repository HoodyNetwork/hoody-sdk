// Where a message came from (cameFrom.ts, parts/MessageFrom): the door the agent recorded, the group's name by the Bot's list of chat
// apps, and at an answer the doors of the messages it answers. Nothing is said that the agent did not write.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { answersOf, cameFrom, chatPlace } from './cameFrom';
import { logOf, type Channel, type LogRow } from './data';
import { LogItem } from './parts/ActivityTab';

const user = (seq: number, sender: object | undefined, id = `m${seq}`) => ({ seq, role: 'user', text: `ask ${seq}`, at: '2026-12-30T10:00:00Z', message_id: id, ...(sender ? { sender } : {}) });
const bot = (seq: number, ids?: string[]) => ({ seq, role: 'bot', text: `answer ${seq}`, at: '2026-12-30T10:01:00Z', ...(ids ? { message_ids: ids } : {}) });
const rows = (...items: object[]): LogRow[] => logOf({ items }).rows;
const telegram = (chat: string, who = 'Ana') => ({ via: 'telegram', who, ref: { channel: 'c1', chat } });
const channels = [{ id: 'c1', kind: 'telegram', chatRows: [{ id: 'x', platformChat: '-100', kind: 'group', title: 'Team' }, { id: 'y', platformChat: '7', kind: 'dm', title: 'Ana' }] }] as unknown as Channel[];

describe('where a message came from', () => {
  it('written in the Hub: nothing', () => {
    expect(cameFrom(rows(user(1, undefined))[0]!)).toBeNull();
    expect(cameFrom(rows(user(1, { via: '', who: '' }))[0]!)).toBeNull();
  });

  it('a group by its name, a private chat, and neither for a chat the list does not hold', () => {
    const at = (chat: string) => chatPlace(cameFrom(rows(user(1, telegram(chat)))[0]!)!, channels);
    expect(at('-100')).toEqual({ kind: 'group', name: 'Team' });
    expect(at('7')).toEqual({ kind: 'dm', name: 'Ana' });
    expect(at('-999')).toBeNull();
    expect(chatPlace(cameFrom(rows(user(1, telegram('-100')))[0]!)!, undefined)).toBeNull();
  });

  it.each([
    ['telegram', 'Ana', 'Ana wrote this in Telegram', true],
    ['slack', '', 'Someone wrote this in Slack', true],
    ['tui', '', 'You wrote this in the terminal', true],
    ['openai', 'key:site', 'A program sent this with the key “site”', true],
    ['mcp', '', 'A program sent this with an API key', true],
    ['voice', '', 'You said this', false],
    ['twilio', '', 'Said in a phone call', false],
    ['pager', 'Ana', 'This came through “pager”', false],
  ])('%s, from "%s": %s', (via, who, says, sign) => {
    const { container } = render(<ul><LogItem row={rows(user(1, { via, who }))[0]!} /></ul>);
    expect(screen.getByRole('button', { name: says })).toBeTruthy();
    expect(container.querySelectorAll('[data-from] svg')).toHaveLength(sign ? 1 : 0);
  });

  it('a press on the sign shows its words, for a finger and the keyboard', () => {
    render(<ul><LogItem row={rows(user(1, telegram('7')))[0]!} /></ul>);
    const sign = screen.getByRole('button', { name: 'Ana wrote this in Telegram' });
    sign.focus();
    expect(document.activeElement).toBe(sign);
    fireEvent.click(sign);
    expect(screen.getByRole('dialog').textContent).toContain('Ana wrote this in Telegram');
  });
});

describe('what an answer answers', () => {
  it('the door of its message; each door once; two doors both', () => {
    const got = answersOf(rows(user(1, telegram('-100')), user(2, telegram('-100', 'Ben')), bot(3, ['m1', 'm2']), user(4, { via: 'slack', who: 'Eve' }), bot(5, ['m1', 'm4'])));
    expect(got.get(3)?.from.map((f) => f.door)).toEqual(['telegram']);
    expect(got.get(5)?.from.map((f) => f.door)).toEqual(['telegram', 'slack']);
  });

  it('nothing for a message from the Hub, for one that is not loaded, and for a reply that names none', () => {
    const got = answersOf(rows(user(1, undefined), bot(2, ['m1']), bot(3, ['gone']), user(4, telegram('7')), bot(5)));
    expect([...got.keys()]).toEqual([]);
  });

  it('is said at the answer', () => {
    const all = rows(user(1, telegram('7')), bot(2, ['m1']));
    render(<ul><LogItem row={all[1]!} answers={answersOf(all).get(2)} /></ul>);
    expect(screen.getByRole('button', { name: 'Answers a message from: Telegram' })).toBeTruthy();
  });
});
