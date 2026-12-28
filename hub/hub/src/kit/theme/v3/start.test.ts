// @vitest-environment node
// What opening the Hub leaves undone: it reads and draws our two ready-made documents, which have no tile, so the places
// of the tiles are not made (catalogue.ts CURRENT). The work as a whole is counted in shell/bootCost.test.ts, whose limit
// is too wide to notice this.
import { expect, it, vi } from 'vitest';
import { screenArrangement } from '@kit/layouts/composed/arrangement';
import { fullShell, shellGrid } from '../../../shell/grid/shellGrid';
import { fullShellNav } from '../../../shell/navDoc';
import { CURRENT } from './catalogue';
import { buildFull, buildSimple } from './documents';
import { canonicalText, readProposal, readReadyMade } from './read';

it('reading and drawing the ready-made documents never makes the places of the tiles; a written document does', () => {
  const asked = vi.spyOn(CURRENT, 'blocksByPage', 'get');
  shellGrid(fullShell(), 'desktop', { rail: false, focus: false, pinned: false, askOpen: false });
  fullShellNav();
  screenArrangement(null, 'home', 'main', 'dashboard');
  for (const doc of [buildFull(), buildSimple()]) expect(readReadyMade(canonicalText(doc)).ok).toBe(true);
  expect(asked).not.toHaveBeenCalled();
  expect(readProposal(canonicalText(buildFull())).ok).toBe(true);
  expect(asked).toHaveBeenCalled();
});
