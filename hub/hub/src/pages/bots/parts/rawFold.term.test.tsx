// A runtime row's raw line sits in a kit fold: "▸ Advanced details" is a control the keyboard reaches, and Enter shows
// the line under it. It was a bare details element, which the terminal cannot draw as a fold.
import { expect, test } from 'bun:test';
import { drawTest } from '../../../term/prim/testing';
import { Box, FocusRoot } from '../../../term/prim';
import type { LogRow } from '../data';
import { LogItem } from './ActivityTab';

const row: LogRow = { seq: 1, kind: 'error', text: 'The model refused', at: '2026-11-06T10:00:00Z', raw: '[error] refused at step 3' } as never;
/** The drawn words as one line. After a test that drew a whole page its styles stay loaded: the row then has its line at the left
 *  and wraps two columns earlier, so a sentence breaks at another word. */
const sentence = (f: string): string => f.replace(/[\s│]+/g, ' ');

test('a raw line is behind "Advanced details": closed it is one row, Enter opens it and shows the line', async () => {
  const t = await drawTest(<FocusRoot><Box dir="column" width={70}><ol><LogItem row={row} /></ol></Box></FocusRoot>, { width: 74, height: 8 });
  let f = await t.settle();
  expect(f).toContain('▸ Advanced details');
  expect(f).not.toContain('refused at step 3');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(f).toContain('▾ Advanced details');
  expect(f).toContain('[error] refused at step 3');
  t.renderer.destroy();
});

test('an error too long for its row: its last words are reached under "Advanced details"', async () => {
  const text = `${'The agent could not start the session on this computer. '.repeat(9)}Turn Claude Code on.`;
  const t = await drawTest(<FocusRoot><Box dir="column" width={70}><ol><LogItem row={{ ...row, text, raw: null } as never} /></ol></Box></FocusRoot>, { width: 74, height: 24 });
  let f = await t.settle();
  expect(f).toContain('▸ Advanced details');
  expect(sentence(f)).not.toContain('Turn Claude Code on.');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(sentence(f), f).toContain('Turn Claude Code on.');
  t.renderer.destroy();
});
