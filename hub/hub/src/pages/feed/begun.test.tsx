// A new Feed from beside a Bot, from its first question to its first card: the conversation is never left, and nothing that was
// answered is ever lost. Wrong once: "Start" led to another page and took the chat away, and whoever left there began again.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { useSearchParam } from '@kit';
import { answers, botKeyOf, fixtureWorld, reply, type FixtureRule } from '@core';
import { cryptIdleForTests } from '@core/cryptStore';
import Beside from './beside';
import { saidOf, type Said } from './begun';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { keepBegun, useBegun } from './keep';
import page from './page';
import strings from './parts/Beside.strings.en.json';
import first from './parts/First.strings.en.json';
import { routes } from './routes';
import pageStrings from './strings.en.json';
import { cardStands, moreButton, onScreen } from './testRig';

beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(async () => {
  dropDecks();
  resetFixtureServer();
  await cryptIdleForTests();
});

const SLOW = { timeout: 5000 };
const LONG = 30000;
const SCOUT = 'computer~realm~scout';
const said = (words: string, slots: Record<string, string>): string => Object.entries(slots).reduce((out, [k, v]) => out.replace(`{{${k}}}`, v), words);
const press = async (name: string | RegExp): Promise<void> => {
  await screen.findByRole('button', { name }, SLOW);
  await cardStands();
  await userEvent.click(screen.getByRole('button', { name }));
};
const made = (state = 'besideNone') => engineOf(state)!.feeds.map((f) => f.wire);
const chat = () => screen.getByRole('textbox', { name: 'Message the Bot' });

/** The Bot's page in small: its chat box, the panel, and the address that holds what the panel shows. Any address without `host`
 *  is the Feed's own page. One render for both, for a new one begins with an empty storage. */
let target = '';
const besideBot = async (state = 'besideNone', bot = SCOUT, rules: FixtureRule[] = []) => {
  const { default: View } = await import('./view');
  const Bots = () => {
    const [shown, setShown] = useState(bot);
    const [open, setOpen] = useState(true);
    target = shown;
    return (
      <>
        <h1>Bots</h1>
        <textarea aria-label="Message the Bot" />
        <button type="button" onClick={() => { setOpen(!open); setShown(bot); }}>{open ? 'Close the panel' : 'Open the panel'}</button>
        <button type="button" onClick={() => setShown(`${bot}~new`)}>New Feed from the page</button>
        {open && <Beside target={shown} onTarget={setShown} />}
      </>
    );
  };
  const Site = () => {
    const [host] = useSearchParam('host');
    return host === 'bots' ? <Bots /> : host === 'nothing' ? <h1>Nothing</h1> : <View />;
  };
  const { router } = await renderPage({ ...page, load: () => Promise.resolve({ default: Site }) }, { state, path: '/feed?host=bots', rules });
  const go = (path: string) => act(async () => { router.history.push(path); await router.load(); });
  /** The tab is loaded anew at an address: its memory is gone, what it stored is not. */
  const reload = async (path = '/feed?host=bots'): Promise<void> => {
    await act(cryptIdleForTests);
    await go('/feed?host=nothing');
    await screen.findByRole('heading', { name: 'Nothing' });
    dropDecks();
    await go(path);
  };
  return { router, reload };
};
const start = () => press(said(strings.start, { bot: 'Scout' }));

