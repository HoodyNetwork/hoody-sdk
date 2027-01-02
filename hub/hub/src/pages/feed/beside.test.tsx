// The Feed beside a Bot's conversation: the same card in little room. Its own choices never change the address of the page around
// it, its keys act only while the focus is in it, and a Bot without a Feed is put into one from here.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, useState } from 'react';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, botsListRoute, reply } from '@core';
import { transport } from '@core/transport';
import { Drawer } from '@kit';
import Beside from './beside';
import { dropDecks, feedsNow, refreshFeeds } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { TakeOut, byNeed } from './links';
import page from './page';
import { routes } from './routes';
import pageStrings from './strings.en.json';
import strings from './parts/Beside.strings.en.json';
import first from './parts/First.strings.en.json';
import run from './parts/Run.strings.en.json';
import takeOut from './parts/TakeOut.strings.en.json';
import { SAMPLE_MODELS } from './sampleEngine';
import { cardStands, moreButton, onScreen } from './testRig';

beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

/** What the panel said it shows, in order. */
let told: string[] = [];
/** It keeps what the panel shows, as the Bots page does in its address. */
function Host({ first }: { first: string }) {
  const [target, setTarget] = useState(first);
  return <Beside target={target} onTarget={(next) => { told.push(next); setTarget(next); }} />;
}
/** The panel in a page with a field of its own, as the Bots page has its chat box. */
const beside = (bot: string, state = 'beside', feed = '') => {
  told = [];
  return renderPage(
    { ...page, load: () => Promise.resolve({ default: () => <><h1>Bots</h1><textarea aria-label="Message the Bot" /><Host first={`computer~realm~${bot}${feed}`} /></> }) },
    { state, path: '/feed?host=bots' },
  );
};
/** The panel in a drawer, as on a phone. */
const onPhone = (bot: string, state = 'beside') => {
  told = [];
  const Phone = () => <Drawer title="Feed" resizeKey="beside-test" isOpen onOpenChange={() => undefined}><Host first={`computer~realm~${bot}`} /></Drawer>;
  return renderPage({ ...page, load: () => Promise.resolve({ default: Phone }) }, { state, path: '/feed?host=bots' });
};
/** Opens the menu of the Feed `feed` once that is the one shown: only the other ones stand in it. */
const menuOf = async (feed: string): Promise<void> => {
  await expect.poll(async () => {
    const button = moreButton();
    if (!button) return false;
    await userEvent.click(button);
    if (screen.queryByRole('menu') && !screen.queryByRole('menuitem', { name: feed })) return true;
    await userEvent.keyboard('{Escape}');
    return false;
  }, { timeout: 5000, interval: 200 }).toBe(true);
};
const close = async (): Promise<void> => { await userEvent.keyboard('{Escape}'); };
/** The question stands there and takes a press: one that comes right after it appeared answers nothing (still.ts). */
const question = async (words: string) => {
  const found = await screen.findByRole('heading', { name: words }, { timeout: 5000 });
  await cardStands();
  return found;
};
/** The draft of a Feed that is not started, over its Start. */
const startOf = async (feed: string) => {
  await screen.findByText(first.ready, undefined, { timeout: 5000 });
  return within(screen.getByRole('region', { name: first.sheet })).getByText(feed);
};
const FIRST = 'Who do you make the tool for?';
const NEXT = 'Where do people hear of it first?';
const said = (words: string, slots: Record<string, string>): string => Object.entries(slots).reduce((out, [k, v]) => out.replace(`{{${k}}}`, v), words);

