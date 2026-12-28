// Vitest: links.aliases, a link that leads straight to a computer's Aliases. Followed from another view, it opens that computer's Ports &
// addresses with the section's heading focused, takes `at` out of the address, opens nothing and only reads. (The requests are noted
// where the Hub sends them: on sample data none reaches the network, so a browser test cannot see them.)
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor, within } from '@app/testing';
import { transport } from '@core/transport';
import { links } from './links';
import page from './page';
import strings from './strings.en.json';

const ATLAS = 'atlas.0000000000a1';
const WAIT = { timeout: 15_000 };
const LANDING_MS = 6_000;

/** The Computers page, with every request noted from here on. */
async function atList() {
  const { router } = await renderPage(page, { path: '/computers' });
  await screen.findAllByText('atlas', {}, WAIT);
  const sent: string[] = [];
  for (const how of ['fetch', 'hoody'] as const) {
    const real = transport()[how].bind(transport()) as (...a: unknown[]) => Promise<never>;
    vi.spyOn(transport(), how).mockImplementation((...a: unknown[]) => {
      const meta = a[a.length - 1] as { method: string; path: string };
      sent.push(`${meta.method} ${meta.path}`);
      return real(...a);
    });
  }
  const follow = async (path: string) => { await act(async () => { router.history.push(path); await router.load(); }); };
  const search = () => router.state.location.search as Record<string, unknown>;
  return { follow, search, sent };
}
const section = () => screen.findByRole('region', { name: strings['alias.title'] }, WAIT);
const heading = async () => within(await section()).getByRole('heading', { name: strings['alias.title'] });
const nothingOpen = () => {
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.queryByRole('alertdialog')).toBeNull();
};
/** The clock runs on past every try of a landing (parts/landing.ts): what it moves, it has moved by then. */
const landingTime = () => act(async () => { await vi.advanceTimersByTimeAsync(LANDING_MS); });
const heldClock = () => vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['setTimeout', 'clearTimeout'] });

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('computers: links.aliases', () => {
  it('opens that computer with the heading focused, and only reads', async () => {
    const { follow, search, sent } = await atList();
    await follow(links.aliases(ATLAS));
    await waitFor(async () => expect(await heading()).toHaveFocus(), WAIT);
    await waitFor(() => expect(search()).toEqual({ sel: ATLAS, tab: 'ports' }), WAIT);
    expect(screen.getByRole('tab', { name: strings['tab.ports'] })).toHaveAttribute('aria-selected', 'true');
    nothingOpen();
    // The aliases were read for it, so the note does see what is sent.
    expect(sent.some((x) => /alias/.test(x))).toBe(true);
    expect(sent.filter((x) => !/^(?:GET|HEAD) /.test(x))).toEqual([]);
  }, 60_000);

  it('a computer that is not listed: no other one is opened in its place', async () => {
    const { follow, sent } = await atList();
    sent.length = 0;
    heldClock();
    await follow(links.aliases('atlas.ffffffffffff'));
    await landingTime();
    expect(screen.queryByRole('region', { name: strings['alias.title'] })).toBeNull();
    expect(sent.filter((x) => /alias/.test(x))).toEqual([]);
    nothingOpen();
  }, 60_000);

  it('the tab without the section, and a section it does not have, move nothing', async () => {
    const { follow, search } = await atList();
    heldClock();
    await follow(`${links.ports(ATLAS)}&at=elsewhere`);
    const h = await heading();
    await landingTime();
    expect(h).not.toHaveFocus();
    expect(search().at).toBe('elsewhere');
    await follow(links.ports(ATLAS));
    await landingTime();
    expect(await heading()).not.toHaveFocus();
    // The same clock does move the link to the section.
    await follow(links.aliases(ATLAS));
    await landingTime();
    expect(await heading()).toHaveFocus();
  }, 60_000);
});
