// A Bot and its Feed, from the Bot's side: the line over the chat box, the row in Details, and that nothing is said where nothing
// is known (an agent without Feeds, Feeds switched off, a list that cannot be read).
import type * as Kit from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { botFeedsOf, feedsKnown, feedsWith } from './inFeed';
import page from './page';
import strings from './parts/InFeed.strings.en.json';
import pageStrings from './strings.en.json';

// The shell hands on the Feed page's view of one Bot; a page drawn alone has no shell, and without that view there is no tab to lead to.
vi.mock('@kit', async (orig) => ({
  ...(await orig<typeof Kit>()),
  useContributions: () => ({ widgets: [], guideTopics: [], tileViews: [{ pageId: 'feed', id: 'beside', title: 'Feed', Component: () => null, href: '/feed' }] }),
}));

beforeAll(async () => {
  await import('./view');
}, 30000);

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&details=1` });
const panel = () => screen.findByRole('complementary', { name: pageStrings['rail.details'] });

describe('what is read of the Feeds', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: 'f1', name: 'CLI launch', state: 'running', bots: ['chief', 'scout'], counts: { waiting: 5 }, attached: [{ bot: 'chief', waiting: 3 }, { bot: 'scout', waiting: 2 }], ...over });
  const asks = (over: Record<string, unknown>) => botFeedsOf({ feeds: [row(over)] })[0]?.asks;
  it('takes the names, the Bots and what each of them asks', () => {
    expect(botFeedsOf({ feeds: [row()] })).toEqual([{ id: 'f1', name: 'CLI launch', state: 'running', bots: ['chief', 'scout'], asks: { chief: 3, scout: 2 } }]);
  });
  it('an agent that counts only the whole Feed gives no Bot a number', () => {
    for (const attached of [undefined, null, [{ bot: 'chief' }], [{ bot: 'chief', waiting: -2 }, { waiting: 4 }, null]]) expect(asks({ attached })).toEqual({});
    expect(feedsWith(botFeedsOf({ feeds: [row({ attached: undefined })] }), 'chief').map((f) => f.waits)).toEqual([0]);
  });
  it('a Feed that does not run asks nothing, whatever its count says', () => {
    for (const state of ['paused', 'new']) expect(asks({ state })).toEqual({});
  });
  it('leaves out a row it cannot read, and takes no other answer for a list', () => {
    expect(botFeedsOf({ feeds: [null, row({ id: '' }), row({ bots: undefined }), row()] }).map((f) => f.id)).toEqual(['f1']);
    expect(() => botFeedsOf({})).toThrow();
    expect(() => botFeedsOf(null)).toThrow();
  });
  it('the Feed with the most questions comes first, and only those with this Bot', () => {
    const f = (id: string, bots: string[], n: number, state = 'running') => ({ id, name: id, state, bots, asks: Object.fromEntries(bots.map((b) => [b, n])) });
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
    expect(await screen.findByText(/3 questions wait/)).toHaveTextContent('In the Feed CLI launch: 3 questions wait');
    const [button] = await screen.findAllByRole('button', { name: 'Open the Feed CLI launch' });
    await userEvent.click(button!);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'feed', feed: 'cli-launch' }));
  }, 30000);

  it('names its Feed only while no question waits', async () => {
    await open('inFeedQuiet');
    const side = await panel();
    expect(await within(side).findByRole('button', { name: 'Open the Feed CLI launch' })).toHaveTextContent('CLI launch');
    expect(screen.queryByText(/questions? waits?$/)).toBeNull();
  }, 30000);

  it.each([['feedOther', 'put', 'put'], ['feedNone', 'begin', 'new']] as const)('%s: a quiet way into one in Details, and no line over the chat box', async (state, words, feed) => {
    const { router } = await open(state);
    const way = await within(await panel()).findByRole('button', { name: strings[words] });
    expect(screen.queryByText(/In the Feed/)).toBeNull();
    await userEvent.click(way);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ tab: 'feed', feed }));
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
