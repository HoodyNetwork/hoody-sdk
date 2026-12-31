// The one block for an account with no server: one title, one sentence at most, one button and one quiet link. Every step
// keeps a truthful way forward, for a session that may buy, for one that may not, and in a framed page.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { PageManifest } from '@kit/page';
import { ShellDataProvider } from '../../shell/context';
import { PagesProvider } from '../../shell/pageLinks';
import { FreePlanAvailability } from './FreePlanAvailability';
import type { ServerStep } from './serverStep.pure';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ denied: [] as string[], framed: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), useCan: (cap: string) => !gate.denied.includes(cap), isFramed: () => gate.framed }));
afterEach(() => { cleanup(); gate.denied = []; gate.framed = false; });

const page = (id: string) => ({ id, path: `/${id}`, title: id, strings: {}, status: 'ready' }) as unknown as PageManifest;
const PLANS = 'financial.subscriptions.purchase';
const METAL = 'financial.server_rental.rent_servers';
function show(ui: ReactNode, { realm = 'all', pages = ['billing', 'home'] }: { realm?: string; pages?: string[] } = {}) {
  render(<PagesProvider pages={pages.map(page)}><ShellDataProvider value={{ realms: [], realmId: realm, computers: [] }}>{ui}</ShellDataProvider></PagesProvider>);
  return {
    links: screen.queryAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')?.replace(/^#/, '')]),
    primary: document.querySelectorAll('[data-variant="primary"]').length,
  };
}
const GET = [strings['availability.get'], '/billing?view=plans#plans'];

