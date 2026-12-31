// An InfoTip in a table cut its words instead of wrapping: its box was one line high, because the table's OneLine
// (TableClip) reached the tip's Text through React context. A layer now ends the OneLine at its panel (prim/Overlay.ts).
// This drives the real AI > Agents page at 120x24 and reads the drawn tip of the Tools column.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import agentStrings from './agents/strings.en.json';

const TIP = `About ${agentStrings['col.tools']}`;

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

const focused = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; const n = focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })); return n ? { role: n.role, name: n.name } : null; };

test('AI agents at 120x24: the tip of the Tools column wraps inside its box, every word shown', async () => {
  s = await renderPage({ page: 'ai', cols: 120, rows: 24 });
  await s.settle();
  for (let i = 0; i < 160 && !(focused()?.role === 'link' && focused()?.name === 'Agent roles'); i++) await s.keys.press('tab');
  expect(focused()?.name).toBe('Agent roles');
  await s.keys.press('enter');
  await s.settle();
  for (let i = 0; i < 100 && focused()?.name !== TIP; i++) await s.keys.press('tab');
  expect(focused()?.name).toBe(TIP);
  await new Promise((r) => setTimeout(r, 100));
  await s.settle();
  const lines = s.frame.split('\n');
  const top = lines.findIndex((l) => l.includes(TIP));
  expect(top).toBeGreaterThanOrEqual(0);
  // The box from its top edge to its bottom edge, in the tip's columns.
  const left = lines[top]!.indexOf('┌');
  const bottom = lines.findIndex((l, i) => i > top && l[left] === '└');
  expect(bottom).toBeGreaterThan(top);
  const inside = lines.slice(top + 1, bottom).map((l) => l.slice(left + 1, l.indexOf('│', left + 1)).trim()).join(' ');
  expect(inside).toBe(agentStrings['col.toolsTip']);
  // Every line of the box stays inside the screen.
  for (const l of lines.slice(top, bottom + 1)) expect(l.trimEnd().length).toBeLessThanOrEqual(120);
  expect(s.failures).toEqual([]);
}, 240_000);
