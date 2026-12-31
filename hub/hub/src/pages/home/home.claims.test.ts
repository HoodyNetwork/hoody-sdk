// Vitest: the revamped Home's claims. Needs you shows only what was seen (never an all-clear), onboarding is only
// what Home saw, every cross-page action is a hub link, a page-named classic link or nothing, and the Welcome closes
// and reopens with focus kept.
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { setAskForFixtures } from '@kit/ask';
import { resetActionHolds } from './data';
import { needsItems, observesOnboarding, survivorAfter, tileTarget, tilesFor, welcomeVisible } from './logic';
import now from './now/strings.en.json';
import page from './page';
import { QuickActions } from './parts/QuickActions';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';
import './testWaits';

/** The lists are read: the computers stand under them. */
const computers = () => screen.findByRole('list', { name: now.computers });
/** The card of tiles as a theme's screen draws it; the page itself has none, each of them has its place in the menu. */
const tiles = { ...page, load: () => Promise.resolve({ default: () => createElement(QuickActions, { hasComputer: true, title: strings['actions.title'] }) }) } as typeof page;

const links = vi.hoisted(() => ({ hidden: new Set<string>(), classic: new Set<string>(), botsWaiting: undefined as number | undefined }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return {
    ...kit,
    // A page renders without the live shell here: the shell's Bot count is given by the test.
    useShellData: () => ({ ...(kit.useShellData as () => object)(), botsWaiting: links.botsWaiting }),
    usePageLink: (id: string) =>
      links.hidden.has(id) ? null : links.classic.has(id) ? { kind: 'classic', href: `/auth/${id}.html` } : { kind: 'hub', href: `/${id}` },
  };
});

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
});
afterEach(() => {
  setAskForFixtures(false);
  links.hidden.clear();
  links.classic.clear();
  links.botsWaiting = undefined;
});

/** A computer that needs a look (Overview.needLook holds no other). */
const pc = (name: string) => ({ name, handle: `${name}.abcd` });

describe('needs you', () => {
  it('lists only positive observations and has no all-clear item', () => {
    expect(needsItems({ botsWaiting: 0, computers: [], held: [], sending: 0 })).toEqual([]);
    expect(needsItems({ botsWaiting: undefined, computers: undefined, held: [], sending: 0 })).toEqual([]);
    const items = needsItems({ botsWaiting: 2, computers: [pc('a')], held: [], sending: 1 });
    expect(items.map((i) => i.key)).toEqual(['computers', 'bots', 'changes']);
    expect(items[0]).toMatchObject({ count: 1, name: 'a', handle: 'a.abcd', scope: 'realm', tone: 'warn' });
    expect(items[2]).toMatchObject({ scope: 'account' });
  });

  it('says first what has failed or stops soon, then who waits for an answer, then the rest', () => {
    const who = [{ kind: 'bot' as const, id: 'b', name: 'Chief', href: '/bots?sel=b', ask: '', why: 'answer' as const }];
    const items = needsItems({ botsWaiting: 1, computers: [pc('a')], held: [], sending: 1, who, rooms: [{ level: 'full' }], due: { text: 'A server stops on Dec 30', href: '#/billing' }, needNotices: [{ id: 'n', title: 'n', line: '', href: '#/notifications/n' }] });
    expect(items.map((i) => i.key)).toEqual(['computers', 'room', 'due', 'who:b', 'changes', 'notice:n']);
  });

  it('names no single computer when several need a look', () => {
    const [item] = needsItems({ botsWaiting: undefined, computers: [pc('a'), pc('b')], held: [], sending: 0 });
    expect(item).toMatchObject({ key: 'computers', count: 2 });
    expect(item?.name).toBeUndefined();
  });

  it('moves focus to the next surviving item, then the previous one, then nowhere', () => {
    expect(survivorAfter(['computers', 'bots', 'changes'], 'bots', ['computers', 'changes'])).toBe('changes');
    expect(survivorAfter(['computers', 'bots', 'changes'], 'changes', ['computers'])).toBe('computers');
    expect(survivorAfter(['computers', 'bots'], 'computers', ['bots'])).toBe('bots');
    expect(survivorAfter(['bots'], 'bots', [])).toBeUndefined();
  });

  it('shows a computer that needs a look and a waiting Bot, each with its own link', async () => {
    links.botsWaiting = 1;
    await renderPage(page, { state: 'attention' });
    const strip = await screen.findByRole('region', { name: strings['needs.title'] });
    expect(strip).toHaveTextContent('ember needs a look');
    expect(strip).toHaveTextContent(strings['needs.bots_one']);
    expect(screen.getByRole('link', { name: strings['needs.computers.action'] }).getAttribute('href')).toMatch(/ember\.[0-9a-f]{4}/);
    expect(screen.getByRole('link', { name: strings['needs.bots.action'] })).toBeInTheDocument();
  });

  it('counts only the shown realm: a row of another realm in the answer is not shown', async () => {
    await renderPage(page, { state: 'otherRealmRows' });
    await screen.findByRole('heading', { level: 1 });
    await computers();
    expect(screen.queryByText('ember needs a look')).toBeNull();
    expect(screen.queryByRole('region', { name: strings['needs.title'] })).toBeNull();
  });

  it('says nothing like "all clear" when nothing was seen', async () => {
    await renderPage(page, { state: 'many' });
    await computers();
    expect(screen.queryByRole('region', { name: strings['needs.title'] })).toBeNull();
    expect(document.body.textContent).not.toMatch(/all clear|nothing needs|all good/i);
  });
});

