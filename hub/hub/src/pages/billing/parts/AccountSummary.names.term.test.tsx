// Next renewals in a narrow terminal column: a long server name wraps, and no letter of it is lost at the edge.
import { afterEach, expect, test } from 'bun:test';
import { makeT } from '@kit';
import { Box, FocusRoot } from '../../../term/prim';
import { OverlayHost } from '../../../term/prim/Overlay';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { inventory } from '../inventory';
import strings from '../strings.en.json';
import type { RawSub } from '../types';
import { AccountSummary } from './AccountSummary.term';

let d: TestTerm | null = null;
afterEach(() => { d?.renderer.destroy(); d = null; });

const now = Date.parse('2026-12-29T12:00:00Z');
const NAME = 'Singapore production frontend and application';
const sub = {
  id: 'a1b2c3d4e5f60718293a4b01', state: 'active', server_id: '6612aa0b0c0d0e0f10111213', server_name: 'n12', server_display_name: NAME, auto_renew: true,
  paid_through: '2027-01-12T06:00:00Z',
  terms: { termMonths: 1, nextTermMonths: null, planTerms: [], renewal: { termMonths: 1, billedMonths: 1, freeMonths: 0, discountPercent: 0, listCents: 1000, chargeCents: 1000, savingsCents: 0, effectiveCentsPerMonth: 1000, fallsBackToMonthly: false } },
} as unknown as RawSub;

test.each([34, 36, 37, 38, 39, 44, 60])('%i columns: the whole name', async (width) => {
  const { rows } = inventory([sub], [], [], { servers: [] }, 4250, now);
  d = await drawTest(
    <FocusRoot><OverlayHost><Box width={width}><AccountSummary t={makeT(strings)} now={now} upcoming={rows} /></Box></OverlayHost></FocusRoot>,
    { width, height: 24 },
  );
  expect((await d.settle()).replace(/\s+/g, '')).toContain(NAME.replace(/\s+/g, ''));
});
