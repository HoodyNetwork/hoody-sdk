// Vitest: a Bot the Feed opened (from=feed in the address) has "Back to the Feed", beside its approval and after it was answered.
// It leads to the entry it came from, by an id of letters, digits, "_" and "-" only; nothing else of the address becomes the target.
// Another Bot chosen on the page has no such way, and nothing changes without from=feed. A load that does not serve the Feed page
// shows the Bot as if the two words were not there. In the terminal: back.feed.term.test.tsx.
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import type { PageLink } from '@kit';
import agent from '@kit/agent/Conversation.strings.en.json';
import { backToFeed, leaveFeed } from './fromFeed';
import page from './page';
import strings from './strings.en.json';

// Each test says whether this load serves the Feed page; a page test has no shell, where every page counts as served.
const feedPage = vi.hoisted(() => ({ served: true }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, usePageLink: (id: string): PageLink | null => (id === 'feed' && !feedPage.served ? null : kit.usePageLink(id)) };
});
afterEach(() => { feedPage.served = true; });

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (extra: string, state?: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${extra}` });
const back = () => screen.queryByRole('link', { name: strings['bot.backToFeed'] });
const chief = () => screen.findByRole('heading', { name: 'Chief' });
const search = (router: { state: { location: { search: unknown } } }) => router.state.location.search as Record<string, unknown>;

describe('the way back to the Feed', () => {
  it('takes an id only as letters, digits, "_" and "-", 64 at most', () => {
    const long = 'a'.repeat(64);
    for (const [from, feed, to] of [
      ['feed', 'card-7', '/feed?feed=card-7'],
      ['feed', 'feed_000l', '/feed?feed=feed_000l'],
      ['feed', long, `/feed?feed=${long}`],
      ['feed', `${long}a`, '/feed'],
      ['feed', undefined, '/feed'],
      ['feed', '', '/feed'],
      ['feed', '//example.com/x', '/feed'],
      ['feed', 'a&sel=b', '/feed'],
      ['feed', 'a\nb', '/feed'],
      ['home', 'card-7', undefined],
      [undefined, 'card-7', undefined],
    ] as const) expect(backToFeed(from, feed), JSON.stringify([from, feed])).toBe(to);
  });

  it('another Bot leaves the two words of the Feed behind and nothing else', () => {
    expect(leaveFeed({ sel: 'a', tab: 'work', computer: 'c-atlas' }, 'b')).toBeUndefined();
    const left = new URL(leaveFeed({ sel: 'a', from: 'feed', feed: 'card-7', tab: 'work', computer: 'c-atlas' }, 'c~global~b')!, 'https://hub.example');
    expect(left.pathname).toBe('/bots');
    expect(Object.fromEntries(left.searchParams)).toEqual({ sel: 'c~global~b', tab: 'work', computer: 'c-atlas' });
  });
});

describe('a Bot opened from the Feed', () => {
  it('has the way back beside its approval, and still after the answer', async () => {
    // (With a task's request behind it, that one would stand there next, with a Deny of its own.)
    await open('&from=feed&feed=card-7', 'waitingApproveOnly');
    await chief();
    expect(back()?.getAttribute('href')).toMatch(/\/feed\?feed=card-7$/);
    const deny = await screen.findByRole('button', { name: new RegExp(`^${agent['agent.deny']}`) });
    await userEvent.click(deny);
    await waitFor(() => expect(screen.queryByRole('button', { name: new RegExp(`^${agent['agent.deny']}`) })).toBeNull());
    expect(back()).not.toBeNull();
  }, 30000);

  it('has it on the tasks as well, and with an id it does not take it leads to the Feed itself', async () => {
    await open('&tab=work&from=feed&feed=..%2Fvault', 'tasksWaiting');
    await chief();
    expect(back()?.getAttribute('href')).toMatch(/\/feed$/);
  }, 30000);

  it('loses it when another Bot is chosen; the rest of the address stays', async () => {
    const { router } = await open('&computer=c-atlas&from=feed&feed=card-7');
    await chief();
    expect(back()).not.toBeNull();
    // An open Bot has no list beside it: the way to another one is All Bots, by its Back.
    await userEvent.click(screen.getByRole('button', { name: 'Back to list' }));
    await waitFor(() => expect(search(router).sel).toBeUndefined());
    expect(search(router)).toMatchObject({ computer: 'c-atlas' });
    expect(search(router)).not.toHaveProperty('from');
    const other = await waitFor(() => {
      const row = [...document.querySelectorAll<HTMLElement>('tr[data-row-id^="c-atlas~"]')].find((r) => r.dataset['rowId'] !== CHIEF);
      expect(row).toBeTruthy();
      return row!;
    });
    await userEvent.click(other);
    await waitFor(() => expect(search(router).sel).toBe(other.dataset['rowId']));
    expect(search(router)).toMatchObject({ computer: 'c-atlas' });
    expect(search(router)).not.toHaveProperty('from');
    expect(search(router)).not.toHaveProperty('feed');
    await waitFor(() => expect(back()).toBeNull());
  }, 30000);

  it('nothing is there for a Bot opened any other way', async () => {
    await open('&feed=card-7');
    await chief();
    expect(back()).toBeNull();
  }, 30000);

  it('nothing is there while this load serves no Feed page: the Bot looks as it does without the two words', async () => {
    const shown = async () => {
      await chief();
      await screen.findByRole('button', { name: new RegExp(`^${agent['agent.deny']}`) });
      return [...document.querySelectorAll('h1, h2, h3, a, button, [role="tab"], pre')].map((el) => `${el.tagName} ${el.getAttribute('href') ?? ''} ${el.textContent}`);
    };
    await open('', 'waitingApprove');
    const plain = await shown();
    cleanup();
    feedPage.served = false;
    await open('&from=feed&feed=card-7', 'waitingApprove');
    expect(await shown()).toEqual(plain);
    expect(back()).toBeNull();
  }, 60000);
});
