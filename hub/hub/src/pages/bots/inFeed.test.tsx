// A Bot and its Feed, from the Bot's side: the line over the chat box, the row in Details, and that nothing is said where nothing
// is known (an agent without Feeds, Feeds switched off, a list that cannot be read).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it } from 'vitest';
import { botFeedsOf, feedsKnown, feedsWith } from './inFeed';
import page from './page';
import { InFeedRow } from './parts/InFeed';
import strings from './parts/InFeed.strings.en.json';
import pageStrings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&details=1` });
const panel = () => screen.findByRole('complementary', { name: pageStrings['rail.details'] });

describe('what is read of the Feeds', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: 'f1', name: 'Candle shop', state: 'running', bots: ['chief'], counts: { waiting: 3 }, ...over });
  it('takes the names, the Bots and what waits', () => {
    expect(botFeedsOf({ feeds: [row()] })).toEqual([{ id: 'f1', name: 'Candle shop', state: 'running', bots: ['chief'], waits: 3 }]);
  });
  it('a Feed that does not run asks nothing, whatever its count says', () => {
    expect(botFeedsOf({ feeds: [row({ state: 'paused' }), row({ state: 'new' })] }).map((f) => f.waits)).toEqual([0, 0]);
  });
  it('leaves out a row it cannot read, and takes no other answer for a list', () => {
    expect(botFeedsOf({ feeds: [null, row({ id: '' }), row({ bots: undefined }), row({ counts: { waiting: -2 } })] }).map((f) => f.waits)).toEqual([0]);
    expect(() => botFeedsOf({})).toThrow();
    expect(() => botFeedsOf(null)).toThrow();
  });
  it('the Feed with the most questions comes first, and only those with this Bot', () => {
    const f = (id: string, bots: string[], waits: number, state = 'running') => ({ id, name: id, state, bots, waits });
    expect(feedsWith([f('a', ['chief'], 1), f('b', ['scout'], 9), f('c', ['chief'], 4)], 'chief').map((x) => x.id)).toEqual(['c', 'a']);
    // None of them asks: one that runs goes before one that stands still, and one never started comes last.
    expect(feedsWith([f('new', ['chief'], 0, 'new'), f('paused', ['chief'], 0, 'paused'), f('runs', ['chief'], 0)], 'chief').map((x) => x.id)).toEqual(['runs', 'paused', 'new']);
  });
  it('an answer that was only lost takes nothing away; one that refuses does', () => {
    const data = botFeedsOf({ feeds: [row()] });
    const failed = (error: unknown) => feedsKnown({ data, isError: true, error });
    expect(feedsKnown({ data, isError: false, error: null })).toBe(data);
    for (const lost of [new Error('no connection'), { status: 503 }, { status: 502 }, { status: 429 }, { status: 408 }]) expect(failed(lost)).toBe(data);
    for (const refused of [{ status: 409, code: 'feeds_off' }, { status: 403 }, { status: 404 }]) expect(failed(refused)).toBeNull();
    expect(feedsKnown({ data: undefined, isError: true, error: { status: 503 } })).toBeNull();
  });
});

describe('on the Bot’s page', () => {
  it('says how many questions wait in its Feed, and the button leads there', async () => {
    const { router } = await open('inFeed');
    expect(await screen.findByText(/3 questions wait/)).toHaveTextContent('In the Feed Candle shop: 3 questions wait');
    const [button] = await screen.findAllByRole('button', { name: 'Open the Feed Candle shop' });
    await userEvent.click(button!);
    await waitFor(() => expect(router.state.location.pathname).toBe('/feed'));
    expect((router.state.location.search as Record<string, unknown>).feed).toBe('candle-shop');
  }, 30000);

  it('names its Feed only while no question waits', async () => {
    await open('inFeedQuiet');
    const side = await panel();
    expect(await within(side).findByRole('button', { name: 'Open the Feed Candle shop' })).toHaveTextContent('Candle shop');
    expect(screen.queryByText(/questions? waits?$/)).toBeNull();
  }, 30000);

  it.each([['feedOther', 'put', 'settings'], ['feedNone', 'begin', undefined]] as const)('%s: a quiet way into one in Details, and no line over the chat box', async (state, words, sheet) => {
    const { router } = await open(state);
    const way = await within(await panel()).findByRole('button', { name: strings[words] });
    expect(screen.queryByText(/In the Feed/)).toBeNull();
    await userEvent.click(way);
    await waitFor(() => expect(router.state.location.pathname).toBe('/feed'));
    expect((router.state.location.search as Record<string, unknown>).sheet).toBe(sheet);
  }, 30000);

  it('a Bot of Global while All realms is shown: the way leads to the Feed, whose page then shows those of Global', async () => {
    // The row alone: the sample's one Bot of Global is open to visitors, and such a Bot has no way whichever realm is shown.
    const Row = () => <><h1>Bots</h1><InFeedRow botKey="c-cinder~global~relay" visitors={false} /></>;
    const { router } = await renderPage({ ...page, load: () => Promise.resolve({ default: Row }) }, { state: 'feedNone', realm: 'all', path: '/bots' });
    await userEvent.click(await screen.findByRole('button', { name: strings.begin }, { timeout: 5000 }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/feed'));
    expect(router.state.location.search).toMatchObject({ begin: expect.anything() as unknown, bot: 'relay' });
    expect((router.state.location.search as Record<string, unknown>).open_realm).toBeUndefined();
  }, 30000);

  it('a Bot of Global while one realm is shown: no way to a Feed, for the page shows that realm’s', async () => {
    await renderPage(page, { state: 'feedNone', path: `/bots?sel=${encodeURIComponent('c-cinder~global~relay')}&details=1` });
    const side = await panel();
    await within(side).findByText(pageStrings['rail.link']);
    await screen.findByRole('textbox', { name: /Message/ });
    expect(within(side).queryByText(strings.row)).toBeNull();
    expect(screen.queryByRole('button', { name: strings.begin })).toBeNull();
  }, 30000);

  it('a Bot open to visitors: says why it can’t be in one, and offers no way', async () => {
    await open('feedVisitors');
    const side = await panel();
    expect(await within(side).findByText(strings.visitors)).toBeInTheDocument();
    expect(within(side).queryByRole('button', { name: strings.put })).toBeNull();
  }, 30000);

  it.each([['an agent without Feeds', 'linkPrivate'], ['Feeds switched off there, or a list that cannot be read', 'feedUnread']])('%s: not a word of them', async (_, state) => {
    await open(state);
    const side = await panel();
    await within(side).findByText(pageStrings['rail.link']);
    // The reads have answered by now: the conversation, which waits for as many of them, is there.
    await screen.findByRole('textbox', { name: /Message/ });
    expect(within(side).queryByText(strings.row)).toBeNull();
    expect(screen.queryByText(/In the Feed/)).toBeNull();
  }, 30000);
});
