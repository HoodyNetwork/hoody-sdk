// Vitest: a chat opens again where its reader left it; at its end when they left it there. Rows get heights here (jsdom has none).
import { beforeEach, expect, it } from 'vitest';
import { forgetChatPlaces, noteChatPlace, toChatPlace } from './chatPlace';

const HIGH = 300;
/** A log of rows with these names and heights, `HIGH` px of it in sight. */
function logOf(rows: readonly { key: string; tall: number; words?: string }[]): HTMLElement {
  const log = document.createElement('div');
  log.innerHTML = rows.map((r) => `<section data-chat-row data-turn-key="${r.key}">${r.words ?? `words of ${r.key}`}</section>`).join('');
  const all = rows.reduce((n, r) => n + r.tall, 0);
  Object.defineProperties(log, { clientHeight: { value: HIGH }, scrollHeight: { value: all } });
  log.getBoundingClientRect = () => new DOMRect(0, 50, 600, HIGH);
  let at = 0;
  Array.from(log.children).forEach((el, i) => {
    const start = at;
    at += rows[i]!.tall;
    el.getBoundingClientRect = () => new DOMRect(0, 50 + start - log.scrollTop, 600, rows[i]!.tall);
  });
  return log;
}
const TEN = Array.from({ length: 10 }, (_, i) => ({ key: `r${i}`, tall: 100 }));

beforeEach(forgetChatPlaces);

it('goes back to the row that stood at the top and as far into it, also when rows above it are taller now', () => {
  const log = logOf(TEN);
  log.scrollTop = 430;
  noteChatPlace('a', log);
  const again = logOf(TEN.map((r, i) => (i < 2 ? { ...r, tall: 150 } : r)));
  expect(toChatPlace('a', again)).toEqual({ news: false });
  expect(again.scrollTop).toBe(530);
});

it('left at its end, or never left: nothing is kept, so it opens at its end', () => {
  const log = logOf(TEN);
  log.scrollTop = 430;
  noteChatPlace('a', log);
  log.scrollTop = 700;
  noteChatPlace('a', log);
  expect(toChatPlace('a', logOf(TEN))).toBeNull();
  expect(toChatPlace('b', logOf(TEN))).toBeNull();
});

it('tells of news below: another row, or more in the last one; a time that reads differently is none', () => {
  const log = logOf(TEN);
  log.scrollTop = 200;
  noteChatPlace('a', log);
  expect(toChatPlace('a', logOf([...TEN, { key: 'r10', tall: 100 }]))).toEqual({ news: true });
  expect(toChatPlace('a', logOf([...TEN.slice(0, 9), { key: 'r9', tall: 400, words: `words of r9 ${'and more '.repeat(20)}` }]))).toEqual({ news: true });
});

it('a row that was named anew is found by its number and its words; a row that is gone leaves the log at its end', () => {
  const log = logOf(TEN);
  log.scrollTop = 430;
  noteChatPlace('a', log);
  const saved = logOf(TEN.map((r) => ({ ...r, key: `saved-${r.key}`, words: `words of ${r.key}` })));
  expect(toChatPlace('a', saved)).not.toBeNull();
  expect(saved.scrollTop).toBe(430);
  expect(toChatPlace('a', logOf(TEN.map((r) => ({ ...r, key: `x${r.key}` }))))).toBeNull();
});

it('a log that is not laid out changes nothing that was kept', () => {
  const log = logOf(TEN);
  log.scrollTop = 430;
  noteChatPlace('a', log);
  noteChatPlace('a', document.createElement('div'));
  expect(toChatPlace('a', logOf(TEN))).not.toBeNull();
});
