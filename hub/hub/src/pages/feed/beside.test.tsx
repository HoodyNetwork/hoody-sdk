// The Feed beside a Bot's conversation: the same card in little room. Its own choices never change the address of the page around
// it, its keys act only while the focus is in it, and a Bot without a Feed is put into one from here.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { StrictMode, useState } from 'react';
import { act, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { Drawer, useSearchParam } from '@kit';
import Beside from './beside';
import { dropDecks, refreshFeeds } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import { byNeed } from './links';
import page from './page';
import { routes } from './routes';
import pageStrings from './strings.en.json';
import strings from './parts/Beside.strings.en.json';
import { SAMPLE_MODELS } from './sampleEngine';
import { cardStands } from './testRig';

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
/** The panel in a drawer, as on a phone. The addresses it leads to show the Feed's own page. */
const onPhone = async (bot: string) => {
  const { default: View } = await import('./view');
  const Phone = () => {
    const [host] = useSearchParam('host');
    return host ? <Drawer title="Feed" resizeKey="beside-test" isOpen onOpenChange={() => undefined}><Host first={`computer~realm~${bot}`} /></Drawer> : <View />;
  };
  return renderPage({ ...page, load: () => Promise.resolve({ default: Phone }) }, { state: 'beside', path: '/feed?host=bots' });
};
const nameOf = (feed: string): string => said(pageStrings['top.menu'], { name: feed });
/** The question stands there and takes a press: one that comes right after it appeared answers nothing (still.ts). */
const question = async (words: string) => {
  const found = await screen.findByRole('heading', { name: words }, { timeout: 5000 });
  await cardStands();
  return found;
};
const FIRST = 'Who do you make the candles for?';
const NEXT = 'Where do people hear of it first?';
const said = (words: string, slots: Record<string, string>): string => Object.entries(slots).reduce((out, [k, v]) => out.replace(`{{${k}}}`, v), words);

describe('a Bot that is in a Feed', () => {
  it('shows the question that waits; an answer is given here and taken back here, and the address stays', async () => {
    const { router } = await beside('support-desk');
    const before = router.state.location.href;
    await question(FIRST);
    await userEvent.click(screen.getByRole('button', { name: 'Regular customers' }));
    await question(NEXT);
    const note = document.querySelector<HTMLElement>('[data-feed-note]')!;
    expect(note.textContent).toMatch(/^You decided: Who you make them for/);
    await userEvent.click(within(note).getByRole('button', { name: pageStrings['line.undo'] }));
    await question(FIRST);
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
    await userEvent.click(await screen.findByRole('button', { name: pageStrings['card.own'] }));
    await userEvent.type(await screen.findByRole('textbox', { name: pageStrings['card.ownLabel'] }), 'Small hotels');
    before.unmount();
    // The panel comes while somebody writes to the Bot already.
    const Late = () => {
      const [on, setOn] = useState(false);
      return <><h1>Bots</h1><textarea aria-label="Message the Bot" onFocus={() => setOn(true)} />{on && <Host first="computer~realm~support-desk" />}</>;
    };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Late }) }, { state: 'beside', path: '/feed?host=bots' });
    const chat = await screen.findByRole('textbox', { name: 'Message the Bot' });
    await userEvent.click(chat);
    expect(await screen.findByRole('textbox', { name: pageStrings['card.ownLabel'] }, { timeout: 5000 })).toHaveValue('Small hotels');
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
    expect(await screen.findByText(said(strings.notStarted, { feed: 'Garden' }), undefined, { timeout: 5000 })).toBeVisible();
    expect(told.filter((x) => !x.endsWith(`~${other}`))).toEqual([]);
  }, 30000);

  it('a view is opened in it, not in the address', async () => {
    const { router } = await beside('support-desk');
    const before = router.state.location.href;
    await question(FIRST);
    await userEvent.click(screen.getByRole('button', { name: pageStrings['top.improve'] }));
    expect(await screen.findByRole('textbox', { name: pageStrings['improve.label'] })).toBeInTheDocument();
    expect(router.state.location.href).toBe(before);
  }, 30000);

  it('on a phone a view opens on the Feed’s page, and the words for a question that was withdrawn come with it', async () => {
    await onPhone('support-desk');
    await question(FIRST);
    await userEvent.click(await screen.findByRole('button', { name: pageStrings['card.own'] }));
    await userEvent.type(await screen.findByRole('textbox', { name: 'Your answer' }), 'Small hotels by the sea');
    const engine = engineOf('beside')!;
    const f = engine.feeds[0]!;
    engine['withdraw'](f, f.cards.find((c) => c.title === FIRST)!);
    engine.bump(f);
    expect(await screen.findByText('This no longer needs an answer.', undefined, { timeout: 5000 })).toBeVisible();
    await cardStands();
    await userEvent.click(await screen.findByRole('button', { name: 'Use my words' }));
    const map = await screen.findByRole('dialog', { name: pageStrings['top.map'] }, { timeout: 5000 });
    expect(await within(map).findByRole('textbox', { name: /^Your answer to: / }, { timeout: 5000 })).toHaveValue('Small hotels by the sea');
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
    await screen.findByRole('button', { name: nameOf('Reading club') }, { timeout: 5000 });
    expect(told).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: nameOf('Reading club') }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Candle shop' }));
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
  }, 30000);

  it('none was named: it says which it shows, and an answer changes neither', async () => {
    await beside('support-desk');
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
    await userEvent.click(screen.getByRole('button', { name: 'Regular customers' }));
    await question(NEXT);
    expect(told).toHaveLength(1);
  }, 30000);

  const settings = () => screen.queryByRole('dialog', { name: pageStrings['set.title'] });
  /** Opens Settings of the Feed `name` from its menu. */
  const openSettings = async (name: string): Promise<HTMLElement> => {
    await userEvent.click(await screen.findByRole('button', { name: nameOf(name) }, { timeout: 5000 }));
    await userEvent.click(await screen.findByRole('menuitem', { name: pageStrings['top.settings'] }));
    return screen.findByRole('dialog', { name: pageStrings['set.title'] }, { timeout: 5000 });
  };
  const takeOut = async (sheet: HTMLElement, bot: string): Promise<void> => {
    await userEvent.click(within(sheet).getByRole('button', { name: pageStrings['set.bots'] }));
    await userEvent.click(await within(sheet).findByRole('checkbox', { name: bot }));
  };

  it('taken out of the one whose Settings are open: the other is shown, without Settings over it', async () => {
    await beside('support-desk');
    await question(FIRST);
    const sheet = await openSettings('Candle shop');
    // The host was told which Feed is shown and names it since: that closes nothing.
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
    await takeOut(sheet, 'Support desk');
    await screen.findByRole('button', { name: nameOf('Reading club') }, { timeout: 5000 });
    await expect.poll(settings, { timeout: 5000 }).toBeNull();
    // Its own Settings open as ever, and stay.
    await openSettings('Reading club');
    await new Promise((r) => { setTimeout(r, 100); });
    expect(settings()).toBeVisible();
  }, 30000);

  it('taken out of its only one and put in again: Settings do not open by themselves', async () => {
    await beside('support-desk');
    await question(FIRST);
    engineOf('beside')!.feeds.find((f) => f.wire.name === 'Reading club')!.wire.bots = [];
    await takeOut(await openSettings('Candle shop'), 'Support desk');
    await userEvent.click(await screen.findByRole('button', { name: said(strings.putName, { bot: 'Support desk', feed: 'Candle shop' }) }, { timeout: 5000 }));
    await question(FIRST);
    await new Promise((r) => { setTimeout(r, 100); });
    expect(settings()).toBeNull();
  }, 30000);

  it('the Bots page names the other one while Settings are open: they do not stay over it', async () => {
    const Names = () => {
      const [target, setTarget] = useState('computer~realm~support-desk~feed_0001');
      return <><h1>Bots</h1><button type="button" onClick={() => setTarget('computer~realm~support-desk~feed_000l')}>Reading club</button><Beside target={target} onTarget={setTarget} /></>;
    };
    await renderPage({ ...page, load: () => Promise.resolve({ default: Names }) }, { state: 'beside', path: '/feed?host=bots' });
    await question(FIRST);
    await openSettings('Candle shop');
    // Behind the open drawer the page is hidden from a press and from the names; the host acts by itself here.
    fireEvent.click(screen.getByText('Reading club', { selector: 'button' }));
    await expect.poll(settings, { timeout: 5000 }).toBeNull();
    expect(await screen.findByRole('button', { name: nameOf('Reading club') }, { timeout: 5000 })).toBeInTheDocument();
  }, 30000);

  it('a Feed it is not in was named: it shows one it is in, and says so', async () => {
    await beside('support-desk', 'beside', '~feed_gone');
    await question(FIRST);
    expect(told).toEqual(['computer~realm~support-desk~feed_0001']);
  }, 30000);
});

