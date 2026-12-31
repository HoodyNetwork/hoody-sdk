// The computer head in the browser is the Hub's one page head: the colour mark, the name, its state and Current, and one
// group of actions. Where it stands is said on the Overview, under Where it runs: its server, its project and its realms.
// Settings, where they are changed, names the project and the realms too.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { interpolate } from '@kit';
import { computers, projects } from './fixtures';
import { links } from './links';
import { handleOf } from './logic';
import { findOpenedPlace } from './opened.testing';
import page from './page';
import overview from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

const COLD = { timeout: 20_000 };
const head = async () => {
  const h = await screen.findByRole('heading', { level: 1, name: 'atlas' }, COLD);
  return h.closest('header') as HTMLElement;
};

describe('computers: the detail head', () => {
  it('Current is a label in the head; the Overview links to the server and the project, and names the realm', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const hd = await head();
    expect(within(hd).getByText(strings['current.label'])).toBeInTheDocument();
    // The meaning of Current is the label's own tip, never a loose info button beside it.
    expect(within(hd).queryByRole('button', { name: new RegExp(strings['default.title']) })).toBeNull();
    const atlas = computers.find((c) => c.name === 'atlas')!;
    const where = within(await within(await findOpenedPlace(COLD)).findByRole('region', { name: overview['where.title'] }, COLD));
    const server = await where.findByRole('link', { name: /Swift Otter/ }, COLD);
    expect(server.getAttribute('href') ?? '').toContain(links.server(atlas.server_id!));
    const project = await where.findByRole('link', { name: 'Home base' }, COLD);
    expect(project.getAttribute('href') ?? '').toContain(`psel=${encodeURIComponent(handleOf(projects.find((p) => p.id === atlas.project_id)!))}`);
    expect(await where.findByText('Personal', {}, COLD)).toBeInTheDocument();
  }, 60_000);

  it('Settings names the project and the realm', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1&tab=settings' });
    const place = within(await findOpenedPlace(COLD));
    expect((await place.findAllByText('Home base', {}, COLD)).length).toBeGreaterThan(0);
    expect((await place.findAllByText('Personal', {}, COLD)).length).toBeGreaterThan(0);
  }, 60_000);

  it('the colour mark sits with the name, before it; the state follows the name', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const hd = await head();
    const name = within(hd).getByRole('heading', { level: 1, name: 'atlas' });
    const mark = hd.querySelector('[data-computer-color]') as HTMLElement;
    expect(mark.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const state = within(hd).getByText(/^running$/i);
    expect(name.compareDocumentPosition(state) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The mark is not repeated beside the state.
    expect(hd.querySelectorAll('[data-computer-color]')).toHaveLength(1);
  }, 60_000);

  it('one action group: the menu, then Open terminal; no board pin in the head', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1' });
    const hd = await head();
    const way = within(hd).getByRole('button', { name: new RegExp(strings['menu.openTerminal']) });
    const menu = within(hd).getByRole('button', { name: interpolate(strings['menu.actions'], { name: 'atlas' }) });
    // The primary action follows the menu.
    expect(menu.compareDocumentPosition(way) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(hd).getAllByRole('button').at(-1)).toBe(way);
    expect(within(hd).queryByRole('button', { name: /board/i })).toBeNull();
  }, 60_000);
});
