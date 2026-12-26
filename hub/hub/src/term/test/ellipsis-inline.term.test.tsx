// A one-line ellipsis box with inline children (a table cell's stacked lines, CellLines:
// `<span class="line"><bdi>…</bdi></span>`, `.line { display: block; overflow: hidden; text-overflow: ellipsis;
// white-space: nowrap }`). CSS lays the inline children out as ONE line box and cuts it at its end with "…". The compat
// runtime made each inline child an item of the column box, which then wrapped by word and was never cut.
// The class under test is the kit's own (Notifications' title no longer cuts: its words wrap whole), so the test
// reads a rule the app still ships; a class name the module lacks would be `undefined` and prove nothing.
//
// | # | Web behaviour | Test |
// |---|---|---|
// | 1 | Inline child in an ellipsis box: one line, cut at its end with one "…" | 'inline child' |
// | 2 | Text and inline children together: still one line, words apart as written | 'mixed run' |
// | 3 | Two classes (unread title: ellipsis + bold) behave the same | 'unread title' |
// | 4 | Words that fit are not cut | 'fits' |
// | 5 | A block child inside the box still starts its own line | 'block child' |
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest } from '../prim/testing';
import { Box, FocusRoot } from '../prim';
import { setStyleTable } from '../jsx/style';
import { installStyleTable } from '../../../scripts/term/style-table';
import cells from '../../kit/data/cells.module.css';
import mr from '../../kit/data/MessageRows.module.css';

beforeAll(() => installStyleTable(120), 60_000); // a cold start builds the whole table
afterAll(() => setStyleTable(null));

async function frame(node: ReactNode, width = 12, height = 4): Promise<string[]> {
  const t = await drawTest(<FocusRoot><Box width={width}>{node}</Box></FocusRoot>, { width: 20, height });
  for (let i = 0; i < 6; i++) await t.renderOnce();
  const rows = t.captureCharFrame().split('\n').map((r) => r.trimEnd());
  t.renderer.destroy();
  return rows;
}
const LONG = 'Your paid server renews soon';

test('the classes under test exist in their modules', () => {
  expect(typeof cells.line).toBe('string');
  expect(typeof mr.unread).toBe('string');
});

test('inline child: one line, cut at its end with one "…"', async () => {
  const rows = await frame(<span className={cells.line}><bdi>{LONG}</bdi></span>);
  expect(rows[0]).toBe('Your paid s…');
  expect(rows[1]).toBe('');
  expect(rows.join('\n')).not.toContain('...');
});

test('mixed run: text and an inline child stay on one line', async () => {
  const rows = await frame(<span className={cells.line}>a <b>{LONG}</b></span>);
  expect(rows[0]).toBe('a Your paid…');
  expect(rows[1]).toBe('');
});

test('unread title: two classes, same one-line cut', async () => {
  const rows = await frame(<span className={`${cells.line} ${mr.unread}`}><bdi>{LONG}</bdi></span>);
  expect(rows[0]).toBe('Your paid s…');
  expect(rows[1]).toBe('');
});

test('fits: no cut', async () => {
  const rows = await frame(<span className={cells.line}><bdi>Short one</bdi></span>);
  expect(rows[0]).toBe('Short one');
});

test('block child: its own line', async () => {
  const rows = await frame(<div className={cells.line}><bdi>Top</bdi><div>Below</div></div>);
  expect(rows[0]).toBe('Top');
  expect(rows[1]).toBe('Below');
});
