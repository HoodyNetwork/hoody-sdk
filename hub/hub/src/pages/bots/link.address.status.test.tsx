// Vitest: the Link tab's lasting address status, beside the Bot address: "Online" while the API's own check of the link
// says its address answers (and the change that opened it has reached its server), "Getting ready" while the name
// spreads, "Not working" when it is blocked or its setup hit a problem (the step line says to contact support), and the
// link's own state (Link on, Link off) when the API cannot say or the link is off or not open to visitors: the page never
// claims what the API did not report.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { resetLinkWritesForTests } from './data';
import { JUST_LIVE_MS } from './logic';
import page from './page';
import linkWords from './parts/link/Link.strings.en.json';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
afterEach(() => {
  vi.useRealTimers();
  resetLinkWritesForTests();
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
// The terminal frames' clock: the fixture's just-live address started answering 15 s before it.
const LIVE_NOW = Date.UTC(2026, 10, 11, 9, 0, 0);

/** The address row: the address itself and, under it, its one state. */
async function caption(state?: string): Promise<HTMLElement> {
  await renderPage(page, { ...(state ? { state } : {}), path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });
  await screen.findAllByText(/my-app-bot/);
  const head = await screen.findByRole('heading', { name: strings['linkGlance.title'] });
  const address = head.closest('section')?.querySelector('[data-bot-address]') as HTMLElement;
  return address.parentElement?.parentElement as HTMLElement;
}
const ADDRESS_WORDS = [linkWords.working, linkWords.gettingReady, linkWords.notWorking] as const;
/** The status the caption says, after waiting for the address read to settle on `want`. */
async function says(state: string | undefined, want: string): Promise<HTMLElement> {
  const c = await caption(state);
  expect(await within(c).findByText(want, undefined, { timeout: 10000 })).toBeInTheDocument();
  expect([...c.querySelectorAll('[data-row-state]')].map((x) => x.textContent)).toEqual([want]);
  return c;
}

describe('Link tab: the lasting address status', () => {
  it('ready, an older link: Online, and no passing line beside it', async () => {
    await says('linkAddressReadyOld', linkWords.working);
    expect(screen.queryByText(/Your link is live/)).toBeNull();
    expect(screen.queryByText(/Getting your link ready/)).toBeNull();
  });

  it('the shot\'s own link: Online', async () => {
    await says('linkAddressWorking', linkWords.working);
  });

  it('just ready: Online, with the passing "live" line under the address', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    await says('linkAddressLive', linkWords.working);
    expect(await screen.findByText(/Your link is live/)).toBeInTheDocument();
  });

  it('still Online once the "live" line is gone', async () => {
    vi.useFakeTimers({ now: LIVE_NOW + JUST_LIVE_MS, toFake: ['Date'] });
    await says('linkAddressLive', linkWords.working);
    expect(screen.queryByText(/Your link is live/)).toBeNull();
  });

  it('pending: Getting ready, the sentence said once on the share step', async () => {
    await says('linkAddressPending', linkWords.gettingReady);
    expect(await screen.findAllByText(strings['link.address.pending'])).toHaveLength(1);
  });

  it('blocked: Not working, and the step line says to contact support', async () => {
    await says('linkAddressFailed', linkWords.notWorking);
    expect(await screen.findAllByText(strings['link.address.failed'])).toHaveLength(1);
    expect(screen.getByRole('link', { name: strings['link.contactSupport'] })).toBeInTheDocument();
  });

  it('setup hit a problem while the address spreads: Not working, with the support line', async () => {
    await says('linkAddressStalled', linkWords.notWorking);
    expect(await screen.findAllByText(strings['link.address.stalled'])).toHaveLength(1);
    expect(screen.getByRole('link', { name: strings['link.contactSupport'] })).toBeInTheDocument();
  });

  it('the API cannot say (unknown): the link state only, nothing about the address', async () => {
    const c = await says('linkAddressUnknown', linkWords.on);
    for (const word of ADDRESS_WORDS) expect(within(c).queryByText(word)).toBeNull();
  });

  it('answers, but the change that opened the link has not reached its server yet: not Online', async () => {
    const c = await says('linkAddressReadyApplying', linkWords.on);
    for (const word of ADDRESS_WORDS) expect(within(c).queryByText(word)).toBeNull();
  });

  it('a link read only from the list (no address read): the link state only', async () => {
    const c = await says(undefined, linkWords.on);
    for (const word of ADDRESS_WORDS) expect(within(c).queryByText(word)).toBeNull();
  });

  it('a link that is off: Link off, even with an address that answers', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    const c = await says('linkAddressLiveOff', linkWords.off);
    for (const word of ADDRESS_WORDS) expect(within(c).queryByText(word)).toBeNull();
  });

  it('the newer read shows the link private (changed elsewhere): nothing about the address', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    const c = await caption('linkAddressLiveNowPrivate');
    for (const word of ADDRESS_WORDS) expect(within(c).queryByText(word)).toBeNull();
  });
});
