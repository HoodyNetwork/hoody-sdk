// The Feed's page as a person sees it: every state in words and with its way on. The sample engine (fixtures.ts) answers.
// The moves (keys, swipes, sixty cards) are in moves.test.tsx.
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { answers, botsListRoute, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, versionRoute } from '@core';
import type { ShellData } from '@kit';
import { dropDecks, refreshFeeds } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { links } from './links';
import page from './page';
import { isNewVersion } from './parts/Desk';
import tips from './parts/Tips.strings.en.json';
import first from './parts/First.strings.en.json';
import run from './parts/Run.strings.en.json';
import { routes } from './routes';
import { EngineError, SAMPLE_CHOICES, SAMPLE_MODELS } from './sampleEngine';
import strings from './strings.en.json';
import { cardStands, lineOffers, lineSays, moreButton, onScreen } from './testRig';
import type { Made, Working } from './types';

const open = (state: string, path = '/feed') => renderPage(page, { state, path });
/** There, and the card takes a press by now. Looked up once more then: what the agent said meanwhile may have drawn it anew. */
const there = async (find: () => Promise<HTMLElement>): Promise<HTMLElement> => {
  await find();
  await cardStands();
  return find();
};
const button = (name: string | RegExp) => there(() => screen.findByRole('button', { name }, { timeout: 5000 }));
const SOON = { timeout: 5000 };
const text = (words: string | RegExp) => there(() => screen.findByText(words, undefined, { timeout: 5000 }));

/** Opens Improve, from the menu. */
const improve = async (): Promise<void> => {
  await expect.poll(moreButton, SOON).not.toBeNull();
  await userEvent.click(moreButton()!);
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['improve.title'] }));
  await screen.findByRole('dialog', { name: strings['improve.title'] }, SOON);
};

/** The top bar's list with the current computer: a button that restarts it says its name. */
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: fixtureWorld.computers[0]!.id, name: 'atlas', running: true }] };
/** The written lines of the draft beside or above a new Feed; what is only proposed is not said to a screen reader. */
const draft = (): string[] => [...document.querySelectorAll('[data-feed-sheet] p:not([aria-hidden])')].map((el) => el.textContent);
/** What stands beside Start: { Bots: 'Support desk', … }. */
const rows = (): Record<string, string> => Object.fromEntries([...document.querySelectorAll('[data-feed-start] dl > div')].map((el) => [el.querySelector('dt')!.textContent, el.querySelector('dd')!.textContent]));
/** What the sample's agent holds of a Feed's settings. */
const settingsOf = (state: string) => engineOf(state)!.feeds[0]!.wire.settings as { wishes: { text: string }[]; models: { setup: string } };

beforeEach(() => {
  dropDecks();
  resetFixtureServer();
});
afterEach(() => {
  dropDecks();
  resetFixtureServer();
  resetRestarts();
});

describe('right after Start', () => {
  // The connection is one for all tests: back again, whatever a test did.
  afterEach(() => { window.dispatchEvent(new Event('online')); });
  it('the questions are still being written: says that, and the first one comes by itself', async () => {
    await open('firstSlow');
    expect(await screen.findByText(run['end.coming'], undefined, { timeout: 5000 })).toBeVisible();
    expect(screen.queryByText(run['end.title'])).toBeNull();
    expect(screen.queryByRole('button', { name: /^(Later|Next)$/ })).toBeNull();
    await expect.poll(onScreen, { timeout: 8000 }).not.toBeNull();
    expect(within(onScreen()!).getByRole('button', { name: 'Later' })).toBeVisible();
    expect(document.querySelector('[data-now]')).not.toHaveTextContent(run['end.coming']);
  });
  it('without a connection nobody knows whether questions are being written: that is not said', async () => {
    await open('firstSlow');
    expect(await screen.findByText(run['end.coming'], undefined, { timeout: 5000 })).toBeVisible();
    act(() => { window.dispatchEvent(new Event('offline')); });
    await expect.poll(() => screen.queryByText(run['end.coming'])).toBeNull();
    await expect.poll(lineSays).toBe('No connection. It goes on by itself.');
  });
});

describe('where there is no Feed', () => {
  it('switched off: says so, what it is, and switches it on', async () => {
    await open('off');
    expect(await text('The Feed is switched off on this computer.')).toBeVisible();
    expect(screen.getByText(/^Say what should get better\. .* a page, a message, a plan\.$/)).toBeVisible();
    await userEvent.click(await button('Switch it on'));
    expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, SOON)).toBeVisible();
  });
  it('the agent cannot read its settings: says that, and does not offer the switch', async () => {
    await open('unread');
    expect(await text("The agent's settings on this computer cannot be read.")).toBeVisible();
    expect(screen.getByText(/Repair the file settings\.json/)).toBeVisible();
    expect(await button('Try again')).toBeVisible();
    expect(screen.queryByText('The Feed is switched off on this computer.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Switch it on' })).toBeNull();
  });
  it('an agent too old: says that a restart brings the new one, with the way there', async () => {
    await renderPage(page, { state: 'old', path: '/feed', shell });
    expect(await text("This computer's agent is too old for the Feed.")).toBeVisible();
    expect(screen.getByText(strings['old.body'])).toBeVisible();
    expect(await button('Restart atlas')).toBeVisible();
    expect(await button('Check again')).toBeVisible();
  });
  it('an agent too old, restarted from here: asks first, says how it goes, and the Feed opens by itself', async () => {
    let agent: 'old' | 'down' | 'new' = 'old';
    const sent: string[] = [];
    await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [
      reply(versionRoute, () => (agent === 'down' ? answers.pending5xx() : answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: agent === 'new' ? [{ name: 'feeds', supported: true, available: true }] : [] }))),
      reply(computerLifecycleRoute, (r) => { sent.push(r.path.split('/').at(-1) ?? ''); agent = 'down'; return answers.ok({ status: 'success', data: {} }); }),
    ] });
    await userEvent.click(await button('Restart atlas'));
    const asks = await screen.findByRole('alertdialog');
    expect(within(asks).getByText('Restarting brings the latest version. Everything running on atlas stops, and unsaved work is lost. Saved files stay. Programs set to start with the computer start again.')).toBeVisible();
    await userEvent.click(within(asks).getByRole('button', { name: 'Not now' }));
    expect(sent).toEqual([]);
    await userEvent.click(await button('Restart atlas'));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
    expect(await screen.findByText('Restarting atlas', undefined, { timeout: 5000 })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    expect(await screen.findByRole('button', { name: /Starting/ }, { timeout: 8000 })).toBeVisible();
    agent = 'new';
    expect(await screen.findByText(strings['begin.words'], undefined, { timeout: 15_000 })).toBeVisible();
    expect(sent).toEqual(['restart']);
  }, 40_000);
  it('an agent too old, then restarted: "Check again" asks it anew', async () => {
    let feeds = false;
    const version = reply(versionRoute, () => answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, ...(feeds ? { capabilities: [{ name: 'feeds', supported: true, available: true }] } : {}) }));
    await renderPage(page, { state: 'firstFeed', path: '/feed', rules: [version] });
    // An agent that has no list of what it can do is an old one, not one that cannot be read.
    expect(await text("This computer's agent is too old for the Feed.")).toBeVisible();
    feeds = true;
    await userEvent.click(await button('Check again'));
    expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, SOON)).toBeVisible();
  });
  it('an agent too old: "Check again" shows that it asks, and can be pressed again after the same answer', async () => {
    let asked = 0;
    let answer = (): void => undefined;
    const version = reply(versionRoute, async () => {
      if (++asked > 1) await new Promise<void>((done) => { answer = done; });
      return answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null });
    });
    await renderPage(page, { state: 'firstFeed', path: '/feed', rules: [version] });
    const again = await button('Check again');
    const asks = (): boolean => again.hasAttribute('data-pending');
    expect(asks()).toBe(false);
    await userEvent.click(again);
    await expect.poll(asks).toBe(true);
    answer();
    await expect.poll(asks).toBe(false);
    expect(screen.getByText("This computer's agent is too old for the Feed.")).toBeVisible();
  });
  it('the list cannot be read: says so and can be asked again', async () => {
    await open('failed');
    expect(await text('The Feed could not be read')).toBeVisible();
    expect(await button('Try again')).toBeVisible();
  });
  it('no computer: says what is missing, and no card is there', async () => {
    await renderPage(page, { state: 'running', path: '/feed', computer: false });
    expect(await text(strings['computer.none'])).toBeVisible();
    expect(screen.queryByRole('button', { name: /^(Later|Next)$/ })).toBeNull();
  });
  it('a Feed made elsewhere a moment ago: it opens, though the list was read before it', async () => {
    const { router } = await open('running');
    await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
    const made = engineOf('running')!.create({ name: 'Made elsewhere', goal: 'An example', models: SAMPLE_MODELS.auto });
    router.history.push(links.item(String(made.id)));
    const said: string[] = [];
    const seen = new MutationObserver(() => said.push(document.body.textContent));
    seen.observe(document.body, { childList: true, subtree: true, characterData: true });
    expect(await button(strings['start.press'])).toBeVisible();
    seen.disconnect();
    expect(said.filter((x) => x.includes(strings['gone.title']))).toEqual([]);
  });
  it('stopped: the computer list is read again every few seconds, for it may be started elsewhere', async () => {
    const retryComputers = vi.fn();
    await renderPage(page, { state: 'running', path: '/feed', shell: { ...shell, computers: [{ ...shell.computers[0]!, running: false }], retryComputers } });
    expect(await text('atlas is off')).toBeVisible();
    await expect.poll(() => retryComputers.mock.calls.length, { timeout: 12_000 }).toBeGreaterThan(1);
  });
  it('a Feed that is gone: leads to those there are', async () => {
    await open('running', '/feed?feed=nothing');
    expect(await text('This Feed is not here any more.')).toBeVisible();
    await userEvent.click(await button('Show my Feeds'));
    await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
    expect(document.querySelector('[data-now]')).toHaveAttribute('aria-label', String(engineOf('running')!.feeds[0]!.cards[0]!.title));
  });
});