describe('a Bot that is in none', () => {
  it('is put into a Feed with one press, and the first card stands there', async () => {
    await beside('scout');
    await userEvent.click(await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'Candle shop' }) }, { timeout: 5000 }));
    await question(FIRST);
  }, 30000);

  it('one that was put in from another device meanwhile stays in the Feed', async () => {
    await beside('scout');
    const put = await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'Candle shop' }) }, { timeout: 5000 });
    const candles = engineOf('beside')!.feeds.find((f) => f.wire.name === 'Candle shop')!;
    const before = candles.wire.bots as string[];
    candles.wire.bots = [...before, 'night-desk'];
    await userEvent.click(put);
    await question(FIRST);
    expect(candles.wire.bots).toEqual([...before, 'night-desk', 'scout']);
  }, 30000);

  describe('while the list is read once more for the press', () => {
    /** The panel, with a button that closes it; from the press on, a read of the list waits until `letGo`. */
    const held = async () => {
      let isHeld = false;
      let letGo = (): void => undefined;
      const gate = new Promise<void>((r) => { letGo = r; });
      const read = vi.fn();
      const rule = reply(routes.list, async () => {
        read();
        await gate;
        return answers.ok(engineOf('beside')!.list());
      }, { when: () => isHeld });
      const Closes = () => {
        const [on, setOn] = useState(true);
        return <><h1>Bots</h1><button type="button" onClick={() => setOn(false)}>Close</button>{on && <StrictMode><Host first="computer~realm~scout" /></StrictMode>}</>;
      };
      await renderPage({ ...page, load: () => Promise.resolve({ default: Closes }) }, { state: 'beside', path: '/feed?host=bots', rules: [rule] });
      const put = await screen.findByRole('button', { name: said(strings.putName, { bot: 'Scout', feed: 'Candle shop' }) }, { timeout: 5000 });
      const engine = engineOf('beside')!;
      const candles = engine.feeds.find((f) => f.wire.name === 'Candle shop')!;
      const sent = vi.spyOn(engine, 'patch');
      // Another device puts a Bot in, which this list does not have yet.
      candles.wire.bots = [...(candles.wire.bots as string[]), 'night-desk'];
      const bots = [...(candles.wire.bots as string[])];
      isHeld = true;
      await userEvent.click(put);
      await expect.poll(() => read.mock.calls.length).toBe(1);
      return { letGo, sent, bots, now: () => candles.wire.bots };
    };
    const aWhile = () => act(async () => { await new Promise((r) => { setTimeout(r, 150); }); });

    it('it is put in when that has come, beside the one from the other device', async () => {
      const h = await held();
      h.letGo();
      await question(FIRST);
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

    it('another read takes its place: the list from before is not sent either, and the row says that it could not be read', async () => {
      const h = await held();
      act(refreshFeeds);
      expect(await screen.findByText(pageStrings['read.failed'], undefined, { timeout: 5000 })).toBeVisible();
      h.letGo();
      await aWhile();
      expect(h.sent).not.toHaveBeenCalled();
      expect(h.now()).toEqual(h.bots);
    }, 30000);
  });

  it('a new Feed begins on the Feed’s page, with this Bot in it', async () => {
    const { router } = await beside('scout', 'besideNone');
    await userEvent.click(await screen.findByRole('button', { name: said(strings.start, { bot: 'Scout' }) }, { timeout: 5000 }));
    await waitFor(() => expect(router.state.location.href).toContain('scout'));
    expect(router.state.location.pathname).toBe('/feed');
  }, 30000);

  it('one that is open to visitors can be in none: it says why and offers nothing', async () => {
    await beside('front-desk');
    expect(await screen.findByText(said(strings.visitors, { bot: 'Front desk' }), undefined, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText(strings.visitorsBody)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Front desk/ })).toBeNull();
  }, 30000);
});
