// The tab "Feed" of a Bot: it always stands, its number says how many questions wait, and in every case there is one way on. The same
// Feed beside the conversation: one button opens and closes it, this browser remembers it, and it is in the tab or at the side, never
// in both. What the cards themselves do is the Feed's own (pages/feed/beside.test.tsx); here a plain view stands in for it. The width
// a page needs for the side is measured in a browser (besideFeed.spec.ts).
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { act, renderHook } from '@testing-library/react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, fixtureWorld } from '@core';
import { backToFeed, besideOf, feedOfSide, feedTabOf } from './fromFeed';
import page from './page';
import { focusFeed, useFeedBeside } from './parts/InFeed';
import strings from './parts/InFeed.strings.en.json';
import pageStrings from './strings.en.json';

const host = vi.hoisted(() => ({ on: true }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  const View = ({ target, onTarget, end, menuAt }: { target: string; onTarget?: (target: string) => void; end?: ReactNode; menuAt?: HTMLElement | null }) => {
    const [computer = '', realm = '', bot = '', feed = 'none named'] = target.split('~');
    const key = `${computer}~${realm}~${bot}`;
    return (
      <>
        {end}
        {menuAt && createPortal(<button type="button">Menu of the Feed</button>, menuAt)}
        <p>{`Cards of ${bot}: ${feed}`}</p>
        <button type="button" onClick={() => onTarget?.(`${key}~feed_000l`)}>Another Feed</button>
        <button type="button" onClick={() => onTarget?.(key)}>In no Feed</button>
      </>
    );
  };
  return {
    ...kit,
    useContributions: (...a: Parameters<typeof kit.useContributions>) =>
      host.on ? { widgets: [], guideTopics: [], tileViews: [{ pageId: 'feed', id: 'beside', title: 'Feed', Component: View, href: '/feed' }] } : kit.useContributions(...a),
  };
});

const KEPT = 'hub.v3.pane.bots.feed-side';
beforeAll(async () => { await import('./view'); }, 30000);
// eslint-disable-next-line no-restricted-properties -- reads what the browser keeps of the person's choice
const kept = () => window.localStorage.getItem(KEPT);
// eslint-disable-next-line no-restricted-properties -- each test starts without a choice
beforeEach(() => { host.on = true; window.localStorage.removeItem(KEPT); });
afterEach(() => { vi.restoreAllMocks(); });

const REALM = fixtureWorld.realms[0]?.id ?? 'global';
const COMPUTER = fixtureWorld.computers[0]!.id;
const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = async (state: string, key: string, more = '&tab=feed', o: { realm?: string } = {}) => {
  const { router } = await renderPage(page, { state, ...o, path: `/bots?sel=${encodeURIComponent(key)}${more}` });
  return () => router.state.location.search as Record<string, unknown>;
};
const mine = (bot: string) => `${COMPUTER}~${REALM}~${bot}`;
const tab = (name: RegExp = /^Feed/) => screen.findByRole('tab', { name }, { timeout: 8000 });
const press = async (name: string) => userEvent.click(await screen.findByRole('button', { name }, { timeout: 8000 }));

describe('the tab', () => {
  it('stands right after Messages, with the questions this Bot has in its Feeds as its number', async () => {
    await open('beside', mine('support-desk'), '');
    expect(await tab()).toHaveAccessibleName('Feed 6 waiting');
    expect(screen.getAllByRole('tab').slice(0, 2).map((x) => x.textContent)).toEqual([pageStrings['tab.activity'], expect.stringMatching(/^Feed/)]);
  }, 30000);

  it.each([['a Bot in no Feed', 'beside', mine('scout')], ['an agent without Feeds', 'ready', CHIEF], ['a list that cannot be read', 'feedUnread', CHIEF]])('%s has it too, without a number', async (_, state, key) => {
    await open(state, key, '');
    expect(await tab()).toHaveAccessibleName(strings.row);
  }, 30000);

  it('a Hub without the Feed’s page has none, and its address shows Messages', async () => {
    host.on = false;
    await open('beside', mine('support-desk'));
    expect(await screen.findByRole('textbox', { name: /Message/ }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Feed/ })).toBeNull();
  }, 30000);
});

