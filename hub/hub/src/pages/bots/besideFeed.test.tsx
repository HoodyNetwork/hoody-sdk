// The place the Bot's page gives the Feed beside the conversation: one button opens and closes it, it and Details are never open
// together, and what is written to the Bot stays. What the panel shows is the Feed's own (pages/feed/beside.test.tsx); here a plain
// view stands in for it.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import { renderHook } from '@testing-library/react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { CoreQueryProvider, fixtureWorld } from '@core';
import page from './page';
import { focusFeed, useFeedBeside } from './parts/InFeed';
import strings from './parts/InFeed.strings.en.json';
import pageStrings from './strings.en.json';

const host = vi.hoisted(() => ({ on: true }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  const View = ({ target, onTarget }: { target: string; onTarget?: (target: string) => void }) => {
    const [computer = '', realm = '', bot = '', feed = 'none named'] = target.split('~');
    return (
      <>
        <button type="button">{`An answer for ${bot}`}</button>
        <button type="button" onClick={() => onTarget?.(`${computer}~${realm}~${bot}~feed_000l`)}>{`Another than ${feed}`}</button>
      </>
    );
  };
  return {
    ...kit,
    useContributions: (...a: Parameters<typeof kit.useContributions>) =>
      host.on ? { widgets: [], guideTopics: [], tileViews: [{ pageId: 'feed', id: 'beside', title: 'Feed', Component: View, href: '/feed' }] } : kit.useContributions(...a),
  };
});

beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { host.on = true; });
afterEach(() => { vi.restoreAllMocks(); });

const REALM = fixtureWorld.realms[0]?.id ?? 'global';
const COMPUTER = fixtureWorld.computers[0]!.id;
const open = (bot = 'support-desk', more = '') => renderPage(page, { state: 'beside', path: `/bots?sel=${encodeURIComponent(`${COMPUTER}~${REALM}~${bot}`)}${more}` });
const chat = () => screen.findByRole('textbox', { name: /Message/ }, { timeout: 5000 });
const toggle = () => document.querySelector<HTMLElement>('[data-feed-toggle]')!;
const feed = () => screen.queryByRole('complementary', { name: strings.row });

describe('the Feed beside the conversation', () => {
  it('its button says how many questions wait, opens it and closes it, and the keyboard goes with it', async () => {
    const { router } = await open();
    await chat();
    // Of both its Feeds.
    expect(toggle()).toHaveAccessibleName('Show the Feed beside the conversation: 5 questions wait');
    expect(toggle()).toHaveTextContent('Feed5');
    await userEvent.click(toggle());
    expect(within(feed()!).getByRole('button', { name: 'An answer for support-desk' })).toBeInTheDocument();
    expect(feed()).toHaveFocus();
    expect((router.state.location.search as Record<string, unknown>).details).toBe('feed');
    expect(toggle()).toHaveAccessibleName(strings.close);
    await userEvent.click(toggle());
    await waitFor(() => expect(feed()).toBeNull());
    expect(toggle()).toHaveFocus();
  }, 30000);

  it('the keyboard goes to the question where the Feed stands already, and to the panel while it is read', () => {
    const pane = document.createElement('div');
    pane.innerHTML = '<aside data-feed-panel tabindex="-1"></aside>';
    document.body.append(pane);
    const panel = pane.querySelector('aside')!;
    focusFeed(pane, 'panel');
    expect(panel).toHaveFocus();
    panel.innerHTML = '<div data-feed-place tabindex="-1"></div>';
    focusFeed(pane, 'panel');
    expect(panel.firstElementChild).toHaveFocus();
    pane.remove();
  });

  it('what is written to the Bot stays while it opens and closes', async () => {
    await open();
    await userEvent.type(await chat(), 'half a line');
    await userEvent.click(toggle());
    expect(feed()).not.toBeNull();
    expect(await chat()).toHaveValue('half a line');
    await userEvent.click(within(feed()!).getByRole('button', { name: strings.close }));
    await waitFor(() => expect(feed()).toBeNull());
    expect(await chat()).toHaveValue('half a line');
  }, 30000);

  it('it and Details take the same place: one of them is open', async () => {
    await open('support-desk', '&details=1');
    await chat();
    const details = () => screen.queryByRole('complementary', { name: pageStrings['rail.details'] });
    await waitFor(() => expect(details()).not.toBeNull());
    await userEvent.click(toggle());
    expect(details()).toBeNull();
    expect(feed()).not.toBeNull();
  }, 30000);

  it('the line over the chat box opens it, and goes while it is open', async () => {
    await open();
    await userEvent.click(await screen.findByRole('button', { name: 'Open the Feed Candle shop' }));
    expect(feed()).not.toBeNull();
    expect(screen.queryByText(/In the Feed/)).toBeNull();
  }, 30000);

  it('a Bot in two Feeds: what is pressed is what opens, and the way to the Feed’s page leads to the same one', async () => {
    const { router } = await open('support-desk', '&details=1');
    const at = () => router.state.location.search as Record<string, unknown>;
    await chat();
    // The line names the one with the most questions, Details names both.
    expect(await screen.findByText(/3 questions wait/)).toHaveTextContent('In the Feed Candle shop: 3 questions wait');
    await userEvent.click(await within(screen.getByRole('complementary', { name: pageStrings['rail.details'] })).findByRole('button', { name: 'Open the Feed Reading club' }));
    expect(within(feed()!).getByRole('button', { name: 'Another than feed_000l' })).toBeInTheDocument();
    expect(at().details).toBe('feed~feed_000l');
    await userEvent.click(within(feed()!).getByRole('button', { name: strings.close }));
    await waitFor(() => expect(feed()).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name: 'Open the Feed Candle shop' }));
    // Another one is chosen in the panel: the address knows it, and the keyboard stays where it is.
    const other = within(feed()!).getByRole('button', { name: 'Another than feed_0001' });
    await userEvent.click(other);
    await waitFor(() => expect(at().details).toBe('feed~feed_000l'));
    expect(other).toHaveFocus();
    await userEvent.click(within(feed()!).getByRole('button', { name: strings.page }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/feed'));
    expect(at().feed).toBe('feed_000l');
  }, 30000);

  it('a Bot in no Feed has the button with its word alone', async () => {
    await open('scout');
    await chat();
    expect(toggle()).toHaveAccessibleName(strings.beside);
    expect(toggle()).toHaveTextContent(/^Feed$/);
  }, 30000);

  it('while All realms is shown it stands beside a Bot of Global, and not beside one of a realm', async () => {
    await renderPage(page, { state: 'beside', realm: 'all', path: '/bots' });
    const can = (realm: string) => renderHook(() => useFeedBeside(`${COMPUTER}~${realm}~support-desk`), { wrapper: CoreQueryProvider }).result;
    const ofRealm = can(REALM);
    const ofGlobal = can('global');
    await waitFor(() => expect(ofGlobal.current).toBe(true));
    expect(ofRealm.current).toBe(false);
  }, 30000);

  it('a Hub without the Feed’s page has no button', async () => {
    host.on = false;
    await open();
    await chat();
    expect(toggle()).toBeNull();
  }, 30000);
});