describe('a Bot that is in a Feed', () => {
  it('shows the question that waits; an answer is given here and taken back here, and the address stays', async () => {
    const { router } = await beside('support-desk');
    const before = router.state.location.href;
    await question(FIRST);
    await userEvent.click(screen.getByRole('button', { name: 'Solo developers' }));
    await question(NEXT);
    await userEvent.click(within(document.querySelector<HTMLElement>('[data-feed-line]')!).getByRole('button', { name: 'Undo: Solo developers' }));
    await question(FIRST);
    await expect.poll(() => document.querySelector('[data-now]')?.getAttribute('aria-label')).toBe(FIRST);
    expect(router.state.location.href).toBe(before);
  }, 30000);

  it('beside a Bot of Global, while All realms is shown: its question is there too', async () => {
    await renderPage({ ...page, load: () => Promise.resolve({ default: () => <Host first="computer~global~support-desk" /> }) }, { state: 'beside', path: '/feed?host=bots', realm: 'all' });
    expect(await question(FIRST)).toBeVisible();
  }, 30000);

  it('takes no keyboard when it opens, and what is typed to the Bot answers nothing', async () => {
    await beside('support-desk');
    const chat = screen.getByRole('textbox', { name: 'Message the Bot' });
    await userEvent.click(chat);
    await question(FIRST);
    expect(chat).toHaveFocus();
    await userEvent.type(chat, '1 2 3 s n');
    expect(chat).toHaveValue('1 2 3 s n');
    expect(await question(FIRST)).toBeInTheDocument();
  }, 30000);

  it('words begun in it earlier open again, and the keyboard stays with who writes to the Bot', async () => {
    const before = await beside('support-desk');
    await question(FIRST);
    await userEvent.click(within(onScreen()!).getByRole('button', { name: pageStrings['card.own'] }));
    await userEvent.type(await screen.findByRole('textbox', { name: run['card.ownLabel'] }), 'Small hotels');
    before.unmount();
    // The panel comes while somebody writes to the Bot already.
    const Late = () => {
      const [on, setOn] = useState(false);
      return <><h1>Bots</h1><textarea aria-label="Message the Bot" onFocus={() => setOn(true)} />{on && <Host first="computer~realm~support-desk" />}</>;
    };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Late }) }, { state: 'beside', path: '/feed?host=bots' });
    const chat = await screen.findByRole('textbox', { name: 'Message the Bot' });
    await userEvent.click(chat);
    expect(await screen.findByRole('textbox', { name: run['card.ownLabel'] }, { timeout: 5000 })).toHaveValue('Small hotels');
    expect(chat).toHaveFocus();
    await userEvent.type(chat, 'Hello');
    expect(chat).toHaveValue('Hello');
  }, 30000);

  it('a Feed the Bots page names before it is in this list: it is read for, and no other one takes its place', async () => {
    let other = '';
    const Newer = () => {
      const [target, setTarget] = useState('computer~realm~support-desk');
      return <><h1>Bots</h1><button type="button" onClick={() => setTarget(`computer~realm~support-desk~${other}`)}>Garden</button><Beside target={target} onTarget={(next) => { told.push(next); setTarget(next); }} /></>;
    };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Newer }) }, { state: 'beside', path: '/feed?host=bots' });
    await question(FIRST);
    // Another device made it, with this Bot.
    other = String(engineOf('beside')!.create({ name: 'Garden', goal: 'Plant in April', models: SAMPLE_MODELS.auto, bots: ['support-desk'] }).id);
    told = [];
    await userEvent.click(screen.getByRole('button', { name: 'Garden' }));
    expect(await startOf('Garden')).toBeVisible();
    expect(told.filter((x) => !x.endsWith(`~${other}`))).toEqual([]);
  }, 30000);

  describe('a Feed is named that this list does not have yet, and the one read for it is given up', () => {
    /** The panel shows CLI launch and is closed; then another device makes Garden, with the same Bot. `open`: again, with Garden. */
    const garden = async () => {
      told = [];
      let isHeld = false;
      let letGo = (): void => undefined;
      const gate = new Promise<void>((r) => { letGo = r; });
      const rule = reply(routes.list, async () => {
        await gate;
        return answers.ok(engineOf('beside')!.list());
      }, { when: () => isHeld });
      const Opens = () => {
        const [target, setTarget] = useState('computer~realm~support-desk');
        return (
          <>
            <h1>Bots</h1>
            <button type="button" onClick={() => setTarget('')}>Close</button>
            <button type="button" onClick={() => setTarget(`computer~realm~support-desk~${engineOf('beside')!.feeds.at(-1)!.wire.id}`)}>Garden</button>
            {target !== '' && <StrictMode><Host key={target} first={target} /></StrictMode>}
          </>
        );
      };
      await renderPage({ ...page, load: () => Promise.resolve({ default: Opens }) }, { state: 'beside', path: '/feed?host=bots', rules: [rule] });
      await question(FIRST);
      await userEvent.click(screen.getByRole('button', { name: 'Close' }));
      engineOf('beside')!.create({ name: 'Garden', goal: 'Plant in April', models: SAMPLE_MODELS.auto, bots: ['support-desk'] });
      told = [];
      return { hold: () => { isHeld = true; }, letGo, open: () => userEvent.click(screen.getByRole('button', { name: 'Garden' })) };
    };
    const isShown = () => startOf('Garden');

    it('by the second start of the view: it is shown all the same', async () => {
      const g = await garden();
      await g.open();
      expect(await isShown()).toBeVisible();
      expect(told).toEqual([]);
    }, 30000);

    it('by another read of the list: it is shown when that one has come', async () => {
      const g = await garden();
      g.hold();
      await g.open();
      act(refreshFeeds);
      await act(async () => { await new Promise((r) => { setTimeout(r, 100); }); });
      expect(told).toEqual([]);
      g.letGo();
      expect(await isShown()).toBeVisible();
      expect(told).toEqual([]);
    }, 30000);
  });

  it('a view is opened in it, not in the address', async () => {
    const { router } = await beside('support-desk');
    const before = router.state.location.href;
    await question(FIRST);
    await menuOf('CLI launch');
    await userEvent.click(await screen.findByRole('menuitem', { name: run['more.settings'] }));
    expect(await screen.findByRole('dialog', { name: pageStrings['set.title'] })).toBeInTheDocument();
    expect(router.state.location.href).toBe(before);
  }, 30000);

  it('the Map in the sentence opens inside the Feed drawer and keeps the address of the chat', async () => {
    const { router } = await onPhone('support-desk', 'nothingNew');
    const before = router.state.location.href;
    await userEvent.click(await screen.findByRole('link', { name: 'Map' }, { timeout: 5000 }));
    expect(await screen.findByRole('heading', { name: 'Map' }, { timeout: 5000 })).toBeVisible();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(router.state.location.href).toBe(before);
  }, 30000);

  it('on a phone a view takes the card’s place in the drawer, and the way back leads to the same card', async () => {
    const { router } = await onPhone('support-desk');
    const before = router.state.location.href;
    await question(FIRST);
    for (const name of ['more.earlier', 'more.settings'] as const) {
      await menuOf('CLI launch');
      await userEvent.click(await screen.findByRole('menuitem', { name: run[name] }));
      expect(await screen.findByRole('heading', { name: run[name] }, { timeout: 5000 })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: pageStrings['panel.back'] }));
      await question(FIRST);
      expect(document.querySelector('[data-feed-place]')).toHaveFocus();
    }
    // One drawer all the while, and the address of the chat.
    expect(document.querySelectorAll('[data-hub-overlay], [role="dialog"]')).toHaveLength(1);
    expect(router.state.location.href).toBe(before);
  }, 30000);

  it('on a phone the words for a question that was withdrawn stay to be read in there', async () => {
    await onPhone('support-desk');
    await question(FIRST);
    await userEvent.click(within(onScreen()!).getByRole('button', { name: pageStrings['card.own'] }));
    await userEvent.type(await screen.findByRole('textbox', { name: run['card.ownLabel'] }), 'Small hotels by the sea');
    const engine = engineOf('beside')!;
    const f = engine.feeds[0]!;
    engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
    engine.bump(f);
    await expect.poll(() => onScreen()?.textContent, { timeout: 5000 }).toContain(run['card.gone']);
    expect(document.querySelector('[data-now]')).toHaveAttribute('aria-label', FIRST);
    expect(onScreen()).toHaveTextContent('Small hotels by the seaNot sent');
  }, 30000);
});