describe('beside a Bot', () => {
  it('from Start to the first card: the chat is there all the while, with the words that are half written', async () => {
    const { router } = await besideBot();
    const before = router.state.location.href;
    await userEvent.type(chat(), 'half a line');
    await start();
    expect(await screen.findByText(first.choose, undefined, SLOW)).toBeVisible();
    expect(document.querySelector('[data-feed-note]')).toHaveTextContent(first.long);
    expect(target).toBe(`${SCOUT}~new`);
    // Pressed in here, so its keys act in here.
    await waitFor(() => expect(document.querySelector('[data-feed-place]')).toHaveFocus());
    await press(/^my-cli/);
    await press(first['need.page']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made()).toMatchObject([{ name: 'my-cli', bots: ['scout'], state: 'new' }]);
    expect(target).toBe(`${SCOUT}~${String(made()[0]!.id)}`);
    await press(pageStrings['start.press']);
    // The running Feed, at its first card.
    await expect.poll(onScreen, SLOW).not.toBeNull();
    expect(router.state.location.href).toBe(before);
    expect(chat()).toHaveValue('half a line');
  }, LONG);

  it.each([[1, first['need.page']], [2, first['when.never']]] as const)('left after %i of 3 answers, closed and loaded anew: it goes on at the same question, and nothing was made', async (n, next) => {
    const { reload } = await besideBot();
    await start();
    await press(/^my-cli/);
    if (n === 2) await press(first['need.page']);
    await screen.findByRole('button', { name: next }, SLOW);
    // Closed and opened again.
    await userEvent.click(screen.getByRole('button', { name: 'Close the panel' }));
    await userEvent.click(chat());
    await userEvent.click(screen.getByRole('button', { name: 'Open the panel' }));
    expect(await screen.findByRole('button', { name: next }, SLOW)).toBeVisible();
    await reload();
    expect(await screen.findByRole('button', { name: next }, SLOW)).toBeVisible();
    expect(made()).toEqual([]);
    // What was answered is written on the draft, and what is left can be answered.
    expect(within(screen.getByRole('region', { name: first.sheet })).getAllByText('my-cli').length).toBeGreaterThan(0);
    if (n === 1) await press(first['need.page']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect(made()).toMatchObject([{ name: 'my-cli', goal: ['my-cli', first['need.page'], first['when.never']].join('\n'), folder: '/home/user/my-cli', bots: ['scout'] }]);
  }, LONG);

  describe('closed right after the third answer, before the computer has answered', () => {
    /** The third answer is sent, its reply waits until `letGo`, and the panel is closed. */
    const closed = async () => {
      let letGo = (): void => undefined;
      const gate = new Promise<void>((r) => { letGo = r; });
      const slow = reply(routes.create, async (req) => {
        await gate;
        return answers.ok(engineOf('besideNone')!.create(req.body as never));
      });
      const { router } = await besideBot('besideNone', SCOUT, [slow]);
      await start();
      await press(/^my-cli/);
      await press(first['need.page']);
      await press(first['when.never']);
      await userEvent.click(screen.getByRole('button', { name: 'Close the panel' }));
      return { router, letGo: () => act(async () => { letGo(); await new Promise((r) => { setTimeout(r, 200); }); }) };
    };
    it('it stays closed, the address stays, and opened again it is at the Feed that was made', async () => {
      const { router, letGo } = await closed();
      const before = router.state.location.href;
      await letGo();
      await expect.poll(() => made().length, SLOW).toBe(1);
      expect(target).toBe(SCOUT);
      expect(router.state.location.href).toBe(before);
      await userEvent.click(screen.getByRole('button', { name: 'Open the panel' }));
      expect(await screen.findByText(first.ready, undefined, SLOW)).toBeVisible();
      expect(made()).toHaveLength(1);
    }, LONG);
    it('opened again before the reply: it goes on to that Feed, and makes no second one', async () => {
      const { letGo } = await closed();
      await userEvent.click(screen.getByRole('button', { name: 'Open the panel' }));
      await letGo();
      expect(await screen.findByText(first.ready, undefined, SLOW)).toBeVisible();
      expect(made()).toHaveLength(1);
      expect(target).toBe(`${SCOUT}~${String(made()[0]!.id)}`);
    }, LONG);
  });

  it('a question that is gone on with takes no keyboard from the chat', async () => {
    await besideBot();
    await start();
    await press(/^my-cli/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    await userEvent.click(screen.getByRole('button', { name: 'Close the panel' }));
    await userEvent.click(chat());
    // The host opens it by itself, as after a reload.
    act(() => { screen.getByRole('button', { name: 'Open the panel' }).click(); });
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    expect(chat()).toHaveFocus();
  }, LONG);

  it('Start over returns to an empty field and leaves no answers after reload', async () => {
    const { reload } = await besideBot();
    await start();
    await press(/^my-cli/);
    await press(pageStrings['set.over']);
    expect(await screen.findByRole('textbox', { name: pageStrings['begin.words'] }, SLOW)).toHaveValue('');
    expect(target).toBe(`${SCOUT}~new`);
    await reload();
    expect(await screen.findByRole('button', { name: said(strings.start, { bot: 'Scout' }) }, SLOW)).toBeVisible();
    expect(made()).toEqual([]);
  }, LONG);

  it('where other Feeds are: it stands in their list as not started, goes on from there, and can be thrown away there', async () => {
    await besideBot('beside');
    await press(said(strings.start, { bot: 'Scout' }));
    await press(/^acme-api/);
    await press(pageStrings['made.close']);
    expect(await screen.findByText('New Feed, not started, 1 of 3 answered', undefined, SLOW)).toBeVisible();
    await press(pageStrings['top.goOn']);
    expect(await screen.findByRole('button', { name: first['need.page'] }, SLOW)).toBeVisible();
    await press(pageStrings['made.close']);
    await press(first.drop);
    expect(await screen.findByRole('button', { name: said(strings.start, { bot: 'Scout' }) }, SLOW)).toBeVisible();
  }, LONG);

  it('Close on the first question keeps the unfinished words for this Bot', async () => {
    await besideBot('beside');
    const begin = () => press(said(strings.start, { bot: 'Scout' }));
    const field = () => screen.findByRole('textbox', { name: pageStrings['begin.words'] }, SLOW);
    await begin();
    await userEvent.type(await field(), 'Plan my release');
    await press(pageStrings['made.close']);
    await begin();
    expect(await field()).toHaveValue('Plan my release');
  }, LONG);

  it('restarting beside another Bot asks the first Bot of the deleted Feed', async () => {
    const host = 'computer~realm~release-notes';
    await besideBot('besideOthers', host);
    await expect.poll(moreButton, SLOW).not.toBeNull();
    await userEvent.click(moreButton()!);
    await userEvent.click(await screen.findByRole('menuitem', { name: pageStrings['set.restart'] }));
    const dialog = within(await screen.findByRole('alertdialog'));
    await userEvent.click(dialog.getByRole('button', { name: pageStrings['set.over'] }));
    expect(await screen.findByText('What should Support desk work on?', undefined, SLOW)).toBeVisible();
    expect(made('besideOthers')).toEqual([]);
    expect(target).toBe(`${host}~new`);
    expect(chat()).toBeVisible();
    // Left, the next one is this Bot's again, also when the page around it opens it.
    await press(pageStrings['made.close']);
    await expect.poll(() => target, SLOW).toBe(host);
    await userEvent.click(screen.getByRole('button', { name: 'New Feed from the page' }));
    expect(await screen.findByText('What should Release notes work on?', undefined, SLOW)).toBeVisible();
  }, LONG);

  it('a Bot that is in a Feed: a new one begins in here too, and the menu names it', async () => {
    const { router } = await besideBot('beside', 'computer~realm~support-desk');
    const before = router.state.location.href;
    const menu = () => userEvent.click(moreButton()!);
    await expect.poll(onScreen, SLOW).not.toBeNull();
    await menu();
    await userEvent.click(await screen.findByRole('menuitem', { name: first.choose }));
    await press(/^acme-api/);
    await press(pageStrings['made.close']);
    await expect.poll(onScreen, SLOW).not.toBeNull();
    await menu();
    await userEvent.click(await screen.findByRole('menuitem', { name: 'New Feed, not started, 1 of 3 answered' }));
    expect(await screen.findByRole('button', { name: first['need.page'] }, SLOW)).toBeVisible();
    expect(router.state.location.href).toBe(before);
  }, LONG);
});

describe('on the Feed’s page', () => {
  const COMPUTER = fixtureWorld.computers[0]!.id;
  const KEY = botKeyOf(COMPUTER, fixtureWorld.realms[0]!.id, 'scout');
  /** Where one press on the way back leads; then the page is here again. */
  const opens = async (router: Awaited<ReturnType<typeof besideBot>>['router']): Promise<unknown> => {
    await userEvent.click(await screen.findByRole('button', { name: said(strings.toBotNamed, { bot: 'Scout' }) }, SLOW));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'));
    const to = { ...router.state.location.search };
    await act(async () => { router.history.back(); await router.load(); });
    return to;
  };

  it('made big from beside the Bot: the same question, and one press leads back to it', async () => {
    const { router, reload } = await besideBot('besideNone', KEY);
    await start();
    await press(/^my-cli/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    await reload(`/feed?begin=1&bot=scout&from=${encodeURIComponent(KEY)}`);
    expect(await screen.findByRole('button', { name: first['need.page'] }, SLOW)).toBeVisible();
    expect(await opens(router)).toMatchObject({ sel: KEY, tab: 'feed', feed: 'new' });
    expect(await screen.findByRole('button', { name: first['need.page'] }, SLOW)).toBeVisible();
    // The way back stays when the Feed is made, and leads to that Feed.
    await press(first['need.page']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    expect((router.state.location.search as Record<string, unknown>).from).toBe(KEY);
    expect(await opens(router)).toMatchObject({ sel: KEY, tab: 'feed', feed: String(made()[0]!.id) });
  }, LONG);

  it('a resumed first Feed keeps its asking Bot after Start over clears its last answer', async () => {
    const { reload } = await besideBot();
    await start();
    await press(/^my-cli/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    await reload('/feed');
    await press(pageStrings['set.over']);
    expect(await screen.findByText('What should Scout work on?', undefined, SLOW)).toBeVisible();
    expect(await screen.findByRole('textbox', { name: pageStrings['begin.words'] }, SLOW)).toHaveValue('');
  }, LONG);

  it('Esc leads back like that press, but never while something is typed or a view is open', async () => {
    const { router, reload } = await besideBot('besideNone', KEY);
    await start();
    await press(/^my-cli/);
    await reload(`/feed?begin=1&bot=scout&from=${encodeURIComponent(KEY)}`);
    await press(pageStrings['card.own']);
    await userEvent.type(await screen.findByRole('textbox'), 'half a line{Escape}');
    expect(router.state.location.pathname).toBe('/feed');
    await press(pageStrings['card.ownCancel']);
    await press(first['need.page']);
    await press(first['when.never']);
    await screen.findByText(first.ready, undefined, SLOW);
    await press(pageStrings['back.change']);
    await screen.findByRole('dialog', undefined, SLOW);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(router.state.location.pathname).toBe('/feed');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'));
    expect(router.state.location.search).toMatchObject({ sel: KEY, tab: 'feed', feed: String(made()[0]!.id) });
  }, LONG);

  it('one that is begun stands in the menu with how far it is, and none but the Bot of this computer and realm has a way back', async () => {
    const { reload } = await besideBot('beside', KEY);
    await press(said(strings.start, { bot: 'Scout' }));
    await press(/^acme-api/);
    await screen.findByRole('button', { name: first['need.page'] }, SLOW);
    await reload(`/feed?from=${encodeURIComponent('another~realm~scout')}`);
    await expect.poll(moreButton, SLOW).not.toBeNull();
    await userEvent.click(moreButton()!);
    expect(await screen.findByRole('menuitem', { name: 'New Feed, not started, 1 of 3 answered' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Back to/ })).toBeNull();
  }, LONG);
});

describe('where the answers lie', () => {
  const [HERE = '', THERE = ''] = fixtureWorld.computers.map((c) => c.id);
  const one: Said = { text: 'my-cli', own: false, choice: { id: 'folder:/home/user/my-cli', text: 'my-cli', sub: '', topic: { kind: 'folder', name: 'my-cli', path: '/home/user/my-cli', at: null } } };
  const begun = (computer: string, key = 'here') => renderHook(() => useBegun({ key, computer })).result;

  it('each computer, each realm and each Bot has its own, and every tab sees them', async () => {
    await besideBot();
    const [here, there, realm] = [begun(HERE), begun(THERE), begun(HERE, 'another realm')];
    act(() => keepBegun({ key: 'here', computer: HERE, bot: 'scout' }, [one]));
    expect(here.current).toEqual([{ bot: 'scout', said: [one] }]);
    expect(there.current).toEqual([]);
    expect(realm.current).toEqual([]);
    act(() => keepBegun({ key: 'here', computer: HERE, bot: 'desk' }, [one, { text: 'By Friday', own: true, choice: null }]));
    act(() => keepBegun({ key: 'here', computer: HERE, bot: 'scout' }, []));
    expect(here.current.map((b) => [b.bot, b.said.length])).toEqual([['desk', 2]]);
  });

  it.each(['address', 'bot'])('an old %s is plain text and cannot add another Bot', (kind) => {
    const text = kind === 'bot' ? 'Chief' : 'my-site.example';
    const choice = { id: `${kind}:${text}`, text, sub: '', topic: { kind, name: text, id: 'chief' } };
    const second = { text: 'Notes', own: true, choice: null };
    expect(saidOf([{ text, own: false, choice }, second])).toEqual([{ text, own: true, choice: null }, second]);
  });

  it('what is not whole is not gone on with', () => {
    expect(saidOf([one, { text: 'By Friday', own: true, choice: null }])).toHaveLength(2);
    for (const bad of [[], [{ ...one, text: '' }], [one, null], [one, { text: 'x', own: false, choice: { id: 1 } }]]) expect(saidOf(bad)).toBeNull();
  });
});
