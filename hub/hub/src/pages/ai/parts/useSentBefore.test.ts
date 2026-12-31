import { expect, it } from 'vitest';
import { sentRows } from './useSentBefore';

const chat = (key: string, at: number, first: string, more: Record<string, unknown> = {}) => ({ key, title: `Chat ${key}`, first, at, ...more });

it('shows the first line of a chat before it is read, and its whole messages after', () => {
  const chats = [chat('a', 20, 'Read this project and…'), chat('b', 10, 'Run the tests')];
  expect(sentRows(chats, new Map()).map((r) => [r.text, r.cut])).toEqual([['Read this project and…', true], ['Run the tests', true]]);
  const read = new Map([['a', { at: 20, sent: [{ text: 'Read this project and explain it.', files: [] }, { text: 'Now shorter', files: ['plan.png'] }] }]]);
  expect(sentRows(chats, read).map((r) => [r.text, r.where, r.files])).toEqual([
    ['Now shorter', 'Chat a', ['plan.png']], ['Read this project and explain it.', 'Chat a', undefined], ['Run the tests', 'Chat b', undefined],
  ]);
});

it('leaves out the chats a Bot opened, also a Bot that cannot be named', () => {
  const chats = [chat('a', 3, 'mine'), chat('b', 2, 'of Scout', { bot: 'Scout' }), chat('c', 1, 'of a Bot', { bot: '' })];
  expect(sentRows(chats, new Map()).map((r) => r.text)).toEqual(['mine']);
});

it('loses the messages of a chat that is gone from the list', () => {
  const read = new Map([['a', { at: 1, sent: [{ text: 'gone', files: [] }] }]]);
  expect(sentRows([], read)).toEqual([]);
});
