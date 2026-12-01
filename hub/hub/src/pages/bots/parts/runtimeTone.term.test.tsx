// A runtime row's mark takes its tone in the terminal: a stop's "!" in the warn colour, an error's "✗" in the danger
// colour. The web colours it through the row's CSS; that colour never reaches a terminal glyph, which was drawn in ink.
import { expect, test } from 'bun:test';
import { drawTest } from '../../../term/prim/testing';
import { Box, FocusRoot } from '../../../term/prim';
import { Icon } from '@kit';
import type { LogRow } from '../data';
import { LogItem } from './ActivityTab';

const row = (kind: LogRow['kind']): LogRow => ({ seq: 1, kind, text: 'Answer stopped', at: '2026-11-06T10:00:00Z' } as never);
async function fgOf(node: React.ReactNode, ch: string): Promise<number[]> {
  const t = await drawTest(<FocusRoot><Box dir="column" width={60}>{node}</Box></FocusRoot>, { width: 64, height: 4 });
  await t.settle();
  for (const l of t.captureSpans().lines) for (const sp of l.spans) if (sp.text.includes(ch)) { const fg = sp.fg.toInts().slice(0, 3); t.renderer.destroy(); return fg; }
  t.renderer.destroy();
  throw new Error(`no ${ch}`);
}

test("a stop's mark is drawn in the warn colour, an error's in the danger colour", async () => {
  const warn = await fgOf(<Icon name="warn" tone="warn" />, '!');
  const danger = await fgOf(<Icon name="error" tone="danger" />, '✗');
  expect(await fgOf(<ol><LogItem row={row('stop')} /></ol>, '!')).toEqual(warn);
  expect(await fgOf(<ol><LogItem row={row('error')} /></ol>, '✗')).toEqual(danger);
});
