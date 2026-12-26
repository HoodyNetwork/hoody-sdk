// The first screen of a new Feed: the person's own Bot asks, what is really on the computer is offered, and a draft beside it
// grows with every tap. The sample engine (fixtures.ts) answers. What is offered is topics.test.ts's, the words are story.test.ts's.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent } from '@testing-library/react';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { aliasRoutes, answers, botsListRoute, chatListRoutes, fixtureWorld, reply, type FixtureRule } from '@core';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import first from './parts/First.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';
import { cardStands } from './testRig';

const SLOW = { timeout: 5000 };
const open = async (state: string, path = '/feed', rules: FixtureRule[] = []) => {
  await renderPage(page, { state, path, rules });
  // An empty computer offers examples, and none of those can "get better".
  await screen.findByText(state === 'firstEmpty' ? first.aboutExamples : first.about, undefined, SLOW);
  await expect.poll(() => choices().length, SLOW).toBeGreaterThan(0);
};
const choices = (): HTMLElement[] => { const list = document.querySelector<HTMLElement>('[data-feed-answers]'); return list ? within(list).queryAllByRole('button') : []; };
const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};
const sheet = (): HTMLElement => screen.getByRole('region', { name: first.sheet });
/** What is written, and what stands there faint because no answer has written it yet. */
const written = (): string[] => [...sheet().querySelectorAll('p:not([aria-hidden])')].map((p) => p.textContent);
const faint = (): string[] => [...sheet().querySelectorAll('p[aria-hidden]')].map((p) => p.textContent);
const asker = (): string => document.querySelector('[data-feed-who]')!.textContent;
const made = (state: string) => engineOf(state)!.feeds.map((f) => f.wire);

/** A computer with Bots and nothing else: no chat in a folder, and no address. */
const ONLY_BOTS = [reply(chatListRoutes.sessions, answers.ok({ items: [], meta: { total: 0 } })), reply(aliasRoutes.list, answers.ok({ data: { aliases: [] } }))];

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe('who asks, and what is offered', () => {
  it('the first Bot asks, about folders and an address that are there', async () => {
    await open('none');
    expect(asker()).toMatch(/^Support desk/);
    expect(choices().map((c) => c.textContent)).toEqual([expect.stringMatching(/^candle-shop/), expect.stringMatching(/^spring-market/), expect.stringMatching(/^candles\.hoody\.link/)]);
    expect(screen.getByText(first.free)).toBeVisible();
  });
  it('nothing hidden, private, of another realm or of a Bot’s own chats is named anywhere on the page', async () => {
    await open('none');
    for (const name of ['.config', 'api-keys', 'other-client', 'bots/scout', 'desk.hoody.link']) expect(document.body.textContent).not.toContain(name);
  });
  it('an empty computer: Hoody asks, and three small examples stand there', async () => {
    await open('firstEmpty');
    expect(asker()).toMatch(/^Hoody/);
    expect(choices().map((c) => c.textContent)).toEqual([`${first.menu}${first['menu.sub']}`, `${first.stall}${first['stall.sub']}`, `${first.move}${first['move.sub']}`]);
    expect(screen.getByText(first.freeNobody)).toBeVisible();
  });
  it('begun beside a Bot, that Bot asks', async () => {
    await open('besideNone', '/feed?begin=1&bot=scout');
    expect(asker()).toMatch(/^Scout/);
  });
  it('a Bot that others can write to does not ask: a Feed cannot take it', async () => {
    await open('besideNone', '/feed?begin=1&bot=front-desk');
    expect(asker()).toMatch(/^Support desk/);
  });
  it('a Bot can be what it is about; the one that asks is not offered', async () => {
    await open('none', '/feed', ONLY_BOTS);
    expect(choices().map((c) => c.textContent)).toEqual([`Release notes${first.bot}`, `Scout${first.bot}`, `${first.menu}${first['menu.sub']}`]);
    await press(/^Scout/);
    await press(first['need.message']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made('none')).toMatchObject([{ name: 'Scout', bots: ['support-desk', 'scout'], folder: '' }]);
  });
  it('one Bot and nothing else: it asks, examples stand there, and nothing speaks of names', async () => {
    const one = reply(botsListRoute, answers.ok({ items: fixtureWorld.realms.map((r) => ({ id: 'scout', name: 'Scout', realm: r.id, pending_gate: null })) }));
    await renderPage(page, { state: 'none', path: '/feed', rules: [one, ...ONLY_BOTS] });
    // What is on the computer is read first; until then no answer stands there.
    await expect.poll(() => choices().length, SLOW).toBe(3);
    expect(screen.getByText(first.freeNobody)).toBeVisible();
    expect(asker()).toMatch(/^Scout/);
    expect(choices().map((c) => c.textContent)).toEqual([`${first.menu}${first['menu.sub']}`, `${first.stall}${first['stall.sub']}`, `${first.move}${first['move.sub']}`]);
    expect(screen.queryByText(first.free)).toBeNull();
  });
});