describe('a start', () => {
  it('three questions, then the start page; only Start starts it', async () => {
    const { router } = await open('none');
    await text('What should Support desk work on?');
    await userEvent.click(await button(/^my-cli/));
    await text('What do you need for my-cli?');
    // The keyboard goes on to the next question, and that is the name it says.
    await expect.poll(() => document.activeElement?.getAttribute('aria-label')).toBe('What do you need for my-cli?');
    expect(document.querySelector('[data-feed-work]')).toBeNull();
    await userEvent.click(await button(first['need.page']));
    await text(first.when);
    // The first Feed changes who may give any Bot work, and the next answer makes it: said in short before that press, and in full
    // beside Start.
    expect(document.querySelector('[data-feed-work]')!.textContent).toContain(first.work);
    expect(screen.queryByText(strings['start.work'])).toBeNull();
    expect(engineOf('none')?.feeds).toEqual([]);
    await userEvent.click(await button(first['when.never']));
    expect(await text(first.ready)).toBeVisible();
    // Back does not lead to the three questions again: they would make a second Feed.
    expect(router.history.canGoBack()).toBe(false);
    // Who pays is said beside Start, and what a Feed changes for the Bots above it, the rest on request.
    expect(await text('Costs nothing until you press. Your Claude plan pays it.')).toBeVisible();
    expect(screen.getByText(first.readyBody)).toBeVisible();
    expect(screen.queryByRole('button', { name: `About ${first.ready}` })).toBeNull();
    // What it starts with stands there to be read. To change it is one press away, in Settings.
    expect(rows()).toEqual({ Bots: 'Support desk', Folder: '/home/user/my-cli', Tone: 'Lively', Model: 'Automatic, Claude' });
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(document.querySelector('[data-feed-work]')!.textContent).toContain(strings['start.work']);
    expect(screen.queryByText(tips.work)).toBeNull();
    await userEvent.click(await button(`About ${tips.workOf}`));
    expect(await text(tips.work)).toBeVisible();
    await userEvent.keyboard('{Escape}');
    expect(engineOf('none')?.feeds.map((f) => f.wire.state)).toEqual(['new']);
    await userEvent.click(await button('Start'));
    expect(await text('Installs are flat. Start with a landing page?')).toBeVisible();
    expect(engineOf('none')?.feeds.map((f) => f.wire.state)).toEqual(['running']);
  });
  it('a made Feed has its menu before Start on a phone', async () => {
    await open('new');
    await text(first.ready);
    await userEvent.click(await button(strings['set.more']));
    const menu = within(await screen.findByRole('menu', undefined, SOON));
    for (const key of ['set.rename', 'set.restart', 'set.deleteDo'] as const) {
      // One that asks first ends in three dots.
      expect(menu.getByRole('menuitem', { name: new RegExp(`^${strings[key]}`) })).toBeVisible();
    }
    await userEvent.click(menu.getByRole('menuitem', { name: strings['set.rename'] }));
    const rename = within(await screen.findByRole('alertdialog', undefined, SOON));
    expect(rename.getByRole('textbox')).toHaveValue('CLI launch');
  });
  it('Change beside Start leads to everything it starts with, and what is saved there is what Start starts', async () => {
    await open('new');
    await text(first.ready);
    await userEvent.click(await button(strings['back.change']));
    const sheet = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    const name = within(sheet).getByRole('textbox', { name: strings['start.name'] });
    expect(name).toHaveValue('CLI launch');
    expect(within(sheet).getByRole('textbox', { name: strings['start.goal'] })).toHaveValue('More people install my-cli');
    expect(within(sheet).getByRole('radiogroup', { name: strings['start.tone'] })).toBeVisible();
    // Said where the Bots are chosen: whoever has given a Bot a link or a phone line learns it before it joins.
    await userEvent.click(within(sheet).getByRole('button', { name: strings['set.bots'] }));
    expect(within(sheet).getByText(strings['start.botsHelp'])).toBeVisible();
    await userEvent.clear(name);
    await userEvent.type(name, 'Candles and soap{Enter}');
    const tone = () => engineOf('new')!.feeds[0]!.wire.settings.tone;
    const before = tone();
    const other = within(within(sheet).getByRole('radiogroup', { name: strings['start.tone'] })).getAllByRole('radio').find((r) => !(r as HTMLInputElement).checked && r.getAttribute('aria-checked') !== 'true')!;
    await userEvent.click(other);
    await expect.poll(tone, SOON).not.toBe(before);
    const chosen = tone();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), { timeout: 5000 }).toBeNull();
    // The draft behind it has the new name.
    await expect.poll(draft, { timeout: 5000 }).toEqual(['Candles and soap', 'More people install my-cli']);
    await userEvent.click(await button('Start'));
    await expect.poll(() => engineOf('new')!.feeds[0]!.wire.state).toBe('running');
    expect(engineOf('new')!.feeds[0]!.wire.name).toBe('Candles and soap');
    expect(tone()).toBe(chosen);
  });
  it('no sign-in is ready: said from the first question on with the way to sign in, and the answers make nothing', async () => {
    const { router } = await open('noModel');
    expect(await text('Your AI service is not connected.')).toBeVisible();
    expect(await button('Sign in')).toBeVisible();
    const card = () => within(document.querySelector<HTMLElement>('[data-feed-card]')!);
    expect(card().queryByText('Your AI service is not connected.')).toBeNull();
    await userEvent.click(await button(/^my-cli/));
    await userEvent.click(await button(first['need.page']));
    await userEvent.click(await button(first['when.never']));
    // The question stays, so that the same press counts once somebody has signed in.
    expect(await text(first.when)).toBeVisible();
    expect(engineOf('noModel')?.feeds).toEqual([]);
    // Said where one looks after the press, too.
    await expect.poll(() => card().queryByText('Your AI service is not connected.')).not.toBeNull();
    // The way leads to the accounts of the AI page, not to its connections to GitHub and the like.
    await userEvent.click(await button('Sign in'));
    await expect.poll(() => router.history.location.href).toBe('/ai/models?section=accounts');
  });
  it('the three answers are the goal, line by line, and the folder that was pressed is the Feed’s: the agent reads only that', async () => {
    await open('none');
    await userEvent.click(await button(/^my-cli/));
    await userEvent.click(await button(first['need.page']));
    await text(first.when);
    await userEvent.click(await button(first['when.never']));
    await text(first.ready);
    expect(engineOf('none')!.feeds[0]!.wire).toMatchObject({ name: 'my-cli', goal: 'my-cli\nA page people can open\nNo hurry', folder: '/home/user/my-cli', bots: ['support-desk'] });
    expect(draft()).toEqual(['my-cli', 'A page people can open', 'No hurry']);
  });
  describe('beside Start', () => {
    const says = () => document.querySelector('[data-feed-start]')?.textContent ?? '';
    const by = async (questions: string, work: string, pays = 'key') => {
      const key = { via: 'key', provider: '', ready: true, why: '', pays, setups: {} };
      await renderPage(page, { state: 'new', path: '/feed', rules: [reply(routes.modelChoices, answers.ok({ choices: [...SAMPLE_CHOICES.choices as object[], key] }))] });
      await text(first.ready);
      const f = engineOf('new')!.feeds[0]!;
      const now = f.wire.settings.models as Record<'questions' | 'work', object>;
      f.wire.settings.models = { ...now, questions: { ...now.questions, via: questions }, work: { ...now.work, via: work } };
      act(() => { refreshFeeds(); });
    };
    it('a key of one’s own: the limit a day stands there, before anything costs', async () => {
      await by('key', 'key');
      await expect.poll(says, { timeout: 5000 }).toContain('Limit a day: 50 cents');
      expect(says()).toContain('Costs nothing until you press.');
    });
    it('a plan has no limit, so none stands there', async () => {
      await open('new');
      await text(/^Costs nothing until you press\. Your Claude plan pays it\./);
      expect(says()).not.toContain('Limit a day');
    });
    // The payer stays in sight. The small i explains whose model it is, whatever pays.
    it.each([['hoody-ai', 'Free, by Hoody AI.'], ['claude-code', 'Your Claude plan pays it.'], ['antigravity', 'Your Antigravity plan pays it.'], ['chatgpt', 'Your ChatGPT plan pays it.']])('%s pays: the price is visible and the model is explained in one press', async (via, words) => {
      await by(via, via);
      await expect.poll(says, { timeout: 5000 }).toContain(words);
      expect(says()).not.toContain('The Feed has its own model');
      await userEvent.click(await button('About Model'));
      expect(await text(/The Feed has its own model, separate from .+’s\./)).toBeVisible();
    });
    it('free: only when every model is, and then nothing speaks of a cost', async () => {
      await by('hoody-ai', 'hoody-ai');
      await expect.poll(says, { timeout: 5000 }).toContain('Free, by Hoody AI.');
      expect(says()).not.toContain('Costs nothing until you press.');
    });
    it('a plan for the questions and a key for the drafts: both are said, each with its model', async () => {
      await by('claude-code', 'key');
      await expect.poll(says, { timeout: 5000 }).toContain('Costs nothing until you press. Model: Paid with your own key. Small model: Your Claude plan pays it. Limit a day: 50 cents');
      // And the rows name both, not the provider of the questions for all.
      expect(rows()).toMatchObject({ Model: 'Your own key', 'Small model': 'Claude' });
    });
    it('one provider for all: one row, with how the models were chosen', async () => {
      await by('key', 'key');
      await expect.poll(rows, { timeout: 5000 }).toMatchObject({ Model: 'Automatic, Your own key' });
      expect(rows()).not.toHaveProperty('Small model');
    });
    // "Choose myself, Claude" named everything but what was chosen.
    it.each([
      ['one model for all', ['claude-haiku-5-5', 'claude-code'], ['claude-haiku-5-5', 'claude-code'], null, { Model: 'Claude Haiku 5.5' }],
      ['two', ['claude-haiku-5-5', 'claude-code'], ['claude-sonnet-5-5', 'claude-code'], null, { Model: 'Claude Sonnet 5.5', 'Small model': 'Claude Haiku 5.5' }],
      ['two, each with its own sign-in', ['claude-haiku-5-5', 'claude-code'], ['claude-sonnet-5-5', 'key'], null, { Model: 'Claude Sonnet 5.5, Your own key', 'Small model': 'Claude Haiku 5.5, Claude' }],
      ['a third one that only repairs', ['claude-haiku-5-5', 'claude-code'], ['claude-sonnet-5-5', 'claude-code'], ['claude-opus-5-6', 'claude-code'], { Model: 'Claude Sonnet 5.5', 'Small model': 'Claude Haiku 5.5', 'Claude Opus 5.6': 'Repairs what a check finds.' }],
    ])('chosen by hand, %s: the models stand there by name', async (_, questions, work, repair, words) => {
      await by('claude-code', 'claude-code');
      const refOf = ([model, via]: readonly string[]) => ({ model: `claude-code/${model}`, via });
      const { settings } = engineOf('new')!.feeds[0]!.wire;
      settings.models = { ...(settings.models as object), setup: 'own', questions: refOf(questions), work: refOf(work), repair: repair && refOf(repair) };
      act(() => { refreshFeeds(); });
      await expect.poll(() => Object.fromEntries(Object.entries(rows()).filter(([k]) => /model|Claude/i.test(k))), { timeout: 5000 }).toEqual(words);
      expect(says()).not.toContain('Choose myself');
    });
    it('who pays for the drafts is not known: the plan is named for its own model only, not for all', async () => {
      await by('claude-code', 'key', '');
      await expect.poll(says, { timeout: 5000 }).toContain('Costs nothing until you press. Small model: Your Claude plan pays it.');
      expect(says()).not.toContain('Model: Paid');
    });
    it('free questions do not make the drafts free', async () => {
      await by('hoody-ai', 'key');
      await expect.poll(says, { timeout: 5000 }).toContain('Costs nothing until you press. Paid with your own key. Limit a day: 50 cents');
      expect(says()).not.toContain('Free');
    });
  });
  it('a realm without Bots: Hoody asks, no row speaks of Bots, and Settings says that the Feed works without one', async () => {
    await renderPage(page, { state: 'new', path: '/feed', rules: [reply(botsListRoute, answers.ok({ items: [] }))] });
    await text(first.ready);
    engineOf('new')!.feeds[0]!.wire.bots = [];
    act(() => { refreshFeeds(); });
    await expect.poll(rows, { timeout: 5000 }).toEqual({ Folder: '/home/user/my-cli', Tone: 'Lively', Model: 'Automatic, Claude' });
    expect(screen.getAllByText('Hoody')[0]).toBeVisible();
    await userEvent.click(await button(strings['back.change']));
    expect(await text('No Bot here yet. The Feed works without one.')).toBeVisible();
  });
  describe('a new Feed beside others, and the answer to it gets lost', () => {
    const asked = first.when;
    const shops = () => engineOf('two')!.feeds.filter((f) => f.wire.name === 'my-cli').length;
    const answerAll = async (): Promise<void> => {
      await button(strings['card.next']);
      await userEvent.type(screen.getByRole('textbox', { name: strings['begin.words'] }), 'my-cli{Enter}');
      await userEvent.click(await button(first['need.page']));
      await text(asked);
      // With a Feed there already, who may give Bots work does not change by this answer: nothing is said about it.
      expect(document.querySelector('[data-feed-work]')).toBeNull();
      await userEvent.click(await button(first['when.never']));
    };
    /** Each send in turn: whether the agent makes the Feed, and whether its answer arrives. */
    const agent = (turns: { makes: boolean; answers: boolean }[]) => reply(routes.create, (req) => {
      const turn = turns.shift()!;
      const feed = turn.makes ? engineOf('two')!.create(req.body as never) : null;
      return turn.answers ? answers.ok(feed) : answers.lost();
    });
    it('it was made: Check again goes on to it, and there is only one', async () => {
      await renderPage(page, { state: 'two', path: '/feed?begin=1', rules: [agent([{ makes: true, answers: false }])] });
      await answerAll();
      expect(await text('This may have gone through')).toBeVisible();
      await userEvent.click(await button('Check again'));
      expect(await text(first.ready)).toBeVisible();
      expect(draft()[0]).toBe('my-cli');
      expect(shops()).toBe(1);
    });
    it('it was made: the page left and opened again, the answers stand, the last one again makes no second one, and Check again still goes on to it', async () => {
      const { router } = await renderPage(page, { state: 'two', path: '/feed?begin=1', rules: [agent([{ makes: true, answers: false }])] });
      await answerAll();
      await text('This may have gone through');
      await act(() => router.navigate({ href: '/feed' }));
      await expect.poll(onScreen, { timeout: 5000 }).not.toBeNull();
      await act(() => router.navigate({ href: '/feed?begin=1' }));
      await userEvent.click(await button(first['when.never']));
      await cardStands();
      expect(screen.getByText('This may have gone through')).toBeVisible();
      expect(shops()).toBe(1);
      await userEvent.click(await button('Check again'));
      expect(await text(first.ready)).toBeVisible();
      expect(shops()).toBe(1);
    });
    it('it was made: another third answer makes no second one while that is open', async () => {
      const turns = [{ makes: true, answers: false }, { makes: true, answers: true }];
      await renderPage(page, { state: 'two', path: '/feed?begin=1', rules: [agent(turns)] });
      await answerAll();
      await text('This may have gone through');
      await userEvent.click(await button(strings['card.own']));
      await userEvent.type(await screen.findByRole('textbox', { name: strings['card.ownLabel'] }), 'Friday before noon');
      await userEvent.click(await button(strings['card.next']));
      await cardStands();
      expect(screen.getByText('This may have gone through')).toBeVisible();
      expect(turns).toHaveLength(1);
      expect(shops()).toBe(1);
      await userEvent.click(await button('Check again'));
      expect(await text(first.ready)).toBeVisible();
      expect(shops()).toBe(1);
    });
    it('a Feed with the same name and goal was there before: it is not taken for the new one', async () => {
      const turns = [{ makes: true, answers: true }, { makes: false, answers: false }];
      const { router } = await renderPage(page, { state: 'two', path: '/feed?begin=1', rules: [agent(turns)] });
      await answerAll();
      await text(first.ready);
      await act(() => router.navigate({ href: '/feed?begin=1' }));
      await answerAll();
      await text('This may have gone through');
      await userEvent.click(await button('Check again'));
      await cardStands();
      expect(screen.getByText('This may have gone through')).toBeVisible();
      expect(screen.getByText(asked)).toBeVisible();
      expect(shops()).toBe(1);
    });
  });
  it('the only Feed, deleted in the visit it was made in: the three questions again, not a page that never comes', async () => {
    const { router } = await open('none');
    await userEvent.click(await button(/^my-cli/));
    await userEvent.click(await button(first['need.page']));
    await userEvent.click(await button(first['when.never']));
    await text(first.ready);
    const id = String(engineOf('none')!.feeds[0]!.wire.id);
    await act(() => router.navigate({ href: `/feed?feed=${id}&sheet=settings` }));
    const settings = within(await screen.findByRole('dialog', { name: strings['set.title'] }, SOON));
    await userEvent.click(settings.getByRole('button', { name: /^More/ }));
    await userEvent.click(await button('Delete…'));
    expect(within(await screen.findByRole('alertdialog')).queryByRole('textbox')).toBeNull();
    await userEvent.click(await button('Delete this Feed'));
    expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, SOON)).toBeVisible();
    expect(engineOf('none')?.feeds).toEqual([]);
  });
  it('an address starts nothing and changes nothing, also opened twice', async () => {
    for (let i = 0; i < 2; i++) {
      const r = await open('new', '/feed?view=card&goal=Another%20goal&tone=expert');
      expect(await text(first.ready)).toBeVisible();
      expect(draft()).toEqual(['CLI launch', 'Another goal']);
      expect(rows()).toMatchObject({ Tone: 'Expert' });
      const f = engineOf('new')?.feeds[0];
      expect([f?.wire.state, f?.wire.goal]).toEqual(['new', 'More people install my-cli']);
      r.unmount();
    }
  });
});

