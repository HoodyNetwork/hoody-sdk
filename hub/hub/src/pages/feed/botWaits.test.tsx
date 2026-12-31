// A Feed for one's own Bot on a computer whose agent is not signed in to Hoody. Wrong once: the page said "try again in a moment",
// swapped the Bot for another one without a word, and the next press made the Feed without it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import signIn from '@app/agentSignIn.strings.en.json';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, reply, type FixtureRule } from '@core';
import type * as Core from '@core';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { nameOf } from './parts/AboutFields';
import first from './parts/First.strings.en.json';
import making from './parts/Making.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';
import { cardStands } from './testRig';

const w = vi.hoisted(() => ({ signIns: 0, works: true, onSignIn: () => undefined as void }));
vi.mock('@core', async (original) => ({
  ...(await original<typeof Core>()),
  signInAgent: () => {
    w.signIns++;
    if (w.works) w.onSignIn();
    return Promise.resolve(w.works ? { kind: 'signedIn' } : { kind: 'refused', reason: 'refused' });
  },
}));

const SLOW = { timeout: 5000 };
const LONG = 30000;
const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};
const says = (words: string, slots: Record<string, string>): string => Object.entries(slots).reduce((out, [k, v]) => out.replace(`{{${k}}}`, v), words);
const needs = says(making.needs, { bot: 'Scout' });
const without = says(making.without, { bot: 'Scout' });
const asker = (): string => document.querySelector('[data-feed-who]')!.textContent;
const engine = (state = 'besideOut') => engineOf(state)!;
const made = (state?: string) => engine(state).feeds.map((f) => f.wire);
/** All three questions answered, for Scout. */
const three = async (state = 'besideOut', rules: FixtureRule[] = []): Promise<void> => {
  await renderPage(page, { state, path: '/feed?begin=1&bot=scout', rules });
  await press(/^my-cli/);
  await press(first['need.page']);
  await press(first['when.never']);
};

beforeEach(() => {
  dropDecks();
  resetFixtureServer();
  Object.assign(w, { signIns: 0, works: true, onSignIn: () => { engine().agentOut = false; } });
});
afterEach(() => { dropDecks(); resetFixtureServer(); });

describe('the agent is not signed in to Hoody', () => {
  it('the Bot stays, the answers stay, and the sign-in stands there; nothing is made', async () => {
    await three();
    expect(await screen.findByText(needs, undefined, SLOW)).toBeVisible();
    expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1);
    expect(asker()).toMatch(/^Scout/);
    expect(screen.queryByText(says(strings['bots.unknown'], { bot: 'Scout' }))).toBeNull();
    // What was pressed stands pressed.
    expect(screen.getByRole('button', { name: first['when.never'] })).toHaveAttribute('aria-pressed', 'true');
    expect(made()).toEqual([]);
    expect(w.signIns).toBe(0);
  }, LONG);
  it('one press signs it in, and the Feed is made with that Bot by itself, once', async () => {
    await three();
    await userEvent.click(await screen.findByRole('button', { name: signIn['signin.press'] }, SLOW));
    expect(await screen.findByText(first.ready, undefined, SLOW)).toBeVisible();
    expect(made()).toMatchObject([{ name: 'my-cli', bots: ['scout'], folder: '/home/user/my-cli' }]);
    expect(w.signIns).toBe(1);
  }, LONG);
  it('the sign-in is refused: that is said, the Bot stays, and nothing is made', async () => {
    w.works = false;
    await three();
    await userEvent.click(await screen.findByRole('button', { name: signIn['signin.press'] }, SLOW));
    expect(await screen.findByText(new RegExp(signIn['signin.why.refused'].replace('.', '\\.')), undefined, SLOW)).toBeVisible();
    expect(asker()).toMatch(/^Scout/);
    expect(made()).toEqual([]);
  }, LONG);
  it('signed in elsewhere since: Try again sends the same, with that Bot', async () => {
    await three();
    await screen.findByText(needs, undefined, SLOW);
    engine().agentOut = false;
    await userEvent.click(screen.getByRole('button', { name: making.again }));
    expect(await screen.findByText(first.ready, undefined, SLOW)).toBeVisible();
    expect(made()).toMatchObject([{ name: 'my-cli', bots: ['scout'] }]);
  }, LONG);
  it('Try again while it is still signed out: the same stands there again, with one sign-in', async () => {
    await three();
    await screen.findByText(needs, undefined, SLOW);
    await userEvent.click(screen.getByRole('button', { name: making.again }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1), SLOW);
    expect(asker()).toMatch(/^Scout/);
    expect(made()).toEqual([]);
  }, LONG);
  it('Back takes the words away, and the other third answer is sent for the same Bot', async () => {
    await three();
    await screen.findByText(needs, undefined, SLOW);
    engine().agentOut = false;
    await userEvent.click(screen.getByRole('button', { name: strings['keys.back'] }));
    await waitFor(() => expect(screen.queryByText(needs)).toBeNull(), SLOW);
    await press(first['need.page']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made()).toMatchObject([{ bots: ['scout'] }]);
  }, LONG);
});