describe('the draft', () => {
  it('is an example until Start, and shows faintly where the first answers lead', async () => {
    await open('none');
    expect(within(sheet()).getByText(first.example)).toBeVisible();
    expect(written()).toEqual([]);
    expect(faint()[0]).toMatch(/candle-shop$/);
    // Its first answer and one more: a day or a price that nobody chose does not stand there.
    expect(faint()).toHaveLength(2);
  });
  it('says where it goes in the end, and by which button; that button is only drawn', async () => {
    await open('none');
    const put = document.querySelector<HTMLElement>('[data-feed-put]')!;
    expect(put.textContent).toContain(first.into);
    expect(put.querySelector('[inert]')).toHaveTextContent(strings['made.put']);
    expect(within(sheet()).queryByRole('button')).toBeNull();
  });
  it('a phone says once what a Feed is, with the first question', async () => {
    await open('none');
    expect(screen.getByText(first.how)).toBeVisible();
    await press(/^candle-shop/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    await expect.poll(() => document.querySelector('[data-feed-place]')?.textContent, SLOW).not.toContain(first.how);
  });
  it('the answer under the mouse shows what it would write', async () => {
    await open('none');
    await cardStands();
    // A mouse that moved: one that only rests while the answers glide under it says nothing (FeedCard.tsx).
    fireEvent.pointerMove(choices()[1]!, { pointerType: 'mouse', movementX: 4 });
    await expect.poll(() => faint()[0]).toMatch(/spring-market$/);
  });
  it('every tap writes one line, Back takes it away, and nothing is made before the third', async () => {
    await open('none');
    await press(/^candle-shop/);
    await expect.poll(written).toEqual(['candle-shop']);
    await press(first['need.page']);
    await expect.poll(written).toEqual(['candle-shop', first['need.page']]);
    // The kind of the draft is known now, so what comes next is said to everybody.
    expect(within(sheet()).getByText(first['page.a'])).toBeVisible();
    await press('Back');
    await expect.poll(written).toEqual(['candle-shop']);
    expect(made('none')).toEqual([]);
    await press(first['need.plan']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    // The same draft stands beside Start, still an example, and nothing is started.
    expect(written()).toEqual(['candle-shop', first['need.plan'], first['when.never']]);
    expect(within(sheet()).getByText(first.example)).toBeVisible();
    expect(made('none')).toMatchObject([{ state: 'new' }]);
  });
  it('an example goes on with its own questions', async () => {
    await open('firstEmpty');
    await press(new RegExp(`^${first.stall}`));
    await screen.findByText(first['stall.need'], undefined, SLOW);
    await press(first['stall.need.b']);
    await screen.findByText(first['stall.last'], undefined, SLOW);
    await press(first['stall.last.b']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made('firstEmpty')).toMatchObject([{ name: first.stall, goal: [first.stall, first['stall.need.b'], first['stall.last.b']].join('\n'), bots: [], folder: '' }]);
    expect(within(sheet()).getByText(first['stall.a'])).toBeVisible();
  });
});

it('the agent refuses the Bot that asks, for others can write to it: said, the next Bot asks, and the same answer makes the Feed', async () => {
  await open('none');
  // Opened since the page read who is open.
  engineOf('none')!.open.add('support-desk');
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(/^Support desk is open to visitors/, undefined, SLOW)).toBeVisible();
  expect(made('none')).toEqual([]);
  await expect.poll(asker).toMatch(/^Release notes/);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'candle-shop', bots: ['release-notes'] }]);
});

