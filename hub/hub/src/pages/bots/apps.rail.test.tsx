// Vitest: the Chat apps column of All Bots in a browser. A Bot with no chat app shows a dash in its cell, never a blank one. An
// open Bot replaces the list (the menu names the other Bots), so there is no rail to draw the apps in.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, renderPage as renderPageRaw, screen } from '@app/testing';
import { localSetting } from '@core';
import page from './page';
import strings from './strings.en.json';

const present = () => localSetting('hub.v3.table.present.bots');
const renderPage = async (...a: Parameters<typeof renderPageRaw>) => {
  const r = await renderPageRaw(...a);
  await act(async () => void present().set('list'));
  return r;
};
afterEach(() => void present().set(null));
beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

describe('the Chat apps column', () => {
  it('an open Bot has the page to itself: no list stands beside it as a rail', async () => {
    await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
    await screen.findByRole('heading', { level: 2, name: 'Chief' });
    expect(document.querySelector('[data-rail]')).toBeNull();
  });

  it('a Bot with no chat app shows a dash in its cell, not a blank one', async () => {
    await renderPage(page, { path: '/bots?view=all' });
    const head = await screen.findByRole('columnheader', { name: strings['col.apps'] });
    const table = head.closest('table') as HTMLElement;
    const at = [...(head.parentElement as HTMLElement).children].indexOf(head);
    const cells = [...table.querySelectorAll('tbody tr')].map((tr) => tr.children[at] as HTMLElement | undefined).filter(Boolean) as HTMLElement[];
    const empty = cells.filter((c) => !c.querySelector('[data-chat-app]'));
    expect(empty.length, 'a Bot with no chat app in the fixtures').toBeGreaterThan(0);
    for (const c of empty) expect(c.textContent?.trim()).toBe('—');
  });
});
