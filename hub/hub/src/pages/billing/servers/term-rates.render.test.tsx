// Vitest: the listing inspector's "Your order" term list shows, at the end of each term's row, its price per month and,
// on a longer term that costs less per day, the saving as a calm positive tag. The radio keeps its first-payment label
// and names the per-month price and the saving with it. Sample l01: $69 for 30 days, $189 for 90 days, $690 for 365.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from '../page';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };

async function terms(sel: string) {
  await renderPage(page, { path: `/billing?view=servers&sel=${sel}` });
  return screen.findByRole('radiogroup', { name: strings['detail.terms'] }, SLOW);
}

/** The card of the radio whose label starts with `label`: its per-month line and saving flag, or null when it has none. */
function row(group: HTMLElement, label: string) {
  const radio = within(group).getAllByRole('radio').find((r) => (r.closest('label')?.textContent ?? '').startsWith(label));
  expect(radio, label).toBeDefined();
  const lab = radio!.closest('label') as HTMLElement;
  const line = lab.querySelector('[class*="line"]')?.textContent ?? null;
  const tag = lab.querySelector('[class*="pill"]')?.textContent ?? null;
  return { lab, line, tag };
}

describe('Your order: price per month and the saving on each term', () => {
  it('l01: $69 for 30 days said once, $63 / month and Save 8% on 90 days, $56.71 / month and Save 17% on 365 days', async () => {
    const group = await terms('l01');
    const r30 = row(group, '$69 for 30 days');
    const r90 = row(group, '$189 for 90 days');
    const r365 = row(group, '$690 for 365 days');
    // 30 days at $69 are the month at $69: the same amount is not said twice.
    expect(r30.lab.textContent).toMatch(/^\$69 for 30 days/);
    expect(r30.line).toBeNull();
    expect(r30.tag).toBeNull();
    expect(r90.line).toBe('$63 / month');
    expect(r90.tag).toBe('Save 8%');
    expect(r365.line).toBe('$56.71 / month');
    expect(r365.tag).toBe('Save 17%');
    // Read with the option: the radio's label holds the first payment, the saving and the price per month.
    expect(r90.lab.textContent).toBe('$189 for 90 days$63 / monthSave 8%');
  });

  it('a setup fee is not part of a month: o01 ($149 + $29 setup for 30 days, $419 for 90) shows $149 and $139.67 / month, Save 6%', async () => {
    const group = await terms('o01');
    expect(row(group, '$178 for 30 days').line).toBe('$149 / month');
    const r90 = row(group, '$419 for 90 days');
    expect(r90.line).toBe('$139.67 / month');
    expect(r90.tag).toBe('Save 6%');
  });

  it('a single term shows its price per month and no tag', async () => {
    const group = await terms('o03');
    const only = row(group, '$83 for 30 days');
    expect(only.line).toBe('$64 / month');
    expect(only.tag).toBeNull();
  });
});