describe('the platform does not say it just now', () => {
  const unread = (): FixtureRule => reply(routes.create, (req) => {
    const { bots } = req.body as { bots: string[] };
    return bots.includes('scout')
      ? answers.refused(409, 'bot_visitors_unknown', { bot: 'scout', name: 'Scout', sign_in: false })
      : answers.ok(engine('besideNone').create(req.body as never));
  });
  it('says so and asks for no sign-in; only "Go on without" leaves the Bot out', async () => {
    await three('besideNone', [unread()]);
    expect(await screen.findByText(says(strings['bots.unknown'], { bot: 'Scout' }), undefined, SLOW)).toBeVisible();
    expect(screen.queryByRole('button', { name: signIn['signin.press'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: making.again }));
    await screen.findByRole('button', { name: without }, SLOW);
    expect(asker()).toMatch(/^Scout/);
    expect(made('besideNone')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: without }));
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made('besideNone')).toHaveLength(1);
    expect(made('besideNone')[0]!.bots).not.toContain('scout');
  }, LONG);
});

it('while it is being made: that is said, the answer stands pressed, and Back waits', async () => {
  let letGo = (): void => undefined;
  const gate = new Promise<void>((r) => { letGo = r; });
  await three('besideNone', [reply(routes.create, async (req) => {
    await gate;
    return answers.ok(engine('besideNone').create(req.body as never));
  })]);
  expect(await screen.findByText(making.making, undefined, SLOW)).toBeVisible();
  expect(screen.getByRole('button', { name: first['when.never'] })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: strings['keys.back'] })).toBeDisabled();
  letGo();
  expect(await screen.findByText(first.ready, undefined, SLOW)).toBeVisible();
}, LONG);

it('Settings: a Bot chosen while the agent is signed out is in the Feed after the sign-in', async () => {
  await renderPage(page, { state: 'visitorsUnread', path: '/feed?sheet=settings' });
  await userEvent.click(await screen.findByRole('button', { name: strings['set.bots'] }, SLOW));
  await screen.findByRole('checkbox', { name: /^Scout/ }, SLOW);
  engine('visitorsUnread').open.clear();
  engine('visitorsUnread').agentOut = true;
  w.onSignIn = () => { engine('visitorsUnread').agentOut = false; };
  await userEvent.click(screen.getByRole('checkbox', { name: /^Scout/ }));
  await userEvent.click(await screen.findByRole('button', { name: signIn['signin.press'] }, SLOW));
  await expect.poll(() => made('visitorsUnread')[0]!.bots, SLOW).toContain('scout');
}, LONG);

it('a name that is cut says so, and still fits', () => {
  const long = 'Write the landing page for the new command line tool and tell people about it';
  expect(nameOf(long)).toBe('Write the landing page for the new command line tool and…');
  expect(nameOf('x'.repeat(61))).toBe(`${'x'.repeat(59)}…`);
  expect(nameOf('x'.repeat(60))).toBe('x'.repeat(60));
  expect(nameOf(long).length).toBeLessThanOrEqual(60);
});
