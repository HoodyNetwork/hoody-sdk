// What bare metal is good for: the terminal's points, the comparison on the Servers page, and what the order window leaves
// out. The Bare metal card's own figures are tested with the list of machines (../lineup/rent-list.test.tsx).
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { PLAN_REALMS } from '@core';
import { formatNumber, makeT } from '@kit';
import { sellsInstant, whyStats } from './parts/Detail.pure';
import { listings } from './fixtures';
import { ADD, MORE } from '../order/order.testing';
import page from '../page';
import included from '../parts/included/strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 15_000 };
const SLOW = 30_000;

describe('why bare metal', () => {
  it('the comparison says what only bare metal has: the hardware alone, virtual machines, and its realms', async () => {
    await renderPage(page, { path: '/billing?view=plans' });
    const table = await screen.findByRole('table', { name: /^Compare / }, WAIT);
    const bare = (label: string) => within(within(table).getByRole('row', { name: new RegExp(`^${label}`) })).getAllByRole('cell').at(-1)!;
    expect(bare(included.hardware)).toHaveTextContent(included['hardware.whole']);
    expect(bare(included.vms)).toHaveTextContent(included['vms.bare']);
    expect(bare(included.realms)).toHaveTextContent(formatNumber(PLAN_REALMS.bareMetal));
  }, SLOW);

  it('makes no instant promise for pre-orders or stock without a rental term', () => {
    const stock = listings.filter((l) => l.kind === 'stock');
    const unbuyable = stock.filter((l) => l.terms.length === 0);
    const unavailable = [...unbuyable, ...listings.filter((l) => l.kind === 'offer')];
    expect(unbuyable.length, 'the sample market has stock with no term').toBeGreaterThan(0);
    expect(sellsInstant(unbuyable)).toBe(false);
    expect(sellsInstant(unavailable)).toBe(false);
    expect(sellsInstant(stock)).toBe(true);
  });

  it('keeps the terminal points short and conditional on rentable stock', () => {
    const t = makeT(strings);
    expect(strings['why.computers']).toMatch(/default/);
    const labels = ['why.yours', 'why.computers', 'why.vms', 'why.managed'] as const;
    expect(whyStats(t, false).map((x) => x.label)).toEqual(labels.map((key) => t(key)));
    const all = whyStats(t, true);
    expect(all.map((x) => x.label)).toEqual([...labels, 'why.instant' as const].map((key) => t(key)));
    for (const { label, value } of all) {
      expect(label.split(/\s+/).length).toBeLessThanOrEqual(4);
      expect([label, value].join(' ')).not.toMatch(/unlimited/i);
    }
  });

  it('the checkout leaves them out: its total stays on the first screen of a 120x40 terminal', async () => {
    await renderPage(page, { path: '/billing?checkout=rent&item=l01&days=30' });
    const dialog = await screen.findByRole('dialog', {}, WAIT);
    await within(dialog).findByRole('button', { name: ADD }, { timeout: 20_000 }); // the wallet does not cover this machine
    await userEvent.click(within(dialog).getByRole('button', { name: MORE }));
    const facts = dialog.querySelector<HTMLElement>('[data-disclosure-panel]')!;
    const labels = [...facts.querySelectorAll('dt')].map((d) => d.textContent);
    expect(labels).not.toContain(strings['row.computers']);
    expect(labels).not.toContain(strings['why.vms']);
  }, SLOW);
});