describe('what it shows', () => {
  it('the cards of this Bot; another Feed chosen there stands in the address', async () => {
    const at = await open('beside', mine('support-desk'));
    expect(await screen.findByText('Cards of support-desk: none named', undefined, { timeout: 8000 })).toBeInTheDocument();
    await press('Another Feed');
    expect(await screen.findByText('Cards of support-desk: feed_000l')).toBeInTheDocument();
    expect(at().feed).toBe('feed_000l');
  }, 30000);

  it('that it says which Feed it shows takes no keyboard; a press in it whose button is gone does', async () => {
    const at = await open('beside', mine('support-desk'));
    await screen.findByText('Cards of support-desk: none named', undefined, { timeout: 8000 });
    // `click()` of the element gives it no focus, as when the view names its Feed by itself.
    const names = () => act(() => screen.getByRole('button', { name: 'Another Feed' }).click());
    names();
    await waitFor(() => expect(at().feed).toBe('feed_000l'));
    expect(document.body).toHaveFocus();
    names();
    await waitFor(() => expect(screen.getByRole('region', { name: strings.row })).toHaveFocus());
  }, 30000);

  it('in none, and there is none: what a Feed is and one button, which begins one', async () => {
    const at = await open('besideNone', mine('support-desk'));
    expect(await screen.findByText(strings['none.body'], undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.put })).toBeNull();
    await press(strings.begin);
    expect(await screen.findByText('Cards of support-desk: new')).toBeInTheDocument();
    expect(at().feed).toBe('new');
  }, 30000);

  it('in none, but there are others: it can be put into one, and the list of them does not fall back to the first words', async () => {
    const at = await open('beside', mine('scout'));
    await press(strings.put);
    expect(await screen.findByText('Cards of scout: put')).toBeInTheDocument();
    await press('In no Feed');
    expect(at().feed).toBe('put');
    expect(screen.queryByText(strings['none.body'])).toBeNull();
  }, 30000);

  it('a Bot of another realm: says how many wait and where, and the button changes the Hub to that realm, on this tab', async () => {
    const at = await open('beside', mine('support-desk'), '&tab=feed', { realm: 'all' });
    expect(await screen.findByText('6 questions wait in CLI launch', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText(/^Cards of/)).toBeNull();
    await press('Open the Feed CLI launch');
    await waitFor(() => expect(at()).toMatchObject({ tab: 'feed', feed: 'feed_0001' }));
  }, 30000);

  it('a Bot of another computer: says which one, and that the Hub changes to it', async () => {
    await open('inFeed', CHIEF);
    expect(await screen.findByText('It is on atlas. The Hub changes to that computer when you open it.', undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open the Feed CLI launch' })).toBeInTheDocument();
  }, 30000);

  it('open to visitors: why it can’t be in one, and the way to change that', async () => {
    const at = await open('feedVisitors', CHIEF);
    await press(strings['visited.go']);
    await waitFor(() => expect(at().tab).toBe('link'));
  }, 30000);

  it('an agent that is too old: says so, with the restart that brings the new one', async () => {
    await open('ready', CHIEF);
    expect(await screen.findByText(/The agent on atlas is too old for the Feed\./, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Restart atlas/ })).toBeInTheDocument();
  }, 30000);

  it.each([['sharedNoneStopped', 'atlas is stopped. The Feed goes on when it runs.'], ['sharedAttention', 'atlas needs attention before the Feed can go on.']])('%s: its computer does not run: says so, with the way to the computer', async (state, words) => {
    await open(state, CHIEF);
    expect(await screen.findByText(words, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open atlas' })).toHaveAttribute('href', expect.stringContaining('/computers'));
    expect(screen.queryByText(strings['none.body'])).toBeNull();
  }, 30000);

  it('a list that cannot be read: says so, and tries again', async () => {
    await open('feedUnread', CHIEF);
    expect(await screen.findByText(strings.failed, undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  }, 30000);
});

describe('the ways to it', () => {
  it('the line over the chat box opens it at that Feed, and the keyboard goes to the tab', async () => {
    const at = await open('beside', mine('support-desk'), '');
    expect(await screen.findByText(/6 questions wait/, undefined, { timeout: 8000 })).toHaveTextContent('In the Feed CLI launch: 6 questions wait');
    await press('Open the Feed CLI launch');
    expect(await screen.findByText('Cards of support-desk: feed_0001')).toBeInTheDocument();
    expect(at()).toMatchObject({ tab: 'feed', feed: 'feed_0001' });
    await waitFor(async () => expect(await tab()).toHaveFocus());
  }, 30000);

  it('Details names each of its Feeds, and the one pressed is the one that opens', async () => {
    await open('beside', mine('support-desk'), '&details=1');
    const side = await screen.findByRole('complementary', { name: pageStrings['rail.details'] }, { timeout: 8000 });
    await userEvent.click(await within(side).findByRole('button', { name: 'Open the Feed API docs' }));
    expect(await screen.findByText('Cards of support-desk: feed_000l')).toBeInTheDocument();
  }, 30000);

  it('an address of before the tab, for a Bot in no Feed, leads to it: it says what a Feed is', async () => {
    const at = await open('beside', mine('scout'), '&details=feed');
    await waitFor(() => expect(at().tab).toBe('feed'), { timeout: 8000 });
    expect(await screen.findByText(strings['none.body'])).toBeInTheDocument();
    expect(kept()).toBeNull();
  }, 30000);

  it('what is written to the Bot stays while the tab is open', async () => {
    await open('beside', mine('support-desk'), '');
    await userEvent.type(await screen.findByRole('textbox', { name: /Message/ }, { timeout: 8000 }), 'half a line');
    await userEvent.click(await tab());
    await screen.findByText(/^Cards of/);
    await userEvent.click(await tab(new RegExp(`^${pageStrings['tab.activity']}`)));
    expect(await screen.findByRole('textbox', { name: /Message/ })).toHaveValue('half a line');
  }, 30000);
});

describe('beside the conversation', () => {
  const chat = () => screen.findByRole('textbox', { name: /Message/ }, { timeout: 8000 });
  const toggle = () => document.querySelector<HTMLElement>('[data-feed-toggle]');
  const opener = () => screen.findByRole('button', { name: strings.row }, { timeout: 8000 });
  const side = () => screen.queryByRole('complementary', { name: strings.row });
  const stands = () => waitFor(() => expect(side()).not.toBeNull(), { timeout: 8000 });
  const CARDS = /^Cards of/;
  /** The page with the Feed at the side, opened by its button (a page load that finds it open: besideFeed.spec.ts). */
  const opened = async (more = '') => {
    const at = await open('beside', mine('support-desk'), more);
    await userEvent.click(await opener());
    await stands();
    return at;
  };

  it('is closed until its button, which has the word, opens it; the keyboard goes with it, and what is written stays', async () => {
    await open('beside', mine('support-desk'), '');
    await userEvent.type(await chat(), 'half a line');
    expect(side()).toBeNull();
    expect(await opener()).toHaveTextContent(/^Feed$/);
    expect(toggle()).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle()!);
    expect(within(side()!).getByText(CARDS)).toBeInTheDocument();
    expect(side()).toHaveFocus();
    expect(toggle()).toHaveAccessibleName(strings.row);
    expect(toggle()).toHaveAttribute('aria-pressed', 'true');
    expect(kept()).toBe('1');
    expect(await chat()).toHaveValue('half a line');
    await userEvent.click(toggle()!);
    await waitFor(() => expect(side()).toBeNull());
    expect(toggle()).toHaveFocus();
    expect(kept()).toBe('0');
    expect(await chat()).toHaveValue('half a line');
  }, 30000);

  it('while it stands nothing is said of the Feed over the chat box', async () => {
    await opened();
    expect(screen.queryByText(/In the Feed/)).toBeNull();
    await userEvent.click(toggle()!);
    expect(await screen.findByText(/In the Feed/)).toBeInTheDocument();
  }, 30000);

  it('the tab shows it in full and closes the side; the button there brings it back', async () => {
    const at = await opened('&feed=feed_000l');
    await userEvent.click(await tab());
    await waitFor(() => expect(side()).toBeNull());
    expect(await screen.findAllByText(CARDS)).toHaveLength(1);
    await waitFor(() => expect(kept()).toBe('0'));
    await press(strings['side.show']);
    await stands();
    expect(screen.getAllByText(CARDS).map((el) => el.textContent)).toEqual(['Cards of support-desk: feed_000l']);
    expect(at().feed).toBe('feed_000l');
    expect(at().tab).toBeUndefined();
  }, 30000);

  it('its own button leads to the tab, at the Feed that is shown, and the keyboard goes to the tab', async () => {
    const at = await opened();
    const other = within(side()!).getByRole('button', { name: 'Another Feed' });
    await userEvent.click(other);
    await waitFor(() => expect(at().feed).toBe('feed_000l'));
    expect(other).toHaveFocus();
    await press(strings['side.tab']);
    await waitFor(() => expect(at()).toMatchObject({ tab: 'feed', feed: 'feed_000l' }));
    expect(side()).toBeNull();
    await waitFor(async () => expect(await tab()).toHaveFocus());
  }, 30000);

  it('the Feed’s own menu stands in its head, between the way to the tab and the button that closes it', async () => {
    await opened();
    const head = [strings['side.tab'], 'Menu of the Feed', strings['side.close']];
    const names = () => within(side()!).getAllByRole('button').map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
    await waitFor(() => expect(names().filter((n) => head.includes(n))).toEqual(head));
  }, 30000);

  it('Details takes its place while it is open and gives it back; its button takes the place of Details', async () => {
    await opened();
    const details = () => screen.queryByRole('complementary', { name: pageStrings['rail.details'] });
    const detailsButton = () => document.querySelector<HTMLElement>('[data-details-toggle]')!;
    await userEvent.click(detailsButton());
    await waitFor(() => expect(details()).not.toBeNull());
    expect(side()).toBeNull();
    await userEvent.click(detailsButton());
    await stands();
    await userEvent.click(detailsButton());
    await waitFor(() => expect(side()).toBeNull());
    await userEvent.click(await opener());
    await stands();
    expect(details()).toBeNull();
  }, 30000);

  it('Esc closes it where the keyboard is in it, and never from the chat box', async () => {
    await opened();
    await userEvent.type(await chat(), 'half a line{Escape}');
    expect(side()).not.toBeNull();
    within(side()!).getByRole('button', { name: 'Another Feed' }).focus();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(side()).toBeNull());
    expect(toggle()).toHaveFocus();
  }, 30000);

  it('a Bot in no Feed has no button for it', async () => {
    await open('beside', mine('scout'), '');
    await chat();
    expect(await tab()).toBeInTheDocument();
    expect(toggle()).toBeNull();
  }, 30000);

  it('an address of before the tab opens it at that Feed', async () => {
    const at = await open('beside', mine('support-desk'), `&details=${encodeURIComponent('feed~feed_000l')}`);
    await stands();
    expect(within(side()!).getByText('Cards of support-desk: feed_000l')).toBeInTheDocument();
    expect(at().details).toBeUndefined();
    expect(at().tab).toBeUndefined();
  }, 30000);

  it('while All realms is shown it stands beside a Bot of Global, and not beside one of a realm', async () => {
    await renderPage(page, { state: 'beside', realm: 'all', path: '/bots' });
    const can = (realm: string) => renderHook(() => useFeedBeside(`${COMPUTER}~${realm}~support-desk`), { wrapper: CoreQueryProvider }).result;
    const ofRealm = can(REALM);
    const ofGlobal = can('global');
    await waitFor(() => expect(ofGlobal.current).toBe(true));
    await waitFor(() => expect(ofRealm.current).toBe(false));
  }, 30000);

  it.each(['data-now', 'data-feed-place'])('the keyboard goes to what is asked where the Feed stands already (%s), and to the side while it is read', (mark) => {
    const pane = document.createElement('div');
    pane.innerHTML = '<aside data-feed-panel tabindex="-1"></aside>';
    document.body.append(pane);
    const panel = pane.querySelector('aside')!;
    focusFeed(pane, 'panel');
    expect(panel).toHaveFocus();
    panel.innerHTML = `<div ${mark} tabindex="-1"></div>`;
    focusFeed(pane, 'panel');
    expect(panel.firstElementChild).toHaveFocus();
    pane.remove();
  });
});

describe('its address', () => {
  it('everything else in it stays, and an old one names the same Feed', () => {
    expect(feedTabOf({ sel: 'a~b~c', list: '0', details: 'feed', tab: 'files', feed: 'x' }, 'f1')).toBe('/bots?sel=a%7Eb%7Ec&list=0&tab=feed&feed=f1');
    expect(besideOf({ sel: 'a~b~c', list: '0', details: '1', tab: 'feed', feed: 'x' }, 'f1')).toBe('/bots?sel=a%7Eb%7Ec&list=0&feed=f1');
    expect(feedTabOf({ sel: 'c' }, '')).toBe('/bots?sel=c&tab=feed');
    expect([feedOfSide('feed'), feedOfSide('feed~f1'), feedOfSide('1'), feedOfSide(undefined)]).toEqual(['', 'f1', null, null]);
  });
  it('the words in the place of an id are no Feed to go back to', () => {
    expect([backToFeed('feed', 'new'), backToFeed('feed', 'put'), backToFeed('feed', 'f1')]).toEqual(['/feed', '/feed', '/feed?feed=f1']);
  });
});