describe('the card', () => {
  it.each<[ServerStep, string, (string | undefined)[][]]>([
    ['choices', strings['availability.body'], [GET]],
    ['invite', strings['availability.body'], [GET, [strings['availability.code'], '/home?setup=1']]],
    ['unavailable', strings['availability.unavailable'], [GET]],
    ['queue', strings['availability.queue'], [GET, [strings['availability.status'], '/home?setup=1']]],
    ['status', strings['availability.body'], [GET, [strings['availability.status'], '/home?setup=1']]],
    ['home', strings['availability.home'], [[strings['availability.goHome'], '/home?setup=1'], GET]],
    ['unknown', strings['availability.unknown'], [GET]],
    ['full', strings['availability.full'], [GET]],
  ])('%s: one title, one sentence, one main button', (mode, sentence, links) => {
    const seen = show(<FreePlanAvailability mode={mode} />);
    expect(screen.getAllByText(strings['availability.title'])).toHaveLength(1);
    expect(screen.getAllByText(sentence)).toHaveLength(1);
    expect(seen).toEqual({ links, primary: 1 });
  });

  it.each<[ServerStep, string, string]>([
    ['replacing', strings['availability.servers'], '/billing?view=wallet#subscriptions'],
    ['owned', strings['availability.servers'], '/billing?view=wallet#subscriptions'],
    ['preparing', strings['availability.servers'], '/billing?view=wallet#subscriptions'],
    ['paidSetup', strings['availability.servers'], '/billing?view=wallet#subscriptions'],
    ['paidReserved', strings['availability.reservations'], '/billing?view=servers&tab=reservations'],
    ['reservedMore', strings['availability.reservations'], '/billing?view=servers&tab=reservations'],
  ])('%s: a server is there or on its way, so it leads to that and sells nothing', (mode, label, href) => {
    const refresh = vi.fn();
    const seen = show(<FreePlanAvailability mode={mode} onRefresh={refresh} />);
    expect(screen.getAllByText(strings[`availability.${mode}` as 'availability.owned'])).toHaveLength(1);
    expect(seen).toEqual({ links: [[label, href]], primary: 0 });
    screen.getByRole('button', { name: strings['availability.refresh'] }).click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('reservations that could not be read: one may be there, so it leads to them, reads again and sells nothing', () => {
    for (const compact of [false, true]) {
      const again = vi.fn();
      expect(show(<FreePlanAvailability mode="reservedUnread" compact={compact} onRefresh={again} />)).toEqual({ links: [[strings['availability.reservations'], '/billing?view=servers&tab=reservations']], primary: 0 });
      expect(screen.getAllByText(strings['availability.reservedUnread'])).toHaveLength(1);
      expect(screen.getAllByText(strings['availability.reservedMaybe'])).toHaveLength(1);
      screen.getByRole('button', { name: strings['availability.retry'] }).click();
      expect(again).toHaveBeenCalledTimes(1);
      cleanup();
    }
  });

  it('the place\'s own title takes the place of the block\'s', () => {
    show(<FreePlanAvailability mode="choices" title="Get a server for your first Bot" size="sm" />);
    expect(screen.getByText('Get a server for your first Bot')).toBeInTheDocument();
    expect(screen.queryByText(strings['availability.title'])).toBeNull();
  });

  it('a request as the title stands over the ways to a server, never over one that is there or on its way', () => {
    const ask = 'Get a server for your first Bot';
    for (const mode of ['choices', 'invite', 'unavailable', 'queue', 'status', 'home', 'unknown', 'full'] as const) {
      show(<FreePlanAvailability mode={mode} title={ask} request />);
      expect(screen.getAllByText(ask)).toHaveLength(1);
      expect(screen.queryByText(strings['availability.title'])).toBeNull();
      cleanup();
    }
    for (const mode of ['replacing', 'paidReserved', 'owned', 'preparing', 'paidSetup'] as const) {
      show(<FreePlanAvailability mode={mode} title={ask} request />);
      expect(screen.queryByText(ask)).toBeNull();
      expect(screen.getAllByText(strings[`availability.${mode}`])).toHaveLength(1);
      cleanup();
    }
  });

  it('beside a main action of the page\'s own: the same button and links, without the accent', () => {
    const seen = show(<FreePlanAvailability mode="invite" size="sm" accent={false} />);
    expect(seen).toEqual({ links: [GET, [strings['availability.code'], '/home?setup=1']], primary: 0 });
  });

  it('among cards of the page\'s own: as wide as they are, else a card in the middle', () => {
    show(<><FreePlanAvailability mode="choices" place="frame" /><FreePlanAvailability mode="choices" /></>);
    expect([...document.querySelectorAll('[data-empty-place]')].map((e) => e.getAttribute('data-empty-place'))).toEqual(['frame', 'center']);
  });

  it('drawn in the account\'s own servers: no link to where the person is, and no word to open it; Refresh stays', () => {
    const at = (mode: ServerStep) => show(<FreePlanAvailability mode={mode} size="sm" here="subscriptions" title="No servers to manage" onRefresh={() => undefined} />);
    expect(at('owned')).toEqual({ links: [], primary: 0 });
    expect(screen.getByText('No servers to manage')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['availability.refresh'] })).toBeInTheDocument();
    for (const wrong of ['availability.owned', 'availability.body', 'availability.noLinks'] as const) expect(screen.queryByText(strings[wrong])).toBeNull();
    cleanup();
    expect(at('replacing').links).toEqual([]);
    expect(screen.getByText(strings['availability.replacing'])).toBeInTheDocument();
    cleanup();
    expect(at('unavailable').links).toEqual([GET]);
  });

  it('a pressed link says where it leads, the button and the quiet one', () => {
    const follow = vi.fn();
    show(<FreePlanAvailability mode="invite" onFollow={follow} />);
    for (const a of screen.getAllByRole('link')) fireEvent.click(a);
    expect(follow.mock.calls.map(([href]) => String(href).replace(/^#/, ''))).toEqual(['/billing?view=plans#plans', '/home?setup=1']);
  });

  it('in one realm the code is on Home of All realms', () => {
    expect(show(<FreePlanAvailability mode="invite" />, { realm: 'r1' }).links[1]).toEqual([strings['availability.code'], '/home?setup=1&open_realm=all']);
  });

  it('where Plans is a page of its own, the free server\'s next step is there, and the words say so', () => {
    const pages = ['billing', 'home', 'plans'];
    expect(show(<FreePlanAvailability mode="home" />, { pages }).links).toEqual([[strings['availability.goPlans'], '/plans?setup=1'], GET]);
    expect(screen.getByText(strings['availability.plansNext'])).toBeInTheDocument();
    expect(screen.queryByText(strings['availability.home'])).toBeNull();
    cleanup();
    expect(show(<FreePlanAvailability mode="claim" />, { pages }).links).toEqual([[strings['availability.claim'], '/plans?setup=1'], GET]);
    cleanup();
    expect(show(<FreePlanAvailability mode="status" />, { pages, realm: 'r1' }).links[1]).toEqual([strings['availability.status'], '/plans?setup=1&open_realm=all']);
  });

  it('plans not allowed: the button opens the list this session may rent from', () => {
    gate.denied = [PLANS];
    expect(show(<FreePlanAvailability mode="choices" />).links).toEqual([[strings['availability.get'], '/billing?view=servers']]);
  });

  it('nothing to buy from here (no permission, a framed page, Billing not served): where to go, in words', () => {
    gate.denied = [PLANS, METAL];
    expect(show(<FreePlanAvailability mode="choices" />)).toEqual({ links: [], primary: 0 });
    expect(screen.getByText(strings['availability.noLinks'])).toBeInTheDocument();
    cleanup();
    gate.denied = [];
    gate.framed = true;
    expect(show(<FreePlanAvailability mode="invite" />).links).toEqual([]);
    expect(screen.getByText(strings['availability.noLinks'])).toBeInTheDocument();
    cleanup();
    gate.framed = false;
    expect(show(<FreePlanAvailability mode="choices" />, { pages: ['home'] }).links).toEqual([]);
    expect(screen.getByText(strings['availability.noLinks'])).toBeInTheDocument();
  });

  it.each<[ServerStep, string]>([
    ['unavailable', strings['availability.unavailable']],
    ['unknown', strings['availability.unknown']],
    ['queue', strings['availability.queue']],
    ['full', strings['availability.full']],
    ['home', strings['availability.home']],
    ['claim', strings['availability.home']],
  ])('%s, with nothing to press here: the reason stays, and where to go follows it', (mode, reason) => {
    gate.framed = true;
    for (const compact of [false, true]) {
      expect(show(<FreePlanAvailability mode={mode} compact={compact} />).links).toEqual([]);
      expect(screen.getAllByText(reason)).toHaveLength(1);
      expect(screen.getAllByText(strings['availability.noLinks'])).toHaveLength(1);
      cleanup();
    }
  });

  it('a failed first read is read again', () => {
    const refresh = vi.fn();
    show(<FreePlanAvailability mode="unknown" onRefresh={refresh} />);
    screen.getByRole('button', { name: strings['availability.retry'] }).click();
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});

describe('one line, under a title of the place\'s own', () => {
  it('no title and no button: the sentence and its links', () => {
    const seen = show(<FreePlanAvailability compact mode="unavailable" />);
    expect(screen.queryByText(strings['availability.title'])).toBeNull();
    expect(screen.getByText(strings['availability.unavailable'])).toBeInTheDocument();
    expect(seen).toEqual({ links: [GET], primary: 0 });
  });

  it('over Billing\'s own lists: the sentence alone, and nothing at all where there is nothing to say', () => {
    expect(show(<FreePlanAvailability compact here="plans" mode="unavailable" />).links).toEqual([]);
    expect(screen.getByText(strings['availability.unavailable'])).toBeInTheDocument();
    cleanup();
    show(<FreePlanAvailability compact here="plans" mode="choices" />);
    expect(document.body.textContent).toBe('');
  });

  it('under the paid offers: only the way to where the free server stands', () => {
    for (const mode of ['queue', 'status'] as const) {
      expect(show(<FreePlanAvailability compact here="offers" mode={mode} />)).toEqual({ links: [[strings['availability.status'], '/home?setup=1']], primary: 0 });
      expect(document.body.textContent).toBe(strings['availability.status']);
      cleanup();
    }
  });

  it('while the answer is read: the one line, no link that may change', () => {
    expect(show(<FreePlanAvailability compact mode="checking" />).links).toEqual([]);
    expect(screen.getByText(strings['availability.checking'])).toBeInTheDocument();
  });
});
