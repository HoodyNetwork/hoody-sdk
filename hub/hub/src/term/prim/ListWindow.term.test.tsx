// Checks the visible list window and its cursor.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from './testing';
import { Box, Text, useKeys, FocusRoot } from './index';
import { ScrollThumb, useListWindow } from './ListWindow';

function Log({ n }: { n: number }) {
  const [cursor, setCursor] = useState(0);
  const heights = useState(() => Array.from({ length: n }, () => 1))[0];
  const w = useListWindow({ heights, cursor, view: 5 });
  useKeys((k) => {
    if (k.name === 'down') { setCursor((c) => Math.min(n - 1, c + 1)); return true; }
    if (k.name === 'pagedown') { w.scroll(5); return true; }
    return false;
  });
  const rows = [];
  for (let i = w.from; i < w.to; i++) rows.push(<Text key={i}>{`${i === cursor ? '>' : ' '} line ${i}`}</Text>);
  return <Box dir="row" height={5}><Box dir="column" grow={1}>{rows}</Box><ScrollThumb bar={w.bar} view={w.view} /></Box>;
}

/** A list whose height changes under it (a button above it that comes or goes), with the cursor on line 20. */
function Tall() {
  const [view, setView] = useState(5);
  const heights = useState(() => Array.from({ length: 50 }, () => 1))[0];
  const w = useListWindow({ heights, cursor: 20, view });
  useKeys((k) => {
    if (k.name === 't') { setView(6); return true; }
    if (k.name === 's') { setView(3); return true; }
    if (k.name === 'u') { w.scroll(-50); return true; }
    return false;
  });
  const rows = [];
  for (let i = w.from; i < w.to; i++) rows.push(<Text key={i}>{`${i === 20 ? '>' : ' '} line ${i} `}</Text>);
  return <Box dir="column" height={view}>{rows}</Box>;
}

test('a window that gets taller stays where it was scrolled to; one that gets shorter keeps a cursor that was in view', async () => {
  const t = await drawTest(<FocusRoot><Tall /></FocusRoot>, { width: 30, height: 6 });
  expect(await t.settle()).toContain('> line 20');
  t.mockInput.pressKey('s');
  expect(await t.settle()).toContain('> line 20');
  t.mockInput.pressKey('u');
  expect(await t.settle()).toContain('line 0 ');
  t.mockInput.pressKey('t');
  const f = await t.settle();
  expect(f).toContain('line 0 ');
  expect(f).toContain('line 5 ');
  expect(f).not.toContain('line 20');
  t.renderer.destroy();
});

test('useListWindow: only the lines in view are drawn; the cursor stays in view; the wheel moves the view alone', async () => {
  const t = await drawTest(<FocusRoot><Log n={5000} /></FocusRoot>, { width: 30, height: 5 });
  let f = await t.settle();
  expect(f).toContain('> line 0');
  expect(f).not.toContain('line 5');
  for (let i = 0; i < 7; i++) t.mockInput.pressArrow('down');
  f = await t.settle();
  expect(f).toContain('> line 7');
  expect(f).not.toContain('line 2 ');
  t.mockInput.pressKey('\x1b[6~');
  f = await t.settle();
  expect(f).not.toContain('> line 7');
  expect(f).toContain('line 8');
  expect(f).toMatch(/█/);
  t.renderer.destroy();
});