describe('onboarding', () => {
  it('is observed only in a first-run setup, never from a computer or an expired trial', () => {
    expect(observesOnboarding({ mode: 'setup', setup: 'provisioning', shared: false })).toBe(true);
    expect(observesOnboarding({ mode: 'setup', setup: 'invite', shared: false })).toBe(true);
    // A new account that starts with a paid plan: its plan being set up is its first run too.
    expect(observesOnboarding({ mode: 'setup', setup: 'paidSetup', shared: false })).toBe(true);
    expect(observesOnboarding({ mode: 'setup', setup: 'paidSetup', shared: true })).toBe(false);
    expect(observesOnboarding({ mode: 'setup', setup: 'expired', shared: false })).toBe(false);
    expect(observesOnboarding({ mode: 'setup', setup: 'reinstalled', shared: false })).toBe(false);
    expect(observesOnboarding({ mode: 'ready', setup: undefined, shared: false })).toBe(false);
    expect(observesOnboarding({ mode: 'setup', setup: 'provisioning', shared: true })).toBe(false);
  });

  it('shows the Welcome when asked or while onboarding and not hidden, setup included, never for a shared session', () => {
    const base = { account: true, mode: 'ready' as const, onboarding: false, introHidden: false, asked: false };
    expect(welcomeVisible(base)).toBe(false);
    expect(welcomeVisible({ ...base, asked: true })).toBe(true);
    expect(welcomeVisible({ ...base, onboarding: true })).toBe(true);
    expect(welcomeVisible({ ...base, onboarding: true, introHidden: true })).toBe(false);
    expect(welcomeVisible({ ...base, asked: true, introHidden: true })).toBe(true);
    // Setup (no computer on the whole account): the Welcome shows map-only under the setup panel.
    expect(welcomeVisible({ ...base, asked: true, mode: 'setup' })).toBe(true);
    expect(welcomeVisible({ ...base, onboarding: true, mode: 'setup' })).toBe(true);
    expect(welcomeVisible({ ...base, onboarding: true, introHidden: true, mode: 'setup' })).toBe(false);
    expect(welcomeVisible({ ...base, asked: true, mode: 'shared-empty' })).toBe(false);
    expect(welcomeVisible({ ...base, asked: true, account: false })).toBe(false);
  });

  it('hides the Welcome, drops ?intro and puts focus on the menu that holds "What is Hoody?"', async () => {
    const { router } = await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByText(strings['intro.lead']);
    await userEvent.click(screen.getAllByRole('button', { name: strings['intro.hideLabel'] })[0]!);
    await waitFor(() => expect(screen.queryByText(strings['intro.lead'])).toBeNull());
    expect(router.state.location.href).not.toContain('intro=1');
    await waitFor(() => expect(document.activeElement?.closest('[data-head-menu]')).toBeTruthy());
    await userEvent.click(document.activeElement as HTMLElement);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['intro.reopen'] }));
    expect(await screen.findByText(strings['intro.lead'])).toBeInTheDocument();
  });
});

describe('cross-page actions', () => {
  it('resolve to the place, the page named as such, or nothing', () => {
    expect(tileTarget({ kind: 'hub', href: '/bots' }, '/bots?new=1')).toEqual({ href: '/bots?new=1', asPage: false });
    expect(tileTarget({ kind: 'classic', href: '/auth/bots.html' }, '/bots?new=1')).toEqual({ href: '/auth/bots.html', asPage: true });
    expect(tileTarget(null, '/bots?new=1')).toBeNull();
  });

  it('leave out what needs a computer when the realm has none', () => {
    expect(tilesFor({ hasComputer: false }).map((t) => t.id)).toEqual(['keys', 'vault', 'computer']);
  });

  it('name a classic Computers view as the page: the Welcome and the empty realm', async () => {
    links.classic.add('computers');
    const a = await renderPage(page, { state: 'newAccount', path: '/home?intro=1' });
    await screen.findByText(strings['intro.lead']);
    expect(screen.getByRole('link', { name: strings['intro.openPage'] }).getAttribute('href')).toBe('/auth/computers.html');
    expect(screen.queryByRole('link', { name: 'Open atlas' })).toBeNull();
    a.unmount();
    await renderPage(page, { state: 'emptyRealm' });
    expect(await screen.findByRole('link', { name: strings['intro.openPage'] })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: strings['action.getComputer'] })).toBeNull();
  });

  it('name the Start here step as the page on classic views, with no promise of the place', async () => {
    links.classic.add('computers');
    links.classic.add('bots');
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await screen.findByRole('list', { name: start.title });
    expect(screen.queryByRole('link', { name: /Open atlas/ })).toBeNull();
    expect(screen.getByRole('link', { name: strings['intro.openPage'] }).getAttribute('href')).toBe('/auth/computers.html');
  });

  it('draw the Start something tiles as their pages when only classic views exist, and drop unserved ones', async () => {
    links.classic.add('bots');
    links.hidden.add('board');
    await renderPage(tiles);
    await screen.findByText(strings['actions.title']);
    const botLinks = screen.getAllByRole('link', { name: new RegExp(`^${strings['actions.bot.page']}`) });
    expect(botLinks.map((a) => a.getAttribute('href'))).toEqual(botLinks.map(() => '/auth/bots.html'));
    expect(screen.queryByRole('link', { name: new RegExp(strings['actions.bot']) })).toBeNull();
    expect(screen.queryByRole('link', { name: new RegExp(strings['actions.board']) })).toBeNull();
    expect(screen.getByRole('link', { name: new RegExp(strings['actions.script']) })).toBeInTheDocument();
  });

  it('name a classic Keys view as the page on its tile', async () => {
    links.classic.add('keys');
    await renderPage(tiles);
    const tile =await screen.findByRole('link', { name: strings['actions.keys.page'] });
    expect(tile.getAttribute('href')).toBe('/auth/keys.html');
  });
});
