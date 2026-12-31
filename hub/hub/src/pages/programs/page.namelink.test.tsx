// Vitest: Programs names its computer. With the list there the line at its head says it in plain words ("11 running on
// atlas."; the bar above names the computer as a link). Where the list could not be read, the name is the way to that
// computer: a link by its handle, or plain text in a load that hides Computers.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { computerHref, computerSel, fixtureWorld } from '@core';
import { links as computersLinks } from '../computers/links';
import type * as Kit from '@kit';
import type { PageLink } from '@kit';
import page from './page';
import words from './run/strings.en.json';

const link = vi.hoisted(() => ({ current: undefined as PageLink | null | undefined }));
const pick = (id: string, orig: (id: string) => PageLink | null) => (id === 'computers' && link.current !== undefined ? link.current : orig(id));
// A load that does not serve Computers answers null. The page asks through the kit barrel; the kit ComputerLink (PageLinkTo)
// asks the shell itself, so both are mocked.
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string) => pick(id, kit.usePageLink) };
});
vi.mock('../../shell/pageLinks', async (orig) => {
  const shell = await orig<{ usePageLink: (id: string) => PageLink | null }>();
  return { ...shell, usePageLink: (id: string) => pick(id, shell.usePageLink) };
});

afterEach(() => {
  link.current = undefined;
});

const head = () => document.querySelector('h1[data-hub-title]')?.closest('header')?.textContent ?? '';

describe('Programs names its computer', () => {
  it('core\'s computer href is the one Computers publishes (the kit link and the pages cannot drift)', () => {
    for (const h of ['atlas.4b5c', 'a b.1234', 'x/y.9999']) expect(computerHref(h)).toBe(computersLinks.item(h));
  });

  it('with the list there: how many run, and on which computer', async () => {
    await renderPage(page);
    await screen.findByText('web', { selector: 'article bdi' });
    // At the head of the list, under its title; the page's own head says what the page is for.
    const line = () => screen.getByRole('heading', { name: words['area.title'] }).closest('section')!.querySelector(':scope > p')?.textContent ?? '';
    await waitFor(() => expect(line()).toMatch(/^\d+ running on atlas\./));
    expect(head()).not.toMatch(/\d+ running/);
  });

  it('a list that could not be read: the name is a link to that computer, by handle', async () => {
    await renderPage(page, { state: 'error' });
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas');
    if (!atlas) throw new Error('no atlas');
    const a = await screen.findByRole('link', { name: 'atlas' });
    expect(a.getAttribute('href')).toMatch(new RegExp(`/computers\\?sel=${encodeURIComponent(computerSel(atlas))}$`));
    expect(a.parentElement?.closest('a, button')).toBeNull();
  });

  it('a load that hides Computers keeps the name there as plain text', async () => {
    link.current = null;
    await renderPage(page, { state: 'error' });
    await waitFor(() => expect(head()).toContain('atlas'));
    expect(screen.queryByRole('link', { name: 'atlas' })).toBeNull();
  });
});
