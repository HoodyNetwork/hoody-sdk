// The Home Email card in a terminal: at 80 columns the card is 38 wide, and its actions (Write an email, New throwaway
// address) do not fit side by side. The one that does not fit goes to its own line, as on the web (flex-wrap): nothing
// is drawn past the card's box. In a terminal the card starts put away (parts/terminalCards.ts): here every card is out.
import { afterEach, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { faultsOf } from '../../term/prim/testing';
import { showEveryCard } from './allCards.testing';

const strings = JSON.parse(readFileSync(path.resolve(import.meta.dir, '../mail/strings.en.json'), 'utf8')) as Record<string, string>;

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

test('Home at 80 columns: the Email card draws both actions inside the card', async () => {
  // Tall enough that the Email card is on screen (its place in Home's grid is below the first screen).
  s = await renderPage({ page: 'home', fx: 'many', cols: 80, rows: 120, afterBoot: showEveryCard });
  await s.settle();
  expect(s.failures).toEqual([]);
  const faults = faultsOf({ renderer: s.renderer as unknown as { root: unknown } }, { width: 80, height: 120 }).filter((f) => f.path.includes('MailWidget'));
  expect(faults.map((f) => `${f.kind} ${f.path} ${f.detail}`)).toEqual([]);
  const rows = s.frame.split('\n');
  const write = rows.findIndex((l) => l.includes(strings['widget.compose']!));
  const throwaway = rows.findIndex((l) => l.includes(strings['widget.throwaway']!));
  expect(write).toBeGreaterThan(-1);
  expect(throwaway).toBeGreaterThan(-1);
  // Its own line, right under the first (no blank row between wrapped lines).
  expect(throwaway).toBe(write + 1);
}, 180_000);
