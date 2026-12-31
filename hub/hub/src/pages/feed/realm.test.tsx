// The Feed with All realms shown: the Feeds of Global, also for an account that has no realm at all. Whoever has realms reads in one
// line that a realm's own Feeds show once it is picked. Which realm each call names is realm.live.test.tsx's.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import pickStrings from '@app/PickRealm.strings.en.json';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { answers, botsListRoute, chatListRoutes, fixtureWorld, realmsFixture, reply, type FixtureRule } from '@core';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import first from './parts/First.strings.en.json';
import strings from './strings.en.json';
import { cardStands } from './testRig';

const SLOW = { timeout: 5000 };
const FIRST = 'Installs are flat. Start with a landing page?';
/** The sample's Bots, in Global. */
const GLOBAL_BOTS = reply(botsListRoute, answers.ok({
  items: [{ id: 'support-desk', name: 'Support desk' }, { id: 'release-notes', name: 'Release notes' }].map((b) => ({ ...b, realm: 'global', pending_gate: null })),
}));
const ONLY_BOTS = [reply(chatListRoutes.sessions, answers.ok({ items: [], meta: { total: 0 } }))];
const NO_REALM = realmsFixture([]);
const open = (state: string, rules: FixtureRule[] = [], path = '/feed') => renderPage(page, { state, path, realm: 'all', rules: [...rules, GLOBAL_BOTS] });
const line = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-feed-realm]');
const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};

beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe('an account without a realm', () => {
  it('its Feed is there with the question that waits, and nothing asks for a realm', async () => {
    await open('running', NO_REALM);
    expect(await screen.findByText(FIRST, undefined, SLOW)).toBeVisible();
    expect(screen.queryByText(strings['realm.title'])).toBeNull();
    expect(line()).toBeNull();
  });
  it('no Feed yet: its own Bot asks the first questions, and the Feed is made', async () => {
    await open('none', [...NO_REALM, ...ONLY_BOTS]);
    expect(await screen.findByText('What should Support desk work on?', undefined, SLOW)).toBeVisible();
    expect(document.querySelector('[data-feed-who]')).toHaveTextContent(/^Support desk/);
    expect(line()).toBeNull();
    // The other Bot can only be chosen to ask: no answer is proposed.
    for (const b of screen.queryAllByRole('button', { name: /^Release notes/ })) expect(b).toHaveAttribute('data-feed-bot', 'release-notes');
    expect(document.querySelector('[data-feed-answers]')).toBeNull();
    await cardStands();
    await userEvent.type(screen.getByRole('textbox', { name: strings['begin.words'] }), 'Release notes{Enter}');
    await press(first['need.message']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(engineOf('none')!.feeds.map((f) => f.wire)).toMatchObject([{ name: 'Release notes', bots: ['support-desk'] }]);
  });
});

describe('All realms, and the account has realms', () => {
  it('the same page, and one line over it says how a realm’s own Feeds show', async () => {
    await open('running');
    expect(await screen.findByText(FIRST, undefined, SLOW)).toBeVisible();
    expect(line()).toHaveTextContent(strings['realm.title']);
    expect(screen.queryByText(strings['realm.body'])).toBeNull();
    // The first button is the mark that explains; the realms come behind it.
    await userEvent.click(within(line()!).getAllByRole('button')[0]!);
    expect(await screen.findByText(strings['realm.body'])).toBeInTheDocument();
  });
  it('the realms stand in that line: one press shows that realm', async () => {
    const setRealm = vi.fn();
    const realm = fixtureWorld.realms[0]!;
    await renderPage(page, { state: 'running', path: '/feed', realm: 'all', rules: [GLOBAL_BOTS], shell: { realms: [], realmId: 'all', computers: [], setRealm } });
    expect(await screen.findByText(FIRST, undefined, SLOW)).toBeVisible();
    const group = await within(line()!).findByRole('group', { name: pickStrings.pick }, SLOW);
    await userEvent.click(within(group).getByRole('button', { name: realm.name }));
    expect(setRealm.mock.calls).toEqual([[realm.id]]);
  });
  it('no Feed yet: the first questions are asked there too', async () => {
    await open('none');
    expect(await screen.findByText('What should Support desk work on?', undefined, SLOW)).toBeVisible();
    expect(line()).toBeVisible();
  });
  it('the card alone, as in a Board: no line', async () => {
    await open('running', [], '/feed?view=card');
    expect(await screen.findByText(FIRST, undefined, SLOW)).toBeVisible();
    expect(line()).toBeNull();
  });
  it.each([['off', 'The Feed is switched off on this computer.'], ['old', "This computer's agent is too old for the Feed."]])('%s: that is said first, and no line', async (state, words) => {
    await open(state);
    expect(await screen.findByText(words, undefined, SLOW)).toBeVisible();
    expect(line()).toBeNull();
  });
});

describe('one realm', () => {
  it('its Feeds as before, and no line', async () => {
    await renderPage(page, { state: 'running', path: '/feed' });
    expect(await screen.findByText(FIRST, undefined, SLOW)).toBeVisible();
    expect(line()).toBeNull();
  });
});
