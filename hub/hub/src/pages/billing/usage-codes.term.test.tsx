// AI usage and the account's codes stand on Wallet & usage in the terminal: the same first sentences as on the web, and no
// Codes section where the API knows no codes.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import codeWords from './codes/strings.en.json';
import words from './usage/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const wallet = async (fx: string): Promise<string> => {
  s = await renderPage({ page: 'billing', path: '/billing?view=wallet', cols: 140, rows: 200, fx });
  return s.settle();
};

test('AI usage says first what is used up, when it drops back, and the way that costs nothing', async () => {
  // many (fixtures.ts usage): Calm Falcon has used up its chat allowance, and no other allowance is used up.
  const text = await wallet('many');
  expect(text).toContain(words.full.replace('{{server}}', 'Calm Falcon').replace('{{lane}}', words['lane.chat']));
  expect(text).toContain('It drops back about ');
  expect(text).toContain(words.own);
  expect(text).not.toContain(codeWords.none);
}, 180_000);

test('Codes says what the usable code lowers and what became of the others', async () => {
  const text = await wallet('codes');
  expect(text).toContain('Your code NEXT-7KQ4-M9XR takes 30% off Plus and Pro.');
  expect(text).toContain('Used on Oct 14, 2026');
  expect(text).not.toContain(words.empty);
}, 180_000);

test('without a code it says so', async () => {
  expect(await wallet('codes-none')).toContain(codeWords.none);
}, 180_000);
