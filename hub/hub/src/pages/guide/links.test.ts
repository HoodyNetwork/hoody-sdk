// Vitest: the guide's security checks (computer links, the URLs of its parts), and J.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import page from './page';

const SLOW = { timeout: 30_000 };

describe('guide links', () => {
  it('"On this computer" links the computer by its name and the last twelve of its id, never the full id', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const here = await screen.findByRole('region', { name: interpolate(strings['rail.title'], { name: 'atlas' }) }, SLOW);
    const link = await within(here).findByRole('link', { name: /atlas/ });
    expect(link.getAttribute('href')).toMatch(/sel=atlas\.[0-9a-f]{12}(&|$)/);
    expect(link.getAttribute('href')).not.toMatch(/[0-9a-f]{24}/);
  }, 45_000);

  it('a part keeps a real router URL, so a new tab opens it', async () => {
    await renderPage(page, { path: '/guide#lookup' });
    const link = await screen.findByRole('link', { name: strings['ix.connect'] });
    expect(link.getAttribute('href')).toBe('#/guide#connect');
  });

  it('"Make a key" goes to the keys page and its footer link is a nav link, not blue inline text', async () => {
    await renderPage(page, { path: '/guide?door=coding' });
    const link = await screen.findByRole('link', { name: strings['link.keys'] });
    expect(link.getAttribute('href')).toBe('#/keys');
    expect(link.className).toMatch(/nav/);
  });
});

describe('guide j/k', () => {
  it('moves between parts with j and k, and not while a dialog or menu is open', async () => {
    await renderPage(page, { path: '/guide#connect' });
    const connect = { name: strings['connect.title'] };
    await screen.findByRole('region', connect);
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    document.body.append(menu);
    await userEvent.keyboard('j');
    expect(screen.getByRole('region', connect)).toBeInTheDocument();
    menu.remove();
    await userEvent.keyboard('j');
    expect(await screen.findByRole('region', { name: strings['skills.title'] })).toBeInTheDocument();
    expect(screen.queryByRole('region', connect)).toBeNull();
    await userEvent.keyboard('k');
    expect(await screen.findByRole('region', connect)).toBeInTheDocument();
  });
});
