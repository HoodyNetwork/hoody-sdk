// Vitest: before paying for a market server, the Checkout drawer says everything the listing says: the
// same facts the Market's inspector shows (core's listingRules.listingFacts), disk kind per group and the RAM type
// included, a fact the row left out reading "Not listed". An instant listing (the stock rail) carries the
// "Instant delivery*" promise with its footnote; a pre-order never does. Plans and Free use the Market's
// tier words.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { SAMPLE_FACTS, listingRules } from '@core';
import { listings } from './fixtures';
import { ADD, MORE } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

// The first window of a file loads its parts: 8 s were measured on a test computer, later ones 1 to 2 s.
vi.setConfig({ testTimeout: 60000 });

const W = listingRules.listingFactWords;

const open = async (kind: 'rent' | 'reserve', item: string) => {
  await renderPage(page, { path: `/billing?checkout=${kind}&item=${item}&days=30` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  // The sample's wallet covers none of these machines: once the price is read, the main button adds what is missing.
  await within(dialog).findByRole('button', { name: ADD }, { timeout: 20000 });
  return dialog;
};

const openFacts = async (dialog: HTMLElement) => {
  const trigger = within(dialog).getByRole('button', { name: MORE });
  await userEvent.click(trigger);
  return { trigger, facts: dialog.querySelector<HTMLElement>('[data-disclosure-panel]')! };
};

describe('What you get, in the rent and reserve checkout', () => {
  it('a stock server lists every fact, each disk group with its kind and the RAM type, and the instant promise', async () => {
    const dialog = await open('rent', 'l03');
    const { facts } = await openFacts(dialog);
    for (const label of [W['fact.cpu'], W['fact.cores'], W['fact.ram'], W['fact.ramType'], W['fact.disks'], W['fact.diskTotal'], W['fact.bandwidth'], W['fact.location']]) {
      expect(within(facts).getByText(label), label).toBeInTheDocument();
    }
    // Every server shows the bandwidth of its listing, bare metal included.
    expect(facts).toHaveTextContent(/1\sGbit\/s/);
    expect(within(facts).getByText('2 × 1.92 TB NVMe (PCIe)')).toBeInTheDocument();
    expect(within(facts).getByText('2 × 8 TB HDD (SATA, Toshiba MG08)')).toBeInTheDocument();
    expect(within(facts).getByText('DDR4 ECC')).toBeInTheDocument();
    expect(within(facts).getByText(listingRules.instantPromise.label)).toBeInTheDocument();
    // IPv6 is not part of Hoody: the list has no IPv6 line.
    expect(within(facts).queryByText(/IPv6/i)).toBeNull();
    expect(within(dialog).getByText(listingRules.instantPromise.footnote)).toBeInTheDocument();
  });

  it('a pre-order lists its facts, says "Not listed" for what it leaves out, and never promises instant delivery', async () => {
    const dialog = await open('reserve', 'o01');
    const { facts } = await openFacts(dialog);
    expect(within(facts).getByText('2 × 1.92 TB NVMe (PCIe, Micron 7450)')).toBeInTheDocument();
    expect(within(facts).getAllByText(W['fact.notListed']).length).toBeGreaterThan(0);
    expect(within(dialog).queryByText(listingRules.instantPromise.label)).toBeNull();
    expect(within(dialog).queryByText(listingRules.instantPromise.footnote)).toBeNull();
  });
});

describe('the long list of facts is closed at first, in the frame of the order', () => {
  it.each([['rent', 'l01'], ['reserve', 'o01']] as const)('%s: the fold is the last row of the frame, under what you get and the total, and the consent box stays last', async (kind, item) => {
    const dialog = await open(kind, item);
    const total = within(dialog).getByText(order.today);
    const facts = within(dialog).getByRole('button', { name: MORE });
    expect(facts).toHaveAttribute('aria-expanded', 'false');
    expect(total.compareDocumentPosition(facts) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const frame = dialog.querySelector('[data-window-broad]')!;
    expect(frame.lastElementChild!.contains(facts)).toBe(true);
    expect(frame.contains(total)).toBe(true);
    expect(facts.compareDocumentPosition(within(dialog).getByRole('checkbox', { name: /^I understand/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('the fixture facts are the Market\'s', () => {
  it('each checkout listing says exactly what the Market\'s row of that kind and id says; one the Market lacks says nothing', () => {
    let matched = 0;
    for (const l of listings) {
      const input = SAMPLE_FACTS[`${l.kind === 'rent' ? 'stock' : 'offer'}:${l.id}`];
      if (input) matched += 1;
      expect(l.facts, `${l.kind}:${l.id}`).toEqual(input ? listingRules.listingFacts(input) : []);
    }
    expect(matched).toBeGreaterThanOrEqual(12);
  });
});

describe('Plans and Free in the Market\'s words', () => {
  it('bare metal is a whole machine for you alone; a purchase leaves the free server alone, and nothing says it is kept for ever', () => {
    expect(strings['plans.bareMetalBody']).toBe('A whole machine for you alone');
    expect(strings['free.body']).toMatch(/^Buying or renting doesn't change your free server\./);
    for (const text of Object.values(strings)) expect(text).not.toMatch(/always keep your free server/i);
  });
});
