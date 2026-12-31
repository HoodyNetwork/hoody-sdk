// The terminal palette with the index of what the pages hold (settings sections and rows, tabs, questions), as the ship
// build makes it (scripts/term/build/plugin.ts): the web's own generator, with the terminal's words for a text. A test run
// has no build step to make the module, so it is given here from the same function.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A setting only the index knows is found, and Enter opens its section | 'a setting' |
// | 2 | A text the terminal words its own way is found by, and shown in, those words | 'own words' |
// | 3 | The web's Security card is no result; the terminal's own sections of it are | 'web only' |
// | 4 | The overview's questions, which the terminal does not draw, are no result | 'overview questions' |
import { afterEach, beforeAll, expect, mock, test } from 'bun:test';
import { SEARCH_INDEX } from '../../../scripts/search-index-gen';
import { termPagesIndex } from '../../../scripts/term/build/plugin';
import { renderPage, type PageSession } from '../../../scripts/term/render';

beforeAll(async () => {
  const DEEP = termPagesIndex();
  await mock.module(SEARCH_INDEX, () => ({ DEEP }));
});

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('overview questions: the terminal does not draw them, so none is a result', async () => {
  const asked = termPagesIndex().filter((e) => e.page === 'home' && e.to.startsWith('#faq-'));
  expect(asked.length).toBeGreaterThan(5);
  for (const q of asked.slice(0, 3)) {
    s?.close();
    // Without its last sign, so that the typed words themselves are not taken for a result.
    const rows = await typed(q.label.slice(0, -1));
    expect(rows.join('\n'), q.label).not.toContain(q.label);
  }
}, 120_000);

/** The palette over Home with `text` typed: its rows, trimmed. */
async function typed(text: string): Promise<string[]> {
  s = await renderPage({ page: 'home', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  expect(await s.settle()).toContain('Command palette');
  await s.keys.type(text);
  const lines = (await s.settle()).split('\n');
  const title = lines.findIndex((l) => l.includes('│ Command palette'));
  const left = lines[title]!.indexOf('│ Command palette');
  const right = lines[title - 1]!.indexOf('┐', left);
  const out: string[] = [];
  for (let i = title; i < lines.length && lines[i]![left] === '│'; i++) out.push(lines[i]!.slice(left + 1, right).replace(/^\s*▌?\s*/, '').trimEnd());
  return out;
}

test('a setting only the index knows is listed with its place, and Enter opens its section', async () => {
  const rows = await typed('backup codes');
  expect(rows.some((r) => /^Backup codes\s+Account · Two-step sign-in$/.test(r)), rows.join('\n')).toBe(true);
  await s!.keys.press('enter');
  const frame = await s!.settle();
  expect(frame).not.toContain('Command palette');
  expect(frame).toContain('── Two-step sign-in');
}, 120_000);

test('own words: the section the terminal calls This device is found and shown as that, never as This browser', async () => {
  const rows = await typed('this device');
  expect(rows.some((r) => /^This device\s+Account$/.test(r)), rows.join('\n')).toBe(true);
  expect(rows.join('\n')).not.toContain('This browser');
}, 120_000);

test('web only: the Security card is no result, the sections the terminal draws for it are', async () => {
  const rows = await typed('security');
  expect(rows.some((r) => /^Security\s+Account$/.test(r)), rows.join('\n')).toBe(false);
  expect(rows.some((r) => /^Security history\s+Account$/.test(r)), rows.join('\n')).toBe(true);
  for (const [text, section] of [['password', /^Password\s+Account$/], ['two-step', /^Two-step sign-in\s+Account$/], ['passcode', /^Passcode lock\s+Account$/]] as const) {
    s?.close();
    const found = await typed(text);
    expect(found.some((r) => section.test(r)), `${text}:\n${found.join('\n')}`).toBe(true);
  }
}, 120_000);