describe('what stands still is said in one line, and the cards stay', () => {
  it.each([
    ['usedUp', /^Your AI service is used up until .+\. 5\u00a0cards are still here\.$/, 'Choose a model'],
    // Every model of this Feed runs on Claude, and the agent's list says that it is not signed in. Used up: no list says which one it is.
    ['signedOut', /^Claude is not connected\. 5\u00a0cards are still here\.$/, 'Sign in'],
    ['modelMissing', /^The model of this Feed is missing\. 5\u00a0cards are still here\.$/, 'Choose a model'],
    ['noPrice', /^Stopped: no price\. A limit a day needs a known price\. Choose another model, or switch the limit off\.$/, 'Choose a model'],
    ['paused', /^Paused\. 5\u00a0cards are still here\.$/, 'Go on'],
    ['dailyLimit', /^The next step may cost more than what is left of today's 50 cents\. 5\u00a0cards are still here\.$/, 'Go on, up to 50 cents more'],
    ['strange', /^The agent stopped writing\. 5\u00a0cards are still here\.$/, 'Go on'],
    ['tooMany', /^The Map is full\. No new questions are written\. Your answers still count\. A new Feed has an empty Map\.$/, 'New Feed'],
  ])('%s: one line and at most one button, a ring for a pause and a warning for a missing sign-in or other trouble', async (state, words, way) => {
    await open(state);
    await expect.poll(lineSays, SOON).toMatch(words);
    const line = document.querySelector('[data-feed-line]')!;
    expect(line).toBeVisible();
    expect(line).toHaveAttribute('data-feed-line', state === 'paused' ? 'nothing' : 'stopped');
    // "Go on" is not among them while the cause is still there.
    expect(lineOffers()).toEqual(way === null ? [] : [way]);
    // Wrong once: five were said to be here, and nothing told of the two behind the open one and its two rows.
    if (lineSays().includes('5\u00a0cards')) {
      expect(document.querySelectorAll('[data-feed-preview]')).toHaveLength(2);
      expect(document.querySelector('[data-feed-further]')).toHaveTextContent('2 more');
    }
    // A card can still be answered.
    await expect.poll(onScreen, SOON).not.toBeNull();
    const answers = [...document.querySelectorAll('[data-now] [data-feed-answers] button')];
    expect(answers.length).toBeGreaterThan(1);
    for (const x of answers) expect(x).toBeEnabled();
  });
  it('the sign-in is there again: says so, and Go on starts it', async () => {
    await open('signedIn');
    await expect.poll(lineSays, SOON).toMatch(/^Claude is connected again\./);
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
    await userEvent.click(await button('Go on'));
    await expect.poll(() => engineOf('signedIn')?.feeds[0]?.wire.problem ?? null).toBeNull();
  });
  it.each([
    ['signed_out', 'Claude is connected again.', 'Claude is not connected.', 'Sign in'],
    ['feed_model_missing', 'The Feed can go on now.', 'The model of this Feed is missing.', 'Choose a model'],
  ])('%s: a Go on that did not help is not offered again, but what is missing', async (code, again, missing, way) => {
    // The sign-in is there and offers the model, as with a key the service refuses: the agent knows only that one is stored.
    await open('signedIn');
    await expect.poll(lineSays, SOON).toContain('Claude is connected again.');
    const engine = engineOf('signedIn')!;
    const f = engine.feeds[0]!;
    const later = () => new Promise((r) => { setTimeout(r, 5); });
    await later();
    // This Feed stands still for its sign-in since before the page was opened; one that begins now is never "again" (signInList.test.tsx).
    if (code !== 'signed_out') engine.problem(f, code);
    await expect.poll(lineSays, SOON).toContain(again);
    await userEvent.click(await button('Go on'));
    await expect.poll(() => f.wire.problem).toBeNull();
    // The page has the answer to Go on before the same trouble comes back, or the line would come, go and come again.
    await expect.poll(lineSays, SOON).not.toContain(again);
    await later();
    engine.problem(f, code);
    await expect.poll(lineSays, SOON).toContain(missing);
    expect(lineSays()).not.toContain(again);
    expect(lineOffers()).toEqual([way]);
  });
  it('used up while the page is open: names the service, for the Feed was seen running on it; with models of two services it names none', async () => {
    await open('running');
    await expect.poll(onScreen, SOON).not.toBeNull();
    const engine = engineOf('running')!;
    const f = engine.feeds[0]!;
    engine.problem(f, 'used_up', Date.now() + 3_600_000);
    await expect.poll(lineSays, SOON).toMatch(/^Claude is used up until /);
    const { models } = f.wire.settings as { models: { questions: object } };
    engine.patch(f.wire.id, { models: { ...models, questions: { ...models.questions, via: 'hoody-ai' } } });
    await expect.poll(lineSays, SOON).not.toContain('Claude');
  });
  it('a draft that is made anew is called a new version, beside the one that is ready', async () => {
    await open('writing');
    await expect.poll(() => document.querySelector('[data-feed-run]')?.textContent, SOON).toMatch(/Your landing page.*New version, started /);
    const made = (over: Partial<Made>): Made => ({ id: 'm1', state: 'draft', before: '', ...over }) as Made;
    const job: Working = { kind: 'draft', title: 'Your landing page', made: 'm1', since: 0 };
    expect(isNewVersion(job, [made({})])).toBe(true);
    // The first one of its kind, one of which nothing was finished before, and new questions.
    expect(isNewVersion(job, [])).toBe(false);
    expect(isNewVersion(job, [made({ state: 'writing' })])).toBe(false);
    expect(isNewVersion({ ...job, kind: 'cards' }, [made({})])).toBe(false);
    // The agent may name the new one: it says what it takes the place of.
    expect(isNewVersion({ ...job, made: 'm2' }, [made({ id: 'm2', state: 'writing', before: 'm1' }), made({})])).toBe(true);
  });
  it('no question came back: the reason the agent gives stands there', async () => {
    await open('askFailed');
    await expect.poll(lineSays, SOON).toContain('Asking for new questions failed.');
    const f = engineOf('askFailed')!.feeds[0]!;
    const message = 'The sign-in for ChatGPT cannot be used right now; if that goes on, sign in again. Press Start to try again.';
    f.wire.problem = { ...(f.wire.problem as object), message };
    engineOf('askFailed')!.bump(f);
    expect(await screen.findByText(message, { exact: false }, { timeout: 5000 })).toBeInTheDocument();
  });
  it('the time until which it was used up is past: says so, for the agent does not go on by itself', async () => {
    const first = await open('usedUp');
    await text(/^Your AI service is used up until /);
    first.unmount();
    dropDecks();
    const engine = engineOf('usedUp')!;
    engine.problem(engine.feeds[0]!, 'used_up', Date.now() - 60_000);
    await open('usedUp');
    await expect.poll(lineSays, SOON).toMatch(/^Your AI service was used up until .+\./);
    expect(await button('Go on')).toBeVisible();
  });
  it.each(['usedUp', 'modelMissing', 'noPrice'])('%s: "Choose a model" opens Settings at the row Model, and only another model brings Go on', async (state) => {
    await open(state);
    await userEvent.click(await button('Choose a model'));
    const row = await screen.findByRole('button', { name: /Model$/ }, { timeout: 5000 });
    await expect.poll(() => document.activeElement).toBe(row);
    // Nothing chosen: the same line as before.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(await button('Choose a model'));
    await userEvent.click(await screen.findByRole('button', { name: /Model$/ }, { timeout: 5000 }));
    const list = await screen.findByRole('listbox', undefined, { timeout: 5000 });
    await userEvent.click(within(list).getByRole('option', { name: /^Automatic.* Hoody$/ }));
    await expect.poll(() => settingsOf(state).models.setup).toBe('auto');
    await userEvent.keyboard('{Escape}');
    await expect.poll(lineSays, SOON).toContain('The Feed can go on now.');
    await userEvent.click(await button('Go on'));
    await expect.poll(() => engineOf(state)?.feeds[0]?.wire.problem ?? null).toBeNull();
  });
  it('noPrice: without a limit there is none to keep, so switching it off brings Go on as well, also after a reload', async () => {
    const first = await open('noPrice');
    await expect.poll(lineSays, SOON).toContain('Stopped: no price.');
    first.unmount();
    dropDecks();
    const engine = engineOf('noPrice')!;
    engine.patch(engine.feeds[0]!.wire.id, { limit: 'off' });
    await open('noPrice');
    await expect.poll(lineSays, SOON).toContain('The Feed can go on now.');
    expect(await button('Go on')).toBeVisible();
  });
  it('the same trouble again after Go on is a new one: the cause is asked for once more', async () => {
    await open('usedUp');
    await text(/^Your AI service is used up until /);
    const engine = engineOf('usedUp')!;
    const f = engine.feeds[0]!;
    const { questions } = settingsOf('usedUp').models as unknown as { questions: { model: string } };
    engine.patch(f.wire.id, { models: { ...settingsOf('usedUp').models, questions: { ...questions, via: 'hoody-ai' } } });
    await expect.poll(lineSays, SOON).toContain('The Feed can go on now.');
    // Later than the first one, by the agent's clock.
    await new Promise((r) => { setTimeout(r, 5); });
    engine.problem(f, 'used_up', Date.now() + 3_600_000);
    await expect.poll(lineSays, SOON).toMatch(/^Your AI service is used up until /);
    expect(lineSays()).not.toContain('The Feed can go on now.');
  });
  it.each(['signedOut', 'usedUp', 'modelMissing'])('%s: Go on is in the menu all the same', async (state) => {
    await open(state);
    await expect.poll(moreButton, SOON).not.toBeNull();
    await userEvent.click(moreButton()!);
    const goOn = await screen.findByRole('menuitem', { name: 'Go on' }, { timeout: 5000 });
    // It stands still already, so there is nothing to pause.
    expect(screen.queryByRole('menuitem', { name: 'Pause' })).toBeNull();
    await userEvent.click(goOn);
    await expect.poll(() => engineOf(state)?.feeds[0]?.wire.problem ?? null).toBeNull();
  });
  it('Go on at the limit names the amount and starts it again', async () => {
    await open('dailyLimit');
    await userEvent.click(await button('Go on, up to 50 cents more'));
    await expect.poll(() => engineOf('dailyLimit')?.feeds[0]?.wire.problem ?? null).toBeNull();
  });
  it('the stock is empty: a new card is coming, and what is being written stands under Made, one press away', async () => {
    await open('writing');
    expect(await text(run['end.coming'])).toBeVisible();
    await userEvent.click(moreButton()!);
    expect(await screen.findByRole('menuitem', { name: 'Improve this Feed' })).toBeVisible();
    await userEvent.click(screen.getByRole('menuitem', { name: /^Made/ }));
    const made = within(await screen.findByRole('dialog', { name: 'Made' }, SOON));
    expect(await made.findByText('Your landing page')).toBeVisible();
  });
});

describe('what today cost', () => {
  it('what the key paid and what the sign-in covered are two lines, never one sum', async () => {
    await open('keyAndPlan', '/feed?sheet=settings');
    expect(await text('24 cents with your own key')).toBeVisible();
    expect(screen.getByText('42 cents at list price, covered by your sign-in')).toBeVisible();
    expect(screen.queryByText(/66 cents/)).toBeNull();
  });
  it('an unknown price is said in words, and no amount stands there', async () => {
    await open('noPrice', '/feed?sheet=settings');
    expect(await text('Price not known for a part of the work')).toBeVisible();
    expect(screen.queryByText(/cents|\$\d/)).toBeNull();
  });
});

describe('the cards', () => {
  it('three small open questions: each with its answer, before the press', async () => {
    await open('take');
    expect(await button('One by one')).toBeVisible();
    for (const [question, answer] of [['Install command', 'npm'], ['Length', 'One screen'], ['Demo', 'The first run']]) {
      expect(onScreen()).toHaveTextContent(`${question}${answer}`);
    }
  });
  it('answered for you: each with its question, All fine, and on the Map each can be taken back by itself', async () => {
    await open('forYou');
    expect(await button('All fine')).toBeVisible();
    const items = engineOf('forYou')!.feeds[0]!.cards.find((c) => c.kind === 'for_you')!.items;
    expect(items.length).toBeGreaterThan(1);
    for (const i of items) expect(onScreen()).toHaveTextContent(`${i.question}${i.value}`);
    // They count before the press: the Map has them already.
    for (const i of items) expect(engineOf('forYou')!.feeds[0]!.places.find((p) => p.id === i.place)?.state).toBe('for_you');
    await expect.poll(onScreen, SOON).toHaveTextContent(run['card.forYou']);
    await userEvent.click(moreButton()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: run['more.earlier'] }));
    await userEvent.click(within(await screen.findByRole('dialog', undefined, SOON)).getByRole('button', { name: strings['map.title'] }));
    const map = within(await screen.findByRole('dialog', { name: strings['map.title'] }, SOON));
    const backs = await map.findAllByRole('button', { name: /^Take back / }, SOON);
    expect(backs.length).toBeGreaterThan(1);
    await userEvent.click(backs[0]!);
    await expect.poll(() => map.queryAllByRole('button', { name: /^Take back / }).length, SOON).toBe(backs.length - 1);
  });
  it('a notice: the message of a repair stands on its button before the press', async () => {
    await open('notice');
    expect(await button(/^Repair it Change Node 20 to Node 22 in README\.md, and show me the line\.$/)).toBeVisible();
    await userEvent.click(await button(/^Repair it/));
    await expect.poll(() => engineOf('notice')!.feeds[0]!.cards.find((c) => c.kind === 'notice')?.answer?.kind, SOON).toBe('repair');
  });
});

