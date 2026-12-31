// Vitest: the line a schedule writes into a chat is never shown raw: not in the chat, its title, a copy or an export. The same line
// from a person stays as typed.
import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chatTitle } from '../ask.pure';
import { ownMessages } from '../chat/before/own';
import { formatTime } from '../format';
import { storedSenders } from './exportMessages';
import { SentText } from './SentMessage';
import { sentCopy, sentLine } from './SentMessage.pure';
import { timerHref, timerMessage, timerSaid } from './timerMessage';

const LINE = '[timer hourly-date 1557e72b8bd0 20261230T1600Z]';
const AT = Date.UTC(2026, 11, 30, 16);
const DELIVERED = `[Message from the system, sent 2026-12-30T16:00:04Z]\n${LINE}`;
const TYPED = `[Message from the user, sent 2026-12-30T16:00:04Z]\n${LINE}`;
const NOW = new Date(AT + 60_000);

beforeEach(() => { vi.useFakeTimers({ now: NOW, toFake: ['Date'] }); });
afterEach(() => { vi.useRealTimers(); });

describe('a schedule’s message', () => {
  it('is read only when it is the whole message and its time is one', () => {
    expect(timerMessage(` ${LINE}\n`)).toEqual({ name: 'hourly-date', at: AT });
    for (const other of [`${LINE} what is this?`, `Look: ${LINE}`, '[timer x 12 20261331T1600Z]', '[timer x 12]', '']) {
      expect(timerMessage(other)).toBeNull();
      expect(timerSaid(other, 'system')).toBe(other);
    }
  });
  it('in words everywhere', () => {
    const time = formatTime(AT);
    const said = `Started by the schedule hourly-date, ${time}`;
    expect(sentCopy(LINE, [], 'system')).toBe(said);
    expect(sentLine(LINE, [], 'system')).toBe(said);
    expect(storedSenders()(DELIVERED)).toMatchObject([{ who: 'system', text: said }]);
    expect(chatTitle(null, DELIVERED)).toBe(`Schedule hourly-date, ${time}`);
    expect(chatTitle('My name', DELIVERED)).toBe('My name');
    expect(ownMessages(DELIVERED)).toEqual([]);
  });
  it('from a person stays as typed', () => {
    for (const sender of [undefined, 'you', 'viaBot', 'bot', 'chat'] as const) expect(sentCopy(LINE, [], sender)).toBe(LINE);
    expect(sentLine(LINE)).toBe(LINE);
    expect(chatTitle(null, LINE)).toBe(LINE);
    expect(chatTitle(null, TYPED)).toBe(LINE);
    expect(storedSenders()(TYPED)).toMatchObject([{ who: 'person', text: LINE }]);
    render(<SentText text={LINE} />);
    expect(screen.getByText(LINE)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
  it('another day has its date', () => {
    vi.setSystemTime(AT + 3 * 86_400_000);
    expect(timerSaid(LINE, 'system')).toMatch(/Dec 30/);
  });
  it('names the schedule as a link to it', () => {
    render(<SentText text={LINE} sender="system" />);
    expect(screen.getByRole('link', { name: 'hourly-date' }).getAttribute('href')).toContain(timerHref('hourly-date'));
    expect(document.body.textContent).not.toContain('1557e72b8bd0');
  });
});
