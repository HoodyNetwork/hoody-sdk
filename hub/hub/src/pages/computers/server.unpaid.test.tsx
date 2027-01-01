// A server that was not renewed and still runs for a day (the sample world's Bright Lynx): its window says once, in one line, when
// its computers stop, has one way out, names the day it is deleted, and offers no place on a server that takes none.
import { makeT } from '@kit';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { LYNX_SUB, resetWorldMoney, setAutoRenew } from '../billing/parts/have/world.money';
import page from './page';
import all from './parts/inside/all/strings.en.json';
import own from './parts/ServerDetail.strings.en.json';
import { stopTime, stopWords } from './parts/ServerStop';
import strings from './strings.en.json';

const T = { timeout: 20000 };
const LIMIT = 60000;
const t = makeT(own);
const LYNX = '/computers/servers?win=server-bright-lynx';
const open = async () => {
  await renderPage(page, { state: 'world', path: LYNX });
  return screen.findByRole('dialog', { name: 'Bright Lynx' }, T);
};

describe('the words of a server that stops', () => {
  // Moments made on this machine's own clock, so the test holds in any time zone.
  const now = new Date(2026, 11, 29, 12, 0).getTime();
  const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute).toISOString();
  it('today and tomorrow by name, a later day by its date, on the own clock', () => {
    expect(stopTime(at(29, 23, 5), t, now).replace(/\s/g, ' ')).toBe('today, 11:05 PM');
    expect(stopTime(at(30, 6, 11), t, now).replace(/\s/g, ' ')).toBe('tomorrow, 6:11 AM');
    expect(stopTime(at(31, 6, 11), t, now).replace(/\s/g, ' ')).toBe('Dec 31, 6:11 AM');
  });
  it('one computer, several or an unknown number, and a server with none', () => {
    expect(stopWords(1, 'today', t)).toBe('Its computer stops today');
    expect(stopWords(2, 'today', t)).toBe('Its computers stop today');
    expect(stopWords(undefined, 'today', t)).toBe('Its computers stop today');
    expect(stopWords(0, 'today', t)).toBe('This server stops today');
  });
});

describe('the window of a server that was not renewed', () => {
  afterEach(resetWorldMoney);

  it('says it once, offers auto-renew alone, and no new computer', async () => {
    const d = await open();
    expect(await within(d).findByText(/^Its computers stop (today|tomorrow), \d{1,2}:\d\d\s[AP]M$/, undefined, T)).toBeInTheDocument();
    // One button in the whole window, beside the line.
    expect(within(d).getAllByRole('button', { name: own['sd.stop.renew'] })).toHaveLength(1);
    expect(within(within(d).getByRole('region', { name: own['sd.stop.label'] })).getByRole('button', { name: own['sd.stop.renew'] })).toBeInTheDocument();
    expect(within(d).queryByText(own['sd.verdictLabel'])).toBeNull();
    // Its share of a larger server, never the host's own processor.
    expect(within(d).getByText('This is your share of a larger server, as the Plus plan sets it.')).toBeInTheDocument();
    expect(within(d).queryByRole('button', { name: strings['sub.payNow'] })).toBeNull();
    expect(within(d).queryByText(all['free.new'])).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(`^${own['sd.billing']}`) }));
    expect(await within(d).findByText(/ if not paid$/)).toBeInTheDocument();
    expect(within(d).queryByText(own['sd.left'])).toBeNull();
    expect(within(d).queryAllByText(/^Not renewed\. /)).toHaveLength(0);
  }, LIMIT);

  it('renewed in Billing, in the same tab: no word of a stop, and its places are offered again', async () => {
    setAutoRenew(LYNX_SUB, true);
    const d = await open();
    expect(await within(d).findByText(all['free.new'], undefined, T)).toBeInTheDocument();
    expect(within(d).queryByRole('region', { name: own['sd.stop.label'] })).toBeNull();
    expect(within(d).queryByRole('button', { name: own['sd.stop.renew'] })).toBeNull();
  }, LIMIT);
});

describe('the hardware of a whole machine', () => {
  it('stands open in its window, every drive with what one failure means', async () => {
    await renderPage(page, { state: 'world', path: '/computers/servers?win=server-swift-otter' });
    const d = await screen.findByRole('dialog', { name: 'Swift Otter' }, T);
    const text = () => (d.querySelector('#server-hardware')?.textContent ?? '').replace(/\s/g, ' ');
    await within(d).findByText('AMD Ryzen 9 5950X', undefined, T);
    for (const said of ['16 cores · 32 threads', '64 GB DDR4 ECC, 3,200 MHz', '2 × 500 GB NVMe (PCIe, Samsung PM9A1)', 'Unlimited traffic', 'Singapore', own['sd.raid.warning']]) expect(text()).toContain(said);
    // Its speed stands once, as the server's own facts give it, and nothing promises it.
    const speeds = [...d.querySelectorAll('#server-hardware bdi')].map((e) => (e.textContent ?? '').replace(/\s/g, ' ')).filter((x) => x.includes('bit/s'));
    expect(speeds).toEqual(['1 Gbit/s']);
    expect(text().match(/bit\/s/g)).toHaveLength(1);
    expect(text()).not.toMatch(/guaranteed/i);
  }, LIMIT);
});