describe('the sheets', () => {
  it('the Map calls what nobody chose still open, and Change decides it anew', async () => {
    await open('played', '/feed?sheet=map');
    const map = await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 });
    expect((await within(map).findAllByText('still open')).length).toBeGreaterThan(0);
    await userEvent.click(within(map).getByRole('button', { name: 'Change Price' }));
    const field = await screen.findByRole('textbox', { name: 'Your answer to: Price' });
    await userEvent.clear(field);
    await userEvent.type(field, '12 €');
    await userEvent.click(await button('Use this'));
    await expect.poll(() => engineOf('played')?.feeds[0]?.places.find((p) => p.id === 'price')?.value).toBe('12 €');
    await expect.poll(() => screen.queryByRole('textbox', { name: 'Your answer to: Price' })).toBeNull();
    expect(within(map).getByText('12 €')).toBeVisible();
  });
  it('Change on the Map: the first letter takes the place of the old answer', async () => {
    await open('played', '/feed?sheet=map');
    const map = await screen.findByRole('dialog', { name: 'Map' }, { timeout: 5000 });
    await userEvent.click(await within(map).findByRole('button', { name: 'Change Price' }));
    const field = await screen.findByRole('textbox', { name: 'Your answer to: Price' });
    await expect.poll(() => document.activeElement === field).toBe(true);
    await userEvent.keyboard('9 €');
    expect(field).toHaveValue('9 €');
  });
  it('Make it again on a draft out of date: the button goes, and it is written once', async () => {
    await open('stale', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const sheet = within(await screen.findByRole('dialog', { name: 'Your landing page' }, SOON));
    await userEvent.click((await sheet.findAllByRole('button', { name: 'Make it again' }, SOON))[0]!);
    // Taken: the list stands there again, and the thing is in work.
    expect(await screen.findByRole('dialog', { name: 'Made' }, SOON)).toBeVisible();
    await expect.poll(() => screen.queryByRole('button', { name: 'Make it again' }), SOON).toBeNull();
    expect(engineOf('stale')!.feeds[0]!.jobs.filter((j) => j.kind === 'draft')).toHaveLength(1);
  });
  it('a draft of a Feed without a folder: says so once and leads to Settings', async () => {
    await open('played', '/feed?sheet=made');
    const opens = await button('Open Your landing page');
    engineOf('played')!.patch(engineOf('played')!.feeds[0]!.wire.id as string, { folder: '' });
    await userEvent.click(opens);
    const sheet = await screen.findByRole('dialog', { name: 'Your landing page' }, { timeout: 5000 });
    expect((await within(sheet).findAllByText(strings['made.noFolder'], undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    // Not `disabled`: the kit leaves a button that has a reason in reach of the keyboard.
    expect(await within(sheet).findByRole('button', { name: 'Put in' })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Settings' }));
    expect(await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 })).toBeVisible();
  });
  it('Put in finds the folder gone: says that, and leads to Settings', async () => {
    await open('played', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const engine = engineOf('played')!;
    const { wire } = engine.feeds[0]!;
    const { folder } = wire;
    // The agent refuses with the same code as for a Feed without a folder; this page still knows the folder.
    const putIn = engine.putIn.bind(engine);
    engine.putIn = (...of) => {
      wire.folder = '';
      try { return putIn(...of); } finally { wire.folder = folder; }
    };
    const sheet = await screen.findByRole('dialog', { name: 'Your landing page' }, { timeout: 5000 });
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Put in' }));
    expect(await within(sheet).findByText('The folder of this Feed is gone, or the agent may not write to it. Choose another one in Settings.', undefined, { timeout: 5000 })).toBeVisible();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Settings' }));
    expect(await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 })).toBeVisible();
  });
  it.each([
    ['draft', true],
    ['put_in', false],
  ])('Put in is refused and the draft is "%s": made again first only when its own text is no longer the one that was made', async (state, first) => {
    await open('played', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const sheet = await screen.findByRole('dialog', { name: 'Your landing page' }, { timeout: 5000 });
    let asked = 0;
    engineOf('played')!.putIn = () => {
      asked++;
      throw new EngineError(409, 'made_not_ready', { state, stale: false });
    };
    await userEvent.click(await within(sheet).findByRole('button', { name: 'Put in' }));
    await expect.poll(() => asked).toBe(1);
    await within(sheet).findByRole('alert', undefined, { timeout: 5000 });
    expect(within(sheet).queryAllByText('This has changed since you saw it. Make it again first.')).toHaveLength(first ? 1 : 0);
    expect(within(sheet).queryAllByRole('button', { name: 'Put in' })).toHaveLength(first ? 0 : 1);
  });
  it('decided after the draft was finished and not named by the agent: counted, listed on a press, and nothing is held up', async () => {
    await open('later', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const sheet = await screen.findByRole('dialog', { name: 'Your landing page' }, { timeout: 5000 });
    const more = await within(sheet).findByRole('button', { name: '2 more things were decided since this draft.' }, { timeout: 5000 });
    expect(within(sheet).getByRole('button', { name: 'Make it again' })).toBeEnabled();
    expect(within(sheet).getByRole('button', { name: 'Put in' })).toBeEnabled();
    const after = engineOf('later')!.feeds[0]!.places.filter((x) => Date.now() - Date.parse(x.at) < 300_000 && x.state === 'decided');
    expect(after).toHaveLength(2);
    await userEvent.click(more);
    for (const x of after) expect(await within(sheet).findByText(x.question)).toBeVisible();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Put in' }));
    await expect.poll(() => engineOf('later')!.feeds[0]!.made.find((m) => m.file === 'landing.html')!.state).toBe('put_in');
  });
  it('a page draft is a picture of itself: no script of it is anywhere, and it loads nothing; Put in is there only after it was opened', async () => {
    // Nothing is laid out in a test, and without a width there is no picture.
    const wide = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(600);
    onTestFinished(() => { wide.mockRestore(); });
    await open('played', '/feed?sheet=made');
    const list = await screen.findByRole('dialog', { name: 'Made' }, { timeout: 5000 });
    const opens = await within(list).findByRole('button', { name: 'Open Your landing page' });
    expect(within(list).queryByRole('button', { name: 'Put in' })).toBeNull();
    const engine = engineOf('played')!;
    const real = engine.content.bind(engine);
    const given: string[] = [];
    engine.content = (id, made) => {
      const all = real(id, made);
      given.push(String(all.content).replace('</body>', '<script src="https://example.com/a.js"></script><script>top.ranHere = 1</script><iframe src="https://example.com/"></iframe></body>'));
      return { ...all, content: given.at(-1) };
    };
    await userEvent.click(opens);
    // The frame out of sight that finds out how high the page is: it runs our own script, and none of the page's.
    await expect.poll(() => document.querySelector('[data-feed-page] iframe'), SOON).not.toBeNull();
    expect(given.at(-1)).toContain('ranHere');
    const measures = document.querySelector('[data-feed-page] iframe')!;
    expect(measures.getAttribute('sandbox')).toBe('allow-scripts');
    expect(measures.getAttribute('srcdoc')).toContain("default-src 'none'");
    expect(measures.getAttribute('srcdoc')).not.toMatch(/ranHere|example\.com/);
    const picture = await screen.findByRole('img', { name: /a draft\. Scripts in it do not run here/ }, { timeout: 8000 });
    const src = picture.getAttribute('src')!;
    expect(src).toMatch(/^data:image\/svg\+xml;/);
    expect(decodeURIComponent(src)).toContain('my-cli');
    expect(decodeURIComponent(src)).not.toMatch(/<script|<iframe|ranHere|example\.com/);
    // In a picture nothing can be pressed: another website's address is opened from the list under the page.
    expect(document.querySelector('[data-feed-page] iframe')).toBeNull();
    await userEvent.click(await button(/^Other websites it links to/));
    expect(screen.getByRole('link', { name: /^https:\/\/github\.com\// })).toHaveAttribute('target', '_blank');
    expect(await button('Put in')).toBeEnabled();
    expect(screen.getByText(/^Goes to \/home\/user\/my-cli\//)).toBeVisible();
  });
  it('a draft that was Not for me cannot be put in', async () => {
    await open('rejected', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    expect((await screen.findAllByText('You said Not for me, so it cannot be put in.', undefined, { timeout: 5000 }))[0]).toBeVisible();
    expect(await button('Put in')).toHaveAttribute('aria-disabled', 'true');
  });
  it('a draft out of date says what it was made for and can be made again', async () => {
    await open('stale', '/feed?sheet=made');
    expect((await screen.findAllByText(/^Made for /, undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    await userEvent.click(await button('Open Your landing page'));
    // Both the note above the question and the opened draft have it.
    for (const b of await screen.findAllByRole('button', { name: 'Make it again' })) expect(b).toBeEnabled();
    // As it is it cannot be put in any more: making it again stands in that button's place.
    expect(screen.queryByRole('button', { name: 'Put in' })).toBeNull();
    expect(screen.queryByText(/^Goes to /)).toBeNull();
  });
  it('an answer changed on another device: Put in is refused, says why, and Make it again takes its place', async () => {
    await open('played', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const put = await button('Put in');
    const m = engineOf('played')!.feeds[0]!.made.find((x) => x.title === 'Your landing page' && x.state === 'draft')!;
    // The page has not read this yet.
    Object.assign(m, { stale: true, made_for: '9 €' });
    await userEvent.click(put);
    expect(await screen.findByText('This has changed since you saw it. Make it again first.', undefined, { timeout: 5000 })).toBeVisible();
    await expect.poll(() => screen.queryByRole('button', { name: 'Put in' })).toBeNull();
    expect(m.state).toBe('draft');
    expect((await screen.findAllByText('Made for 9 €.', undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
    const again = screen.getAllByRole('button', { name: 'Make it again' });
    await userEvent.click(again[again.length - 1]!);
    await expect.poll(() => engineOf('played')!.feeds[0]!.jobs.some((j) => j.title === 'Your landing page')).toBe(true);
  });
  it('made again: the older version leads to the newer one, and goes out of the folder before that one goes in', async () => {
    await open('newer', '/feed?sheet=made');
    // The one before says that it is the older one, in its row and in the name of its button.
    const older = await button('Open Your landing page, an older version');
    expect(screen.getByText('put in, an older version')).toBeVisible();
    await userEvent.click(older);
    expect(await text('There is a newer version of this.')).toBeVisible();
    await userEvent.click(await button('Back to Made'));
    // The page behind the window shows the newest one too.
    await there(() => screen.findByText('put in, an older version', undefined, { timeout: 5000 }));
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Open Your landing page' }));
    expect((await screen.findAllByText(strings['made.olderIn'], undefined, { timeout: 5000 }))[0]).toBeVisible();
    expect(await button('Put in')).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(await button('Take it out'));
    await expect.poll(() => engineOf('newer')!.feeds[0]!.made.some((m) => m.state === 'put_in')).toBe(false);
    await expect.poll(() => screen.getByRole('button', { name: 'Put in' }).getAttribute('aria-disabled')).not.toBe('true');
    // The newer one lies there now: the older one says so, and does not offer to take that one out.
    await userEvent.click(await button('Put in'));
    await expect.poll(() => engineOf('newer')!.feeds[0]!.made.some((m) => m.state === 'put_in')).toBe(true);
    await userEvent.click(await button('Back to Made'));
    await userEvent.click(await button('Open Your landing page, an older version'));
    expect(await button('Open the newer one')).toBeVisible();
    expect(await button('Put in')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText('An older version is in the folder. Take it out first.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Take it out' })).toBeNull();
  });
  it('a draft that is tried again while it stands open: no "Make it again" beside it', async () => {
    await open('draftFailed', '/feed?sheet=made');
    await userEvent.click(await button('Open Your landing page'));
    const engine = engineOf('draftFailed')!;
    const f = engine.feeds[0]!;
    const m = f.made.find((x) => x.title === 'Your landing page')!;
    const sheet = await screen.findByRole('dialog', { name: m.title }, { timeout: 5000 });
    expect(await within(sheet).findByRole('button', { name: 'Make it again' }, { timeout: 5000 })).toBeVisible();
    m.state = 'writing';
    engine.bump(f);
    await expect.poll(() => within(sheet).queryByRole('button', { name: 'Make it again' }), { timeout: 5000 }).toBeNull();
  });
  it('ten wishes: says so, with the way to remove one, and takes no eleventh', async () => {
    await open('tenWishes');
    await improve();
    expect((await screen.findAllByText('There are ten wishes already. Remove one first.', undefined, { timeout: 5000 }))[0]).toBeVisible();
    // No suggestion is offered while there is no room for one.
    expect(screen.queryByRole('button', { name: 'Bigger questions' })).toBeNull();
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Learned' }));
    expect(await text('Ask me more about issue 10')).toBeVisible();
  });
  it('one press on a wish counts at once, closes the sheet, stands in the line with its Undo, and under Learned', async () => {
    await open('running');
    await improve();
    await userEvent.click(await button('Bigger questions'));
    await expect.poll(lineSays, SOON).toMatch(/^Changed: bigger questions\./);
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    expect(settingsOf('running').wishes.map((w) => w.text)).toEqual(['Bigger questions']);
    await improve();
    await userEvent.click(await button(strings['learned.title']));
    expect(await screen.findByRole('dialog', { name: strings['learned.title'] }, SOON)).toHaveTextContent('Bigger questions');
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog'), SOON).toBeNull();
    await userEvent.click(await button(/^Undo: Changed: bigger questions/));
    await expect.poll(() => settingsOf('running').wishes.length).toBe(0);
    await expect.poll(lineSays, SOON).toBe('Support desk is waiting for your answer.');
  });
  it('what was said in Improve goes from the line with the next answer', async () => {
    await open('running');
    await improve();
    await userEvent.click(await button('Bigger questions'));
    await expect.poll(lineSays, SOON).toMatch(/^Changed: bigger questions\./);
    await userEvent.click(document.querySelector('[data-now] [data-feed-answers] button')!);
    await expect.poll(lineSays, SOON).not.toMatch(/bigger questions/);
    expect(settingsOf('running').wishes.map((w) => w.text)).toEqual(['Bigger questions']);
  });
  it('Settings: who pays is said, and no answer without the person is offered', async () => {
    await open('running', '/feed?sheet=settings');
    expect(await text('Your Claude plan')).toBeVisible();
    expect(screen.getByRole('dialog')).not.toHaveTextContent(/Answer by itself|Suggested answers/);
    // Looking at Settings changes nothing.
    expect(settingsOf('running').models.setup).toBe('auto');
  });
  it('Back closes a sheet, and never opens again one that was closed', async () => {
    const { router } = await open('running');
    const settings = async (): Promise<void> => {
      await expect.poll(moreButton, { timeout: 5000 }).not.toBeNull();
      await userEvent.click(moreButton()!);
      await userEvent.click(await screen.findByRole('menuitem', { name: run['more.settings'] }));
      await screen.findByRole('dialog', { name: strings['set.title'] }, { timeout: 5000 });
    };
    await settings();
    act(() => { router.history.back(); });
    await expect.poll(() => screen.queryByRole('dialog'), { timeout: 5000 }).toBeNull();
    await settings();
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => screen.queryByRole('dialog')).toBeNull();
    await expect.poll(() => router.history.canGoBack()).toBe(false);
  });
  it('two Feeds: the other one is in the menu of the name', async () => {
    await open('two');
    await expect.poll(moreButton, { timeout: 5000 }).not.toBeNull();
    await userEvent.click(moreButton()!);
    const other = await screen.findByRole('menuitem', { name: /^API docs/ });
    expect(other).toBeVisible();
    // With how many cards wait there, as its agent counts them.
    expect(other).toHaveTextContent(/API docs\s*\d+ cards? waits?$/);
  });
});

describe('only the card', () => {
  it('has the card with Next and a way back, and nothing of the Feed around it', async () => {
    await open('running', '/feed?view=card');
    await expect.poll(onScreen, SOON).not.toBeNull();
    expect(within(onScreen()!).getByRole('button', { name: 'Later' })).toBeVisible();
    expect(await button('Back to the Hub')).toBeVisible();
    expect(screen.queryByRole('button', { name: run['more.button'] })).toBeNull();
  });
});