describe('a Bot that is in two', () => {
  it('the one with the most questions is meant where nobody named one; one that does not run asks nothing', () => {
    const f = (id: string, state: string, waiting: number) => ({ id, state, waiting });
    const order = [f('new', 'new', 0), f('paused', 'paused', 9), f('few', 'running', 1), f('most', 'running', 4)].sort(byNeed);
    expect(order.map((x) => x.id)).toEqual(['most', 'few', 'paused', 'new']);
  });

  it('shows the one that was named, and says which it shows when another is chosen in its menu', async () => {
    await beside('support-desk', 'beside', '~feed_000l');
    await menuOf('API docs');
    expect(told).toEqual([]);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'CLI launch' }));
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
  }, 30000);

  it('none was named: it says which it shows, and an answer changes neither', async () => {
    await beside('support-desk');
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
    await userEvent.click(screen.getByRole('button', { name: 'Solo developers' }));
    await question(NEXT);
    expect(told).toHaveLength(1);
  }, 30000);

  it('none was named: the one where this Bot has questions is meant, not the one where only the others have some', async () => {
    await beside('release-notes');
    await waitFor(() => expect(told).toEqual(['computer~realm~release-notes~feed_000l']), { timeout: 8000 });
  }, 30000);

  const settings = () => screen.queryByRole('dialog', { name: pageStrings['set.title'] });
  /** Opens Settings of the Feed `name` from its menu. */
  const openSettings = async (name: string): Promise<HTMLElement> => {
    await menuOf(name);
    await userEvent.click(await screen.findByRole('menuitem', { name: run['more.settings'] }));
    return screen.findByRole('dialog', { name: pageStrings['set.title'] }, { timeout: 5000 });
  };
  const takeOut = async (sheet: HTMLElement, bot: string): Promise<void> => {
    await userEvent.click(within(sheet).getByRole('button', { name: pageStrings['set.bots'] }));
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: bot }));
  };

  it('taken out of the one whose Settings are open: the other is shown, without Settings over it', async () => {
    await beside('support-desk');
    await question(FIRST);
    const sheet = await openSettings('CLI launch');
    // The host was told which Feed is shown and names it since: that closes nothing.
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
    await takeOut(sheet, 'Support desk');
    await expect.poll(settings, { timeout: 5000 }).toBeNull();
    // Its own Settings open as ever, and stay.
    await openSettings('API docs');
    await new Promise((r) => { setTimeout(r, 100); });
    expect(settings()).toBeVisible();
  }, 30000);

  it('taken out of it on another device while its Settings are open: the other is shown, without Settings over it', async () => {
    await beside('support-desk');
    await question(FIRST);
    await openSettings('CLI launch');
    const engine = engineOf('beside')!;
    const candles = engine.feeds.find((f) => f.wire.name === 'CLI launch')!;
    engine.patch(candles.wire.id as string, { bots: (candles.wire.bots as string[]).filter((b) => b !== 'support-desk') });
    await expect.poll(settings, { timeout: 10_000 }).toBeNull();
    await menuOf('API docs');
    await close();
  }, 30000);

  it('taken out of its only one and put in again: Settings do not open by themselves', async () => {
    await beside('support-desk');
    await question(FIRST);
    engineOf('beside')!.feeds.find((f) => f.wire.name === 'API docs')!.wire.bots = [];
    await takeOut(await openSettings('CLI launch'), 'Support desk');
    await userEvent.click(await screen.findByRole('button', { name: said(strings.putName, { bot: 'Support desk', feed: 'CLI launch' }) }, { timeout: 5000 }));
    await question(FIRST);
    await new Promise((r) => { setTimeout(r, 100); });
    expect(settings()).toBeNull();
  }, 30000);

  it('the Bots page names the other one while Settings are open: they do not stay over it', async () => {
    const Names = () => {
      const [target, setTarget] = useState('computer~realm~support-desk~feed_0001');
      return <><h1>Bots</h1><button type="button" onClick={() => setTarget('computer~realm~support-desk~feed_000l')}>API docs</button><Beside target={target} onTarget={setTarget} /></>;
    };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Names }) }, { state: 'beside', path: '/feed?host=bots' });
    await question(FIRST);
    await openSettings('CLI launch');
    // Behind the open drawer the page is hidden from a press and from the names; the host acts by itself here.
    fireEvent.click(screen.getByText('API docs', { selector: 'button' }));
    await expect.poll(settings, { timeout: 5000 }).toBeNull();
    await menuOf('API docs');
    await close();
  }, 30000);

  it('a Feed it is not in was named: it shows one it is in, and says so', async () => {
    await beside('support-desk', 'beside', '~feed_gone');
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
  }, 30000);
});

