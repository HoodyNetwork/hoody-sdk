// Vitest: the RAID 0 note on a whole machine for rent. The opened machine says "RAID 0" and that a ticket changes it,
// the rent/reserve checkout's What you get shows "Disk layout: RAID 0"; both have one info tip, reached by a mouse
// resting on it and by the keyboard. In the checkout's list its words follow the disks: the SSD and NVMe sentence
// only when every drive is one, the halved space only for two drives of one group. Its link opens a new support
// ticket (/support?new=1, nothing in the address) with Support's in-memory prefill naming the machine. One drive: no
// note at all.
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderPage, screen, waitFor, within } from '@app/testing';
import { interpolate } from '@kit';
import { listingRules } from '@core';
import know from '../getserver/strings.en.json';
import words from '../lineup/strings.en.json';
import { ADD, MORE } from '../order/order.testing';
import page from '../page';
import { resetPrefillForTests, takePrefill } from '../../support/links';
import billingStrings from '../strings.en.json';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const about = 'About RAID 0';
const SSD = 'reliable';
const tipOf = (key: keyof typeof strings, kinds?: string) => interpolate(strings[key], kinds ? { kinds } : {});

beforeEach(() => resetPrefillForTests());
afterEach(() => vi.useRealTimers());

/** The machine `sel` opened in the list, once its facts show; the note stands in it, not on the Bare metal card. */
async function inspector(sel: string) {
  const r = await renderPage(page, { path: `/billing?view=servers&sel=${sel}` });
  await screen.findByRole('button', { name: words.getThis }, SLOW);
  return r;
}
const info = `About ${know['must.raid']}`;
const tip = () => screen.queryByRole('dialog', { name: info });

describe('RAID 0 in the opened machine', () => {
  it('two NVMe drives: RAID 0 and that a ticket changes it, with an info button, and nothing open by default', async () => {
    await inspector('l01');
    const said = screen.getByText(know['must.raid.text'], { exact: false });
    expect(said.textContent).toContain(strings['raid.zero']);
    const b = within(said).getByRole('button', { name: info });
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(tip()).toBeNull();
    expect(screen.queryByText(SSD, { exact: false })).toBeNull();
  });

  it('a mouse resting on it opens the tip: what RAID 0 is, with the way to a ticket', async () => {
    await inspector('l01');
    vi.useFakeTimers();
    const b = screen.getByRole('button', { name: info });
    fireEvent.pointerOver(b, { pointerType: 'mouse' });
    fireEvent.pointerEnter(b, { pointerType: 'mouse' });
    act(() => void vi.advanceTimersByTime(450));
    const d = tip();
    expect(d).not.toBeNull();
    expect(within(d as HTMLElement).getByText(know['must.raid.tip'])).toBeTruthy();
    expect(within(d as HTMLElement).getByRole('link', { name: strings['raid.ask'] })).toBeTruthy();
  });

  it('the keyboard reaches it: focus the button, Enter opens the tip, its text describes the button', async () => {
    await inspector('l01');
    const user = userEvent.setup();
    const b = screen.getByRole('button', { name: info });
    b.focus();
    await user.keyboard('{Enter}');
    const d = await screen.findByRole('dialog', { name: info });
    expect(within(d).getByText(know['must.raid.tip'])).toBeTruthy();
    const described = b.getAttribute('aria-describedby');
    expect(described && document.getElementById(described)?.textContent).toBe(know['must.raid.tip']);
  });

  it('NVMe beside HDD: the same tip', async () => {
    await inspector('l03');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: info }));
    const d = await screen.findByRole('dialog', { name: info });
    expect(within(d).getByText(know['must.raid.tip'])).toBeTruthy();
    expect(within(d).queryByText(SSD, { exact: false })).toBeNull();
  });

  it('one drive: no note and no tip', async () => {
    await inspector('l02');
    expect(screen.queryByText(know['must.raid.text'], { exact: false })).toBeNull();
    expect(screen.queryByRole('button', { name: info })).toBeNull();
  });

  it('the link opens a new ticket with nothing in the address, prefilled with the machine it is about', async () => {
    const r = await inspector('l01');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: info }));
    const d = await screen.findByRole('dialog', { name: info });
    await user.click(within(d).getByRole('link', { name: strings['raid.ask'] }));
    await waitFor(() => expect(r.router.state.location.href).toBe('/support?new=1'));
    const p = takePrefill();
    expect(p).toEqual({
      category: 'servers',
      subject: interpolate(strings['raid.ticket.subject'], { server: 'Falkenstein L' }),
      body: interpolate(strings['raid.ticket.body'], { server: 'Falkenstein L', machine: 'AMD Ryzen 9 5950X · 2 × 512 GB NVMe · Falkenstein, Saxony, Germany' }),
    });
    // The offer's own name, literally, in the subject and the first sentence.
    expect(p?.subject).toContain('Falkenstein L');
    expect((p?.body ?? '').split('.')[0]).toContain('Falkenstein L');
  });

  it('Enter on the link prepares the ticket before the new ticket renders (the browser follows a link on key down)', async () => {
    const r = await inspector('l01');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: info }));
    const d = await screen.findByRole('dialog', { name: info });
    const link = within(d).getByRole('link', { name: strings['raid.ask'] });
    let atNavigation: unknown = 'not yet';
    const off = r.router.subscribe('onBeforeNavigate', () => {
      atNavigation = takePrefill();
    });
    link.focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(r.router.state.location.href).toBe('/support?new=1'));
    off();
    expect(atNavigation).toMatchObject({ category: 'servers', subject: interpolate(strings['raid.ticket.subject'], { server: 'Falkenstein L' }) });
  });
});

describe('RAID 0 in the rent and reserve checkout', () => {
  const open = async (kind: 'rent' | 'reserve', item: string) => {
    await renderPage(page, { path: `/billing?checkout=${kind}&item=${item}&days=30` });
    const dialog = await screen.findByRole('dialog', undefined, SLOW);
    // The wallet does not cover these two machines: the main button adds the money.
    await within(dialog).findByRole('button', { name: ADD }, SLOW);
    await userEvent.click(within(dialog).getByRole('button', { name: MORE }));
    return dialog.querySelector<HTMLElement>('[data-disclosure-panel]')!;
  };

  it('What you get carries "Disk layout: RAID 0" right after the disks, with the same tip', async () => {
    const facts = await open('rent', 'l01');
    const labels = [...facts.querySelectorAll('dt')].map((x) => x.textContent);
    const at = labels.indexOf(strings['row.layout']);
    expect(at).toBeGreaterThan(0);
    expect(labels[at - 1]).toBe(listingRules.listingFactWords['fact.disks']);
    const user = userEvent.setup();
    await user.click(within(facts).getByRole('button', { name: about }));
    const d = await screen.findByRole('dialog', { name: about });
    expect(within(d).getByText(tipOf('raid.tip.solid.pair', 'NVMe'))).toBeTruthy();
  });

  it('a pre-order says it too, and its ticket names the offer', async () => {
    const facts = await open('reserve', 'o01');
    const user = userEvent.setup();
    await user.click(within(facts).getByRole('button', { name: about }));
    const d = await screen.findByRole('dialog', { name: about });
    await user.click(within(d).getByRole('link', { name: strings['raid.ask'] }));
    await waitFor(() => expect(takePrefill()).toMatchObject({ subject: interpolate(strings['raid.ticket.subject'], { server: 'Frankfurt XL' }) }));
  });
});
