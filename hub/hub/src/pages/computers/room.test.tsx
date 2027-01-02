// The room left on an opened computer: a quiet reading while all is well, a band with the ways out once the disk runs low.
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { act } from '@testing-library/react';
import { computerSel, keepRoom } from '@core';
import { computers, ROOM_FREE } from './fixtures';
import page from './page';
import { shortName } from './parts/room/useRoom';

const open = (state: string) => renderPage(page, { state, path: '/computers?sel=borealis.00b2' });
const fact = (words: RegExp) => screen.findByRole('link', { name: words }, { timeout: 8000 });
const plain = (el: Element) => (el.textContent ?? '').replace(/\u00a0/g, ' ');

describe('computers: room left', () => {
  it('fine: one reading that opens Storage & snapshots, and no band', async () => {
    await open('roomFine');
    const link = await fact(/^Disk of borealis: 41\sGB of 75\sGB disk used/);
    expect(link.getAttribute('href')).toContain('tab=storage');
    // Its bar is as long as the words say, and a screen reader gets the words alone.
    const bar = link.querySelector<HTMLElement>('[aria-hidden="true"] > [style]')!;
    expect(parseFloat(bar.style.inlineSize)).toBeCloseTo((41 / 75) * 100, 0);
    expect(screen.queryByText('Disk almost full')).toBeNull();
    expect(screen.queryByText('Disk full')).toBeNull();
  });

  it('low: says what it means, frees space first, then the larger plan with its price', async () => {
    await open('roomLow');
    await screen.findByText('Disk almost full', undefined, { timeout: 8000 });
    const free = screen.getByRole('button', { name: 'Free up space' });
    const up = await screen.findByRole('link', { name: /Upgrade to Pro/ }, { timeout: 8000 });
    expect(free.compareDocumentPosition(up) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(plain(up)).toBe('Upgrade to Pro, $25 a month');
    expect(plain(document.body)).toMatch(/About 5 GB left on [^.]+, shared by its computers\./);
    // Everything else stands behind the small i.
    expect(plain(document.body)).not.toContain("programs can't save any more");
    expect(plain(document.body)).not.toContain('links and addresses stay');
    await userEvent.click(screen.getByRole('button', { name: 'About the disk' }));
    const more = (await screen.findAllByText(/Pro has 200\sGB\. Your files, links and addresses stay the same\. The server restarts, no way back\. Today you pay the difference/))[0]!;
    expect(plain(more).length).toBeLessThanOrEqual(200);
    await userEvent.keyboard('{Escape}');
    // The way on only opens the order window, and the page keeps its own main action.
    // It opens on this server and this plan alone, never on a new server.
    const to = new URLSearchParams(up.getAttribute('href')!.split('?').slice(1).join('?'));
    expect(to.get('gsub')).toBeTruthy();
    expect([to.get('get'), to.get('gpick'), to.get('gonly')]).toEqual(['servers', `up.${to.get('gsub')}.plan-pro-v2`, '1']);
    expect(to.get('from')).toContain('/computers?sel=');
    expect(up.getAttribute('data-variant')).not.toBe('primary');
    expect(screen.getByRole('button', { name: 'Open terminal' }).getAttribute('data-variant')).toBe('primary');
  });

  it('full: the upgrade is the one main action, and Open terminal steps back', async () => {
    await open('roomFull');
    const up = await screen.findByRole('link', { name: /Upgrade to Pro/ }, { timeout: 8000 });
    expect(up.getAttribute('data-variant')).toBe('primary');
    expect(screen.getByRole('button', { name: 'Open terminal' }).getAttribute('data-variant')).not.toBe('primary');
    expect(screen.getByRole('button', { name: 'Free up space' })).toBeVisible();
  });

  it('every state stays short: at most 15 words outside the buttons', async () => {
    for (const [state, title] of [['roomLow', 'Disk almost full'], ['roomFull', 'Disk full'], ['roomTop', 'Disk almost full'], ['roomMemory', 'Memory almost used up']] as const) {
      const r = await open(state);
      const text = (await screen.findByText(title, undefined, { timeout: 8000 })).parentElement!;
      const words = [...text.children].map((x) => plain(x)).join(' ').trim().split(/\s+/);
      expect(words.length, words.join(' ')).toBeLessThanOrEqual(15);
      r.unmount();
    }
  });

  it('a server without a name of its own is not called by its place and size', () => {
    expect([shortName('Bright Lynx'), shortName('Dedicated · Gravelines · 6 dedicated cores · 128 GB')]).toEqual(['Bright Lynx', '']);
  });

  it('a free server: no upgrade, and it says so', async () => {
    await renderPage(page, { state: 'roomFree', path: `/computers?sel=${encodeURIComponent(computerSel(ROOM_FREE))}` });
    await screen.findByText('Disk almost full', undefined, { timeout: 8000 });
    expect(await screen.findByRole('link', { name: 'See other servers' }, { timeout: 8000 })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'About the disk' }));
    expect((await screen.findAllByText(/A free server can't grow, and its computers can't move/)).length).toBeGreaterThan(0);
    expect(screen.queryByRole('link', { name: /Upgrade to/ })).toBeNull();
  });

  it('a stopped computer: no reading and no band', async () => {
    const off = computers.find((c) => c.status === 'stopped')!;
    await renderPage(page, { state: 'roomLow', path: `/computers?sel=${encodeURIComponent(computerSel(off))}` });
    await screen.findByRole('heading', { level: 1, name: off.name }, { timeout: 8000 });
    expect(screen.queryByRole('link', { name: /^Disk of/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Free up space' })).toBeNull();
  });

  it('a computer that does not run says so when the disk is full, without an agent to ask', async () => {
    const off = computers.find((c) => c.status === 'stopped')!;
    await renderPage(page, { state: 'world', path: `/computers?sel=${encodeURIComponent(computerSel(off))}` });
    await screen.findByRole('heading', { level: 1, name: off.name }, { timeout: 8000 });
    const GB = 1024 ** 3;
    act(() => { keepRoom([{ id: off.id, disk: { root: { usage: 74.8 * GB, total: 75 * GB } } }]); });
    expect(await screen.findByText('Disk full')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Free up space' }));
    expect(within(await screen.findByRole('menu')).getAllByRole('menuitem')).toHaveLength(2);
  });

  it('memory almost used up for a while: says so, with an agent to look and the larger plan', async () => {
    await open('roomMemory');
    expect(await screen.findByText('Memory almost used up', undefined, { timeout: 8000 })).toBeVisible();
    expect(screen.getByRole('button', { name: 'See what uses it' })).toBeVisible();
    expect(await screen.findByRole('link', { name: /Upgrade to Pro/ }, { timeout: 8000 })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'About the memory' }));
    expect((await screen.findAllByText(/Pro has 16\sGB of memory/)).length).toBeGreaterThan(0);
  });

  it("the server in All computers says it too, once it is known, and leads to a computer on it", async () => {
    await renderPage(page, { state: 'world', path: '/computers' });
    await screen.findAllByText('borealis', undefined, { timeout: 8000 });
    expect(screen.queryByText(/^Disk almost full/)).toBeNull();
    const GB = 1024 ** 3;
    act(() => { keepRoom([{ id: computers.find((c) => c.name === 'borealis')!.id, disk: { root: { usage: 70 * GB, total: 75 * GB } } }]); });
    const block = (await screen.findByText('Disk almost full', undefined, { timeout: 8000 })).closest('header')!;
    expect(plain(block)).toContain('About 5 GB left');
    expect(within(block).getByRole('link', { name: 'Free up space' }).getAttribute('href')).toContain('sel=borealis');
  });

  it('low: Free up space offers the agent, the snapshots and connected storage, and deletes nothing itself', async () => {
    await open('roomLow');
    await userEvent.click(await screen.findByRole('button', { name: 'Free up space' }, { timeout: 8000 }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).getAllByRole('menuitem').map((x) => plain(x))).toEqual([
      expect.stringContaining('asks before it deletes'), expect.stringContaining('Snapshots'), expect.stringContaining('Connected storage'),
    ]);
  });

  it('full: the word says it, not the color alone', async () => {
    await open('roomFull');
    expect(await screen.findByText('Disk full', undefined, { timeout: 8000 })).toBeVisible();
    expect(screen.queryByText('Disk almost full')).toBeNull();
  });

  it('the largest plan: no upgrade is offered, and it says that the computers here stay', async () => {
    await open('roomTop');
    await screen.findByText('Disk almost full', undefined, { timeout: 8000 });
    expect(await screen.findByRole('link', { name: 'See other servers' }, { timeout: 8000 })).toBeVisible();
    expect(screen.queryByRole('link', { name: /Upgrade to/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'About the disk' }));
    expect((await screen.findAllByText(/No plan with more room is sold for this server/)).length).toBeGreaterThan(0);
  });

  it('Storage & snapshots says the same level as the band', async () => {
    for (const [state, band, word] of [['roomLow', 'Disk almost full', 'Almost full'], ['roomFull', 'Disk full', 'Full']] as const) {
      const r = await renderPage(page, { state, path: '/computers?sel=borealis.00b2&tab=storage' });
      expect(await screen.findByText(word, undefined, { timeout: 8000 })).toBeVisible();
      expect(screen.getByText(band)).toBeVisible();
      r.unmount();
    }
  });

  it('a failed read says so and warns of nothing', async () => {
    await open('roomUnread');
    expect(await screen.findByText('Disk not read', undefined, { timeout: 8000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Free up space' })).toBeNull();
  });
});
