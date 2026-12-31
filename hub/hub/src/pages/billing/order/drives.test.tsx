// Vitest: nobody pays without the lines about losing data. A machine whose drives can't be read says so and takes no
// payment; once they are known, the RAID line stands above the tick. The other lines (not renewed, no way back) always do.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import type { FactsInput } from '../../../core/listing-facts';
import page from '../page';
import must from '../getserver/strings.en.json';
import { drivesKnown } from './drives.pure';
import strings from './strings.en.json';

const row = (over: Partial<FactsInput>): FactsInput => ({ disks: [], diskSummary: null, isVm: false, ...over }) as FactsInput;
const disk = (count: number | null) => ({ count, gb: 960, type: 'SSD', iface: null, model: null }) as FactsInput['disks'][number];

describe('drivesKnown', () => {
  it('one drive or several, listed or in words, and a virtual machine', () => {
    expect(drivesKnown(row({ disks: [disk(1)] }))).toBe(true);
    expect(drivesKnown(row({ disks: [disk(2)] }))).toBe(true);
    expect(drivesKnown(row({ diskSummary: '480 GB SSD' }))).toBe(true);
    expect(drivesKnown(row({ diskSummary: '2 x 1 TB NVMe' }))).toBe(true);
    expect(drivesKnown(row({ isVm: true }))).toBe(true);
  });
  it('nothing said, a group without a count, or words that name no drive: not known', () => {
    expect(drivesKnown(row({}))).toBe(false);
    expect(drivesKnown(row({ disks: [disk(null)] }))).toBe(false);
    expect(drivesKnown(row({ disks: [disk(2), disk(null)] }))).toBe(false);
    expect(drivesKnown(row({ diskSummary: '1 TB total' }))).toBe(false);
  });
});

const open = async (query: string, fx?: string) => {
  await renderPage(page, { path: `/billing?view=plans&${query}`, ...(fx ? { state: fx } : {}) });
  const dialog = await screen.findByRole('dialog', {}, { timeout: 20000 }); // the first case also loads the page and the window
  const tick = await within(dialog).findByRole('checkbox', { name: /I understand this purchase/ }, { timeout: 20000 });
  return { dialog, tick };
};
const above = (a: HTMLElement, b: HTMLElement) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
const SUB = 'a1b2c3d4e5f60718293a4b01';

describe('the order window', () => {
  it.each([['rent', 'l02'], ['reserve', 'mkt_sin_m']])('%s: drives that can’t be read are said, and the ticked order still can’t be paid', async (kind, item) => {
    const { dialog, tick } = await open(`checkout=${kind}&item=${item}&days=30`, 'drives-unknown');
    expect(within(dialog).getByText(strings['drives.unread'])).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: strings['drives.again'] })).toBeInTheDocument();
    expect(tick).toBeChecked();
    expect(within(dialog).getByText(strings['drives.unread.foot'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: /^Get this machine/ }));
    expect(within(dialog).queryByText(strings['done.paid'])).toBeNull();
    expect(within(dialog).queryByText(/Charging your wallet/)).toBeNull();
    expect(tick).toBeInTheDocument();
  });

  it.each([['rent', 'l02'], ['reserve', 'mkt_sin_m']])('%s: a supplier that gives no number of drives: sold only once that box is ticked too', async (kind, item) => {
    const { dialog, tick } = await open(`checkout=${kind}&item=${item}&days=30`, 'drives-unlisted');
    const box = within(dialog).getByRole('checkbox', { name: strings['drives.unlisted'] });
    const pay = () => within(dialog).getByRole('button', { name: /^Get this machine/ });
    expect(within(dialog).queryByText(strings['drives.unread'])).toBeNull();
    expect(above(box, tick)).toBe(true);
    expect(tick).toBeChecked();
    expect(within(dialog).getByText(strings['drives.unlisted.foot'])).toBeInTheDocument();
    await userEvent.click(pay());
    expect(within(dialog).queryByText(strings['done.paid'])).toBeNull();
    await userEvent.click(box);
    expect(within(dialog).queryByText(strings['drives.unlisted.foot'])).toBeNull();
    await userEvent.click(pay());
    expect(await within(dialog).findByText(strings['done.paid'], {}, { timeout: 20000 })).toBeInTheDocument();
  });

  it('drives that are known: the RAID line and what happens without a renewal stand above the tick', async () => {
    const { dialog, tick } = await open('checkout=rent&item=l08&days=30');
    expect(within(dialog).queryByText(strings['drives.unread'])).toBeNull();
    expect(above(within(dialog).getByText(must['must.raid.text']), tick)).toBe(true);
    expect(above(within(dialog).getByText(must['must.unpaid.machine']), tick)).toBe(true);
    // A rental ends unless someone extends it: "Not renewed" is a plan's word.
    expect(within(dialog).queryByText(must['must.unpaid'])).toBeNull();
    expect(within(dialog).getByText(strings['then.machine'])).toBeInTheDocument();
  });

  it.each([['rent', 'l08', 30], ['rent', 'l08', 90], ['reserve', 'mkt_sin_m', 30]])('%s %s for %i days: that it ends by itself stands above the tick, with those days', async (kind, item, days) => {
    const { dialog, tick } = await open(`checkout=${kind}&item=${item}&days=${days}`, 'many');
    const ends = within(dialog).getByText(new RegExp(`^It ends after ${days} days, unless you extend it or turn on auto-renew\\. .*deleted`));
    expect(above(ends, tick)).toBe(true);
  });

  it.each([
    ['a plan', 'checkout=buy&plan=plan-pro-v2&exact=1', ['must.unpaid']],
    ['an upgrade', `checkout=upgrade&sub=${SUB}&plan=plan-pro-v2&exact=1`, ['must.unpaid', 'must.back']],
  ] as const)('%s: its lines about losing data stand above the tick', async (_, query, keys) => {
    const { dialog, tick } = await open(query, 'many');
    for (const k of keys) expect(above(within(dialog).getByText(must[k]), tick), k).toBe(true);
  });
});
