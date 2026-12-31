// Computers detail, the line under the name: its items are joined by " · " and the line starts at its box. The web
// draws the dot with ::before and clips a line's first one; before parts/HeadLine.term.tsx the terminal drew no dot
// ("Singapore   Home base") and started the line two cells early (layoutcheck: cut span.headLine).
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { layoutFaults } from '../../term/prim/layoutcheck';
import { headLine } from './headLine.testing';

let close: (() => void) | null = null;
afterEach(() => { close?.(); close = null; });

test('detail header line: dots between server, project and realm, In use beside the state; nothing cut', async () => {
  const s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 120, rows: 40 });
  close = () => s.close();
  const frame = await s.settle();
  // "In use" (the current computer) sits beside the state on the name line; the subtitle line joins the ID, server, city,
  // project (after its sign) and realm with " · ", and begins with the ID: no dot before its first item.
  expect(frame).toMatch(/atlas +● Running +In use/);
  expect(headLine(frame, 'Personal')).toStartWith('Computer ID c0a7…00a1 [copy] · SG Swift Otter · Singapore · ▪ Home base · █ Personal');
  const cut = layoutFaults(s.renderer.root as never, { cols: 120, rows: 40 }).filter((f) => f.path.includes('DetailHeader'));
  expect(cut).toEqual([]);
}, 120_000);
