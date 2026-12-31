// The session detail's controls: Board in the detail's header; Logs, Make an alias, a
// rule and Disconnect session in its menu; Access settings and Keys on the address part's line about access. Each is pressed
// here and goes where it went before (the same links the row menu and the old buttons used), and each shows only where
// it applies.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { portViewPath } from '../board/links';
// eslint-disable-next-line hub/page-boundaries -- only the words of the one entry "Logs" (logs/links.ts), not page code
import logs from '../logs/thing.strings.en.json';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

/** The fixture computer the page shows (atlas, id …00a1): every destination names exactly it. */
const HANDLE = 'atlas.00a1';
/** The same computer as a link to another page names it (core computerSel); the Board's address keeps the short handle. */
const SEL = 'atlas.0000000000a1';
/** A content area of `px` (the shell's #hub-main): below 600 px a section's head would fold its secondaries into a menu; a line's buttons never do. */
function contentWidth(px: number) {
  const main = document.createElement('main');
  main.id = 'hub-main';
  Object.defineProperty(main, 'clientWidth', { configurable: true, value: px });
  main.setAttribute('data-test-width', String(px));
  document.body.prepend(main);
}
afterEach(() => {
  for (const m of document.querySelectorAll('main#hub-main[data-test-width]')) m.remove();
});

const table = () => screen.findByRole('group', { name: strings.title });
type Router = Awaited<ReturnType<typeof renderPage>>['router'];
const search = (router: Router) => router.state.location.search as Record<string, unknown>;

/** Opens the row whose text matches `pick` and returns the detail's header and the router. */
async function open(pick: (text: string) => boolean, title: string): Promise<{ router: Router; head: HTMLElement }> {
  const { router } = await renderPage(page);
  const tb = await table();
  await within(tb).findByText('127.0.0.1:5432');
  const row = within(tb).getAllByRole('listitem').find((r) => pick(r.textContent ?? ''));
  if (!row) throw new Error(`no row for ${title}`);
  await userEvent.click(within(row).getByRole('button', { name: /^Port \d+/ }));
  const head = (await screen.findByRole('heading', { name: title })).closest('header') as HTMLElement;
  return { router, head };
}
const openWeb = () => open((x) => /\b3000\b/.test(x) && x.includes(strings['reach.expose']), 'Port 3000');
/** The "who can open it" section of a web address (its own heading's section, right under the address). */
const whoSection = () => screen.getByRole('region', { name: strings['kind.expose'] });
/** The open menu's rows in order: a menu item's name, or '-' for a rule. */
async function menuRows(head: HTMLElement): Promise<string[]> {
  await userEvent.click(within(head).getByRole('button', { name: /more/i }));
  const menu = await screen.findByRole('menu');
  return [...menu.querySelectorAll('[role="menuitem"],[role="separator"]')].map((el) => (el.getAttribute('role') === 'separator' ? '-' : (el.textContent ?? '')));
}

describe('tunnels detail: its controls', () => {
  it('a web address: the menu holds Put on Board and Logs, what hands the address on (the group of the kit), then Disconnect session last', async () => {
    const { head } = await openWeb();
    const rows = await menuRows(head);
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatch(new RegExp(`^${strings['action.board']}`));
    expect(rows[1]).toBe(logs.logs);
    expect(rows[2]).toBe('-');
    expect(rows[3]).toMatch(new RegExp(`^${strings['action.copy']}`));
    expect(rows[4]).toMatch(new RegExp(`^${strings['action.alias']}`));
    expect(rows[5]).toMatch(new RegExp(`^${strings['detail.copySession']}`));
    expect(rows[6]).toBe('-');
    expect(rows[7]).toMatch(new RegExp(`^${strings['disc.menu']}`));
    // It opens the confirm (the kit marks such an item with "…").
    expect(rows[7]).toContain('…');
  });

  it('Access settings and Keys are the own actions of the section "who can open it", not loose links elsewhere', async () => {
    await openWeb();
    const web = whoSection();
    expect(within(web).getByRole('button', { name: strings['access.settings'] })).toBeInTheDocument();
    expect(within(web).getByRole('button', { name: strings['access.keys'] })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: strings['access.settings'] })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: strings['access.keys'] })).toHaveLength(1);
  });

  it('Put on Board opens that port on the Board', async () => {
    const { router, head } = await openWeb();
    await menuRows(head);
    await userEvent.click(screen.getByRole('menuitem', { name: new RegExp(`^${strings['action.board']}`) }));
    await waitFor(() => expect(router.state.location.pathname).toBe(portViewPath({ handle: HANDLE, protocol: 'http', port: 3000 })));
  });

  it('Logs opens the calls to this port, and leads back here', async () => {
    const { router, head } = await openWeb();
    await menuRows(head);
    await userEvent.click(screen.getByRole('menuitem', { name: logs.logs }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/logs'));
    expect(search(router)).toMatchObject({ computer: SEL, src: 'visits', from: links.of(SEL) });
    expect(String(search(router).behind)).toBe('3000');
  });

  it('Make an alias opens the alias form for this port', async () => {
    const { router, head } = await openWeb();
    await menuRows(head);
    await userEvent.click(screen.getByRole('menuitem', { name: new RegExp(`^${strings['action.alias']}`) }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
    expect(search(router).sel).toBe(SEL);
    expect(String(search(router).alias)).toBe('3000');
  });

  it('Access settings opens the computer\'s Ports & addresses tab', async () => {
    const { router } = await openWeb();
    await userEvent.click(within(whoSection()).getByRole('button', { name: strings['access.settings'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/computers'));
    expect(search(router).sel).toBe(SEL);
    expect(search(router).tab).toBe('ports');
  });

  it('Keys opens Keys', async () => {
    const { router } = await openWeb();
    await userEvent.click(within(whoSection()).getByRole('button', { name: strings['access.keys'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/keys'));
  });

  it('at phone width both stay buttons with words on the line "Who can open it", none in a menu', async () => {
    contentWidth(390);
    const first = await openWeb();
    const web = whoSection();
    expect(within(web).queryByRole('button', { name: /more/i })).toBeNull();
    expect(within(web).getByRole('button', { name: strings['access.keys'] })).toBeInTheDocument();
    await userEvent.click(within(web).getByRole('button', { name: strings['access.settings'] }));
    await waitFor(() => expect(first.router.state.location.pathname).toBe('/computers'));
    expect(search(first.router).sel).toBe(SEL);
    expect(search(first.router).tab).toBe('ports');
  });

  it('at phone width Keys opens Keys with one press', async () => {
    contentWidth(390);
    const { router } = await openWeb();
    await userEvent.click(within(whoSection()).getByRole('button', { name: strings['access.keys'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/keys'));
  });

  it('a place inside the computer: readable title, no Board in the menu, and Disconnect session last after a rule', async () => {
    const { head } = await open((x) => x.includes('127.0.0.1:5432'), 'Port 5432');
    const rows = await menuRows(head);
    expect(rows.some((r) => r.startsWith(strings['action.board']))).toBe(false);
    expect(rows[0]).toMatch(new RegExp(`^${strings['action.copy']}`));
    expect(rows[1]).toMatch(new RegExp(`^${strings['detail.copySession']}`));
    expect(rows[2]).toBe('-');
    expect(rows[3]).toMatch(new RegExp(`^${strings['disc.menu']}`));
  });
});