describe('a Bot that is in none', () => {
  /** The Feed stands there. Scout has asked nothing in it yet, and what the others ask is counted, not shown as its own. */
  const isIn = async () => {
    expect(await screen.findByText(/^\d+ more questions from other Bots in this Feed\.$/, undefined, { timeout: 5000 })).toBeVisible();
    expect(screen.getByText('Nothing new right now.')).toBeVisible();
    expect(screen.queryByRole('heading', { name: FIRST })).toBeNull();
  };
  it('is put into a Feed with one press, and that Feed stands there', async () => {
    await beside('scout');
    await userEvent.click(await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'CLI launch' }) }, { timeout: 5000 }));
    await isIn();
  }, 30000);

  it('while All realms is shown too: the list read for the press and the change both name Global, as the agent wants it', async () => {
    const rules = [reply(botsListRoute, answers.ok({ items: [{ id: 'scout', name: 'Scout', realm: 'global', pending_gate: null }] }))];
    await renderPage({ ...page, load: () => Promise.resolve({ default: () => <Host first="computer~global~scout" /> }) }, { state: 'beside', path: '/feed?host=bots', realm: 'all', rules });
    const put = await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'CLI launch' }) }, { timeout: 5000 });
    // The realm stands only in the address a call is sent to: the request a sample rule gets does not carry it.
    const sent = vi.spyOn(transport(), 'fetch');
    await userEvent.click(put);
    await isIn();
    const named = (route: unknown) => [...new Set(sent.mock.calls.filter(([, , meta]) => meta.route === route).map(([url]) => new URL(url).searchParams.get('realm')))];
    expect(named(routes.list)).toEqual(['global']);
    expect(named(routes.update)).toEqual(['global']);
    expect(engineOf('beside')!.feeds.find((f) => f.wire.name === 'CLI launch')!.wire.bots).toContain('scout');
  }, 30000);

  it('one that was put in from another device meanwhile stays in the Feed', async () => {
    await beside('scout');
    const put = await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'CLI launch' }) }, { timeout: 5000 });
    const candles = engineOf('beside')!.feeds.find((f) => f.wire.name === 'CLI launch')!;
    const before = candles.wire.bots as string[];
    candles.wire.bots = [...before, 'night-desk'];
    await userEvent.click(put);
    await isIn();
    expect(candles.wire.bots).toEqual([...before, 'night-desk', 'scout']);
  }, 30000);

  describe('while the list is read once more for the press', () => {
    /** The panel, with a button that closes it; from the press on, a read of the list waits until `letGo`. `stands`: the list before
     *  it was read in the very millisecond of the press. */
    const held = async (clock?: 'stands') => {
      let isHeld = false;
      let letGo = (_?: 'unread'): void => undefined;
      const gate = new Promise<'unread' | undefined>((r) => { letGo = r; });
      const read = vi.fn();
      const rule = reply(routes.list, async () => {
        read();
        return (await gate) === 'unread' ? answers.lost() : answers.ok(engineOf('beside')!.list());
      }, { when: () => isHeld });
      const time = clock && vi.spyOn(Date, 'now').mockReturnValue(Date.now());
      const Closes = () => {
        const [on, setOn] = useState(true);
        return <><h1>Bots</h1><button type="button" onClick={() => setOn(false)}>Close</button>{on && <StrictMode><Host first="computer~realm~scout" /></StrictMode>}</>;
      };
      await renderPage({ ...page, load: () => Promise.resolve({ default: Closes }) }, { state: 'beside', path: '/feed?host=bots', rules: [rule] });
      const put = await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'CLI launch' }) }, { timeout: 5000 });
      const engine = engineOf('beside')!;
      const candles = engine.feeds.find((f) => f.wire.name === 'CLI launch')!;
      const sent = vi.spyOn(engine, 'patch');
      // Another device puts a Bot in, which this list does not have yet.
      candles.wire.bots = [...(candles.wire.bots as string[]), 'night-desk'];
      const bots = [...(candles.wire.bots as string[])];
      isHeld = true;
      await userEvent.click(put);
      await expect.poll(() => read.mock.calls.length).toBe(1);
      time?.mockRestore();
      return { letGo, sent, bots, now: () => candles.wire.bots };
    };
    const aWhile = () => act(async () => { await new Promise((r) => { setTimeout(r, 150); }); });

    it('it is put in when that has come, beside the one from the other device', async () => {
      const h = await held();
      h.letGo();
      await isIn();
      expect(h.now()).toEqual([...h.bots, 'scout']);
    }, 30000);

    it('the panel is closed: nothing is sent, so the Bot from the other device stays', async () => {
      const h = await held();
      await userEvent.click(screen.getByRole('button', { name: 'Close' }));
      await aWhile();
      h.letGo();
      await aWhile();
      expect(h.sent).not.toHaveBeenCalled();
      expect(h.now()).toEqual(h.bots);
    }, 30000);

    it.each([
      ['', undefined],
      [', and the list from before is as young as the press', 'stands' as const],
    ])('the list is asked for once more meanwhile%s: only the one that comes counts, so both Bots are in it', async (_, clock) => {
      const h = await held(clock);
      act(refreshFeeds);
      await aWhile();
      expect(h.sent).not.toHaveBeenCalled();
      h.letGo();
      await isIn();
      expect(h.now()).toEqual([...h.bots, 'scout']);
    }, 30000);

    it('it cannot be read: nothing is sent, and the row says so', async () => {
      const h = await held();
      h.letGo('unread');
      expect(await screen.findByText(pageStrings['read.failed'], undefined, { timeout: 5000 })).toBeVisible();
      expect(h.sent).not.toHaveBeenCalled();
      expect(h.now()).toEqual(h.bots);
    }, 30000);
  });


  it('one that is open to visitors can be in none: it says why and offers nothing', async () => {
    await beside('front-desk');
    expect(await screen.findByText(said(strings.visitors, { bot: 'Front desk' }), undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(strings.visitorsBody)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Front desk/ })).toBeNull();
  }, 30000);
});

// Taking a Bot out of a Feed from the Bot's own page: the other Bots of the Feed stay, and nothing is sent before the press.
it('sends the Feed without this Bot and with every other one, then closes', async () => {
  const closed = vi.fn();
  const Ask = () => <TakeOut feed="feed_0001" feedName="CLI launch" bot="support-desk" botName="Support desk" onClose={closed} />;
  await renderPage({ ...page, load: () => Promise.resolve({ default: Ask }) }, { state: 'beside', path: '/feed?host=bots' });
  const button = await screen.findByRole('button', { name: takeOut.do }, { timeout: 8000 });
  const before = (await feedsNow())?.find((f) => f.id === 'feed_0001')?.bots ?? [];
  expect(before).toContain('support-desk');
  expect(closed).not.toHaveBeenCalled();
  await userEvent.click(button);
  await waitFor(() => expect(closed).toHaveBeenCalledTimes(1), { timeout: 8000 });
  expect((await feedsNow())?.find((f) => f.id === 'feed_0001')?.bots).toEqual(before.filter((b) => b !== 'support-desk'));
}, 30_000);