it('no model is ready: words typed as the third answer are kept, also over a look back', async () => {
  await open('noModel');
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(strings['card.own']);
  await userEvent.type(await screen.findByRole('textbox', { name: strings['card.ownLabel'] }), 'Friday before noon');
  await press(strings['card.next']);
  await expect.poll(() => document.querySelector('[data-feed-card]')?.textContent, SLOW).toContain(strings['stand.signedOut']);
  expect(made('noModel')).toEqual([]);
  await press(strings['keys.back']);
  await press(first['need.page']);
  expect(await screen.findByRole('textbox', { name: strings['card.ownLabel'] }, SLOW)).toHaveValue('Friday before noon');
});

it('begun beside a Bot while the Bots cannot be read: that Bot is in the Feed all the same', async () => {
  await open('besideNone', '/feed?begin=1&bot=scout', [reply(botsListRoute, answers.refused(403, 'FORBIDDEN'))]);
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('besideNone').at(-1)).toMatchObject({ name: 'candle-shop', bots: ['scout'] });
});

it('the agent refuses the folder, for it is gone: said, and the same answer makes the Feed without a folder', async () => {
  // Once: the folder was deleted since a chat worked in it. What is asked after that, the sample agent answers.
  await open('none', '/feed', [{ ...reply(routes.create, answers.refused(400, 'bad_request', { field: 'folder' })), times: 1 }]);
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(first.noFolder, undefined, SLOW)).toBeVisible();
  expect(screen.queryByText(strings['start.folderRefused'])).toBeNull();
  expect(made('none')).toEqual([]);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'candle-shop', folder: '' }]);
});

it('after a folder that is gone another one is chosen: nobody refused that one, so it is in the Feed', async () => {
  await open('none', '/feed', [{ ...reply(routes.create, answers.refused(400, 'bad_request', { field: 'folder' })), times: 1 }]);
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(first['when.never']);
  expect(await screen.findByText(first.noFolder, undefined, SLOW)).toBeVisible();
  await press('Back');
  await press('Back');
  // What was refused is not said beside another choice.
  await expect.poll(() => screen.queryByText(first.noFolder), SLOW).toBeNull();
  await press(/^spring-market/);
  await press(first['need.page']);
  await press(first['when.never']);
  await screen.findByText(first.ready, undefined, SLOW);
  expect(made('none')).toMatchObject([{ name: 'spring-market', folder: '/home/user/spring-market' }]);
});

it('words written for one thing never stand in the field for another, and are there again with the first', async () => {
  const words = 'Before the market opens';
  const field = () => screen.queryByRole('textbox');
  await open('none');
  await press(/^candle-shop/);
  await press(first['need.page']);
  await press(strings['card.own']);
  await userEvent.type(await screen.findByRole('textbox', undefined, SLOW), words);
  await press('Back');
  await press('Back');
  await press(/^spring-market/);
  await press(first['need.page']);
  await screen.findByText(first.when, undefined, SLOW);
  expect(field()).toBeNull();
  await press('Back');
  await press('Back');
  await press(/^candle-shop/);
  await press(first['need.page']);
  await screen.findByText(first.when, undefined, SLOW);
  expect(field()).toHaveValue(words);
});
