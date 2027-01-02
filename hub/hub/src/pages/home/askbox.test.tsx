// Vitest: Home's box in a browser (parts/AskBox.tsx). What is written goes to the one it names and to nobody else; a Bot that is gone
// or whose computer is off gets nothing sent past it; the words stay in the box until they are handed over.
import { render, screen, userEvent, waitFor } from '@app/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Answerers, BotAnswerer, ChatAnswerer } from './parts/answerers';

const R = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const st = vi.hoisted(() => ({
  who: { bots: [], chats: [], reading: false } as Pick<Answerers, 'bots' | 'chats' | 'reading'> & Partial<Answerers>,
  computers: [] as { id: string; name: string; running: boolean }[],
  hosts: undefined as { id: string; project: string; addressed: boolean }[] | undefined,
  to: undefined as { id: string; name: string } | undefined,
  ready: true,
  kept: [] as { id: string; name: string }[],
  left: vi.fn(async (_: unknown): Promise<string> => 'sends'),
  draft: vi.fn(),
  went: [] as string[],
  queued: '',
  known: new Map<string, unknown>(),
}));
vi.mock('./parts/answerers', async (real) => ({ ...(await real<object>()), useAnswerers: (): Answerers => ({ told: true, partial: false, unread: () => false, awaited: () => false, ...st.who }) }));
vi.mock('./parts/useWidgetPrefs', () => ({ useWriteTo: () => ({ to: st.to, ready: st.ready, keep: (x: { id: string; name: string }) => { st.kept.push(x); } }), useWidgetPrefs: () => ({ setFlag: () => undefined }) }));
vi.mock('@kit/hooks', async (real) => ({ ...(await real<object>()), useShellData: () => ({ realms: [], realmId: 'all', computers: st.computers, computerId: 'c1', botHosts: st.hosts }) }));
// What "@" lists for a Bot is its own part (pages/bots BotMentions, pages/mention): here it has one computer the Bot may use.
vi.mock('../bots/links', async (real) => {
  const { useEffect } = await import('react');
  const BotMentions = ({ onHost }: { onHost: (h: unknown) => void }) => {
    useEffect(() => {
      onHost({
        own: { id: 'c1' }, computers: [{ id: 'c1', name: 'atlas', color: null, state: 'running' }, { id: 'c2', name: 'borealis', color: null, state: 'running' }],
        recent: [], known: st.known, want: () => undefined, onPicked: () => undefined, folder: () => [], things: () => [], home: () => '/home/user/',
      });
    }, [onHost]);
    return null;
  };
  return { ...(await real<object>()), leaveForBot: st.left, BotMentions };
});
vi.mock('../ai/links', async (real) => ({ ...(await real<object>()), putDraft: st.draft }));
vi.mock('@kit', async (real) => {
  const kit = await real<{ setQueued: (target: string, q: 'on' | null) => void }>();
  return { ...kit, useGo: () => (href: string) => { st.went.push(href); }, setQueued: (target: string, q: 'on' | null) => { st.queued = target; kit.setQueued(target, q); } };
});
import { capture, CoreQueryProvider } from '@core';
import { mentionsKept } from '@kit/mention/mention.kept';
import { mentionsUnpacked } from '@kit/mention/mention.pure';
import { AskBox } from './parts/AskBox';
import { firstBot } from './parts/answerers';
import states from '@kit/states/Heard.strings.en.json';
import strings from './strings.en.json';
import { attemptsOf, attemptTarget, queuedOf, setQueued, takeBackToDraft } from '@kit';

const bot = (name: string, computer = 'c1', more: Partial<BotAnswerer> = {}): BotAnswerer => {
  const key = `${computer}~${R}~${name.toLowerCase()}`;
  return { id: `bot:${key}`, key, uid: `u-${name}`, name, realm: R, computer, computerName: computer === 'c1' ? 'atlas' : 'borealis', asks: false, working: false, atLimit: false, allowed: null, at: 0, ...more };
};
const chat = (sid: string): ChatAnswerer => ({ id: `chat:c1/${R}/${sid}`, name: 'Deploy', computer: 'c1', computerName: 'atlas', realm: R, sid, href: `/ai/c/${sid}?computer=atlas&realm=${R}`, at: 1, provider: 'other' });
const box = () => screen.getByRole<HTMLInputElement>('textbox');
/** With the "@" list open the field is a combobox. */
const field = () => document.querySelector('textarea')!;
const say = async (words: string) => { const u = userEvent.setup(); await u.type(box(), words); await u.keyboard('{Enter}'); };

beforeEach(() => {
  sessionStorage.clear();
  st.who = { bots: [bot('Digest', 'c1', { at: 9 }), bot('Chief')], chats: [], reading: false };
  st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: false }];
  st.hosts = undefined;
  st.to = undefined;
  st.ready = true;
  st.kept = [];
  st.went = [];
  st.left.mockReset().mockResolvedValue('sends');
  st.draft.mockReset();
  st.known = new Map();
});

describe('who is first', () => {
  it('Chief, on the computer in use before another; without a Chief the one that did something last', () => {
    expect(firstBot([bot('Digest', 'c1', { at: 9 }), bot('Chief', 'c2', { at: 8 }), bot('Chief', 'c1')], 'c1')?.id).toBe(bot('Chief').id);
    expect(firstBot([bot('Digest', 'c1', { at: 3 }), bot('Mira', 'c1', { at: 5 })], 'c1')?.name).toBe('Mira');
    expect(firstBot([], 'c1')).toBeUndefined();
  });
});

describe('what is written on Home', () => {
  it('goes to Chief and opens its chat', async () => {
    render(<AskBox />);
    await say('Restart the site');
    await waitFor(() => expect(st.went).toHaveLength(1));
    expect(st.left).toHaveBeenCalledTimes(1);
    expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief').key, uid: 'u-Chief', asks: false, words: 'Restart the site' });
    expect(decodeURIComponent(st.went[0]!)).toContain(bot('Chief').key);
  });

  it('"@": the whole box takes over where the person writes, with its list open; what is named goes with the words, also after a reload', async () => {
    const named = { kind: 'computer' as const, computer: { id: 'c2', name: 'borealis' }, name: 'borealis' };
    const view = render(<AskBox />, { wrapper: CoreQueryProvider });
    const u = userEvent.setup();
    await u.type(box(), 'Look at @');
    await screen.findByRole('listbox', {}, { timeout: 20_000 });
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('Look at @');
    expect(field().selectionStart).toBe(9);
    mentionsKept.add('home', [['@borealis/', named]]);
    st.known = new Map([['@borealis/', named]]);
    await u.type(field(), 'borealis/ please');
    view.unmount();
    render(<AskBox />, { wrapper: CoreQueryProvider });
    expect(field()).toHaveValue('Look at @borealis/ please');
    await waitFor(() => expect(screen.getByRole('button', { name: strings['to.send'] })).toBeEnabled(), { timeout: 20_000 });
    await u.type(field(), '{Enter}');
    await waitFor(() => expect(st.left).toHaveBeenCalledTimes(1));
    const { words } = st.left.mock.calls[0]![0] as { words: string };
    expect(mentionsUnpacked(words)).toMatchObject({ words: 'Look at @borealis/ please', list: [{ text: '@borealis/', kind: 'computer', computer: { id: 'c2' } }] });
  }, 60_000);

  it('the "@" button puts the sign where the caret stands, with a space before it, and opens the list', async () => {
    const u = userEvent.setup();
    render(<AskBox />);
    await u.type(box(), 'Look at');
    await u.click(screen.getByRole('button', { name: 'Mention something' }));
    expect(field()).toHaveValue('Look at @');
    expect(await screen.findByRole('listbox')).toBeInTheDocument();
    expect(st.left).not.toHaveBeenCalled();
  });

  it('"@": what is typed while the whole box is loaded stays, in order, and the keyboard with it', async () => {
    render(<AskBox />, { wrapper: CoreQueryProvider });
    const u = userEvent.setup();
    await u.type(box(), 'mail alice@company.com about');
    const small = field();
    // (It may have come already, between two letters.)
    await waitFor(() => expect(field()).not.toBe(small), { timeout: 3_000 }).catch(() => undefined);
    await u.keyboard(' it');
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue('mail alice@company.com about it');
  }, 60_000);

  it('"@": what was picked goes only as the chosen Bot may use it, and Send waits until that is known', async () => {
    const named = { kind: 'computer' as const, computer: { id: 'c9', name: 'secret' }, name: 'secret' };
    mentionsKept.signIn(capture().account ?? '');
    mentionsKept.add('home', [['@secret/', named]]);
    render(<AskBox />, { wrapper: CoreQueryProvider });
    const u = userEvent.setup();
    await u.click(box());
    await u.paste('Look at @secret/ now');
    await u.keyboard('{Enter}');
    // Pressed before the Bot's list was there: nothing went, or it went after it (and the box is empty, with nothing to send), but
    // never with the list of another one.
    await waitFor(() => { if (st.left.mock.calls.length === 0) expect(screen.getByRole('button', { name: strings['to.send'] })).toBeEnabled(); }, { timeout: 20_000 });
    if (st.left.mock.calls.length === 0) await u.type(field(), '{Enter}');
    await waitFor(() => expect(st.left).toHaveBeenCalledTimes(1));
    expect(st.left.mock.calls[0]![0]).toMatchObject({ words: 'Look at @secret/ now' });
  }, 60_000);

  it('a second press while the first is on its way hands over nothing', async () => {
    let done: (v: string) => void = () => undefined;
    st.left.mockReturnValue(new Promise((r) => { done = r; }));
    render(<AskBox />);
    await say('Once');
    await userEvent.setup().keyboard('{Enter}');
    expect(st.left).toHaveBeenCalledTimes(1);
    done('sends');
    await waitFor(() => expect(st.went).toHaveLength(1));
  });

  it('the message before is still on its way: nothing is taken, the words stay, and it says so', async () => {
    st.left.mockResolvedValue('before');
    render(<AskBox />);
    await say('Another');
    await screen.findByText(strings['to.before'].replace('{{name}}', 'Chief'), { exact: false });
    expect(box()).toHaveValue('Another');
    expect(st.went).toHaveLength(0);
  });

  it('the chosen one’s computer is off: nothing is sent, to nobody', async () => {
    st.to = { id: bot('Mira', 'c2').id, name: 'Mira' };
    render(<AskBox />);
    await say('Hello');
    expect(st.left).not.toHaveBeenCalled();
    expect(st.went).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent('borealis is off');
  });

  it('the only computer runs and does not answer: it says so with the way to it, offers no examples and sends nothing', async () => {
    st.who = { bots: [], chats: [], reading: false, partial: true, unread: () => true };
    st.computers = [{ id: 'c1', name: 'atlas', running: true }];
    st.hosts = [{ id: 'c1', project: 'p1', addressed: true }];
    render(<AskBox />);
    await say('Hello');
    expect(st.went).toHaveLength(0);
    expect(screen.getByRole('status')).toHaveTextContent(strings['ask.state.silent'].replace('{{name}}', 'atlas'));
    expect(screen.getByRole('link', { name: strings['to.start'].replace('{{computer}}', 'atlas') })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: strings['ask.chips'] })).toBeNull();
  });

  it('the chosen one is gone: nothing is sent; Chief is one press away and only that press chooses it', async () => {
    st.to = { id: bot('Mira').id, name: 'Mira' };
    render(<AskBox />);
    await say('Hello');
    expect(st.left).not.toHaveBeenCalled();
    await userEvent.setup().click(screen.getByRole('button', { name: strings['to.instead'].replace('{{name}}', 'Chief') }));
    expect(st.kept).toEqual([{ id: bot('Chief').id, name: 'Chief' }]);
    expect(box()).toHaveValue('Hello');
  });

  it('a chosen chat gets it in its own box, to go by itself; words that stand there already keep it from going', async () => {
    const c = chat('s1');
    st.who = { ...st.who, chats: [c] };
    st.to = { id: c.id, name: c.name };
    const view = render(<AskBox />);
    await say('Ship it');
    await waitFor(() => expect(st.went).toEqual([c.href]));
    // The chat's own box, by the name its page knows it under (whoever is signed in stands before it).
    const at = st.queued;
    expect(at.slice(at.indexOf('|'))).toBe(attemptTarget('', 'c1', R, 's1'));
    expect(attemptsOf(at).draft).toBe('Ship it');
    expect(queuedOf(at)).toBe('on');
    setQueued(at, null);
    view.unmount();
    takeBackToDraft(at, 'half a thought');
    render(<AskBox />);
    await say('Second');
    await waitFor(() => expect(st.went).toHaveLength(2));
    expect(queuedOf(at)).toBeNull();
    expect(attemptsOf(at).draft).toContain('half a thought');
  });

  it('no Bot yet: the words go into New Bot', async () => {
    st.who = { bots: [], chats: [], reading: false };
    render(<AskBox />);
    await say('Watch my site');
    expect(st.draft).toHaveBeenCalledWith('Watch my site');
    expect(st.went[0]).toContain('make=bot');
    expect(st.left).not.toHaveBeenCalled();
  });

  it('the chosen one is gone and there is no other: New Bot is one press away, with the words in it', async () => {
    st.who = { bots: [], chats: [], reading: false };
    st.to = { id: bot('Mira').id, name: 'Mira' };
    render(<AskBox />);
    await say('Watch my site');
    expect(st.went).toHaveLength(0);
    await userEvent.setup().click(screen.getByRole('button', { name: strings['to.goneMake'] }));
    expect(st.draft).toHaveBeenCalledWith('Watch my site');
    expect(st.went[0]).toContain('make=bot');
  });

  it('a reload finds the words in the box again, and sends nothing by itself', async () => {
    const view = render(<AskBox />);
    await userEvent.setup().type(box(), 'Half a sent');
    view.unmount();
    render(<AskBox />);
    expect(box()).toHaveValue('Half a sent');
    expect(st.left).not.toHaveBeenCalled();
    expect(st.went).toHaveLength(0);
  });

  describe('after a reload it is still for the one it was written to', () => {
    const typed = async (words: string) => {
      const view = render(<AskBox />);
      await userEvent.setup().type(box(), words);
      view.unmount();
    };
    const enter = async () => { await userEvent.setup().type(box(), '{Enter}'); };
    const got = () => st.left.mock.calls.map((c) => (c[0] as { botKey: string }).botKey);

    it('another Bot did something meanwhile and would be first now', async () => {
      st.who = { bots: [bot('Digest', 'c1', { at: 9 }), bot('Mira', 'c1', { at: 5 })], chats: [], reading: false };
      await typed('For Digest');
      st.who = { bots: [bot('Digest', 'c1', { at: 9 }), bot('Mira', 'c1', { at: 20 })], chats: [], reading: false };
      render(<AskBox />);
      await enter();
      await waitFor(() => expect(got()).toEqual([bot('Digest').key]));
    });

    it('the other computer’s Chief answers first: Send waits for the right one', async () => {
      st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
      st.who = { bots: [bot('Chief', 'c1'), bot('Chief', 'c2')], chats: [], reading: false };
      await typed('For atlas');
      st.who = { bots: [bot('Chief', 'c2')], chats: [], reading: true };
      const view = render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
      st.who = { bots: [bot('Chief', 'c2'), bot('Chief', 'c1')], chats: [], reading: false };
      view.rerender(<AskBox />);
      await enter();
      await waitFor(() => expect(got()).toEqual([bot('Chief', 'c1').key]));
    });

    it('the kept choice is not read yet: it is still that one', async () => {
      st.who = { bots: [bot('Chief'), bot('Mira')], chats: [], reading: false };
      st.to = { id: bot('Mira').id, name: 'Mira' };
      await typed('For Mira');
      st.to = undefined;
      st.ready = false;
      render(<AskBox />);
      await enter();
      await waitFor(() => expect(got()).toEqual([bot('Mira').key]));
    });

    it('that one is gone: nothing goes until the person chooses', async () => {
      await typed('For Chief');
      st.who = { bots: [bot('Digest')], chats: [], reading: false };
      render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
      await userEvent.setup().click(screen.getByRole('button', { name: strings['to.instead'].replace('{{name}}', 'Digest') }));
      await enter();
      await waitFor(() => expect(got()).toEqual([bot('Digest').key]));
    });

    it('its computer’s list could not be read: it is not called gone, nothing goes, and another can be chosen by hand', async () => {
      await typed('For Chief');
      st.who = { bots: [bot('Digest', 'c2')], chats: [], reading: false, partial: true, unread: (id) => id.startsWith('bot:c1~') };
      st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
      render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
      expect(screen.getByRole('status')).toBeEmptyDOMElement();
      const u = userEvent.setup();
      await u.click(screen.getByRole('button', { name: new RegExp(strings['to.label']) }));
      await u.click(await screen.findByRole('option', { name: /Digest/ }));
      await enter();
      await waitFor(() => expect(got()).toEqual([bot('Digest', 'c2').key]));
    });

    it('a new Bot of the same name is not that one: nothing goes until the person chooses it', async () => {
      st.who = { bots: [bot('Mira')], chats: [], reading: false };
      await typed('For the first Mira');
      st.who = { bots: [bot('Mira', 'c1', { uid: 'u-later' })], chats: [], reading: false };
      render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
      expect(screen.getByRole('status')).toHaveTextContent(strings['to.gone'].replace('{{name}}', 'Mira'));
      await userEvent.setup().click(screen.getByRole('button', { name: strings['to.instead'].replace('{{name}}', 'Mira') }));
      await enter();
      await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ uid: 'u-later' }));
    });

    it('chosen before its list was read: known by its own id from then on', async () => {
      st.to = { id: bot('Mira').id, name: 'Mira' };
      st.who = { bots: [], chats: [], reading: true };
      const view = render(<AskBox />);
      await userEvent.setup().type(box(), 'For the first Mira');
      st.who = { bots: [bot('Mira')], chats: [], reading: false };
      view.rerender(<AskBox />);
      view.unmount();
      st.who = { bots: [bot('Mira', 'c1', { uid: 'u-later' })], chats: [], reading: false };
      render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
    });

    it('there was no Bot, and one stands there now: they are still the first message of a new one', async () => {
      st.who = { bots: [], chats: [], reading: false };
      await typed('For a new one');
      st.who = { bots: [bot('Mira')], chats: [], reading: false };
      render(<AskBox />);
      await enter();
      expect(got()).toEqual([]);
      expect(st.draft).toHaveBeenCalledWith('For a new one');
      expect(st.went[0]).toContain('make=bot');
    });
  });

  describe('one computer does not answer', () => {
    const both = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
    const unread = (id: string) => id.startsWith('bot:c1~');
    const enter = async () => { await userEvent.setup().type(box(), '{Enter}'); };
    const waits = { bots: [bot('Chief', 'c2')], chats: [], reading: true, partial: true, unread };
    const silent = { ...waits, reading: false };
    const all = { bots: [bot('Chief', 'c1'), bot('Chief', 'c2')], chats: [], reading: false };

    it('nobody is chosen: the first of those that answered is named and gets the words', async () => {
      st.computers = both;
      st.who = silent;
      render(<AskBox />);
      expect(box().placeholder).toBe(strings['to.hint'].replace('{{name}}', 'Chief'));
      await say('Hello');
      await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c2').key }));
    });

    it('Enter came while it was still waited for: the words stay, and the next Enter sends them to the one who is named by then', async () => {
      st.computers = both;
      st.who = waits;
      const view = render(<AskBox />);
      await say('Early');
      expect(st.left).not.toHaveBeenCalled();
      expect(box()).toHaveValue('Early');
      st.who = silent;
      view.rerender(<AskBox />);
      expect(st.left).not.toHaveBeenCalled();
      await enter();
      await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c2').key, words: 'Early' }));
    });

    it('it answers while words stand in the box: they are still for the one who was named', async () => {
      st.computers = both;
      st.who = silent;
      const view = render(<AskBox />);
      await userEvent.setup().type(box(), 'Hello');
      st.who = all;
      view.rerender(<AskBox />);
      await enter();
      await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c2').key }));
    });

    it('the one used last lives there: that is said in the place of its name, nobody else gets the words, and another can be chosen', async () => {
      st.computers = both;
      st.to = { id: bot('Chief', 'c1').id, name: 'Chief' };
      st.who = silent;
      render(<AskBox />);
      await say('Hello');
      expect(st.left).not.toHaveBeenCalled();
      const pick = screen.getByRole('button', { name: new RegExp(strings['to.label']) });
      expect(pick).toHaveTextContent(states.missing.replace('{{names}}', 'atlas'));
      const u = userEvent.setup();
      await u.click(pick);
      await u.click(await screen.findByRole('option', { name: /Chief/ }));
      await enter();
      await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c2').key }));
    });

    it('a chat was used last and its list is only on its way: the computer is not named before the wait is over', () => {
      st.computers = both;
      st.to = { id: chat('s1').id, name: 'Deploy' };
      const list = { ...all, partial: false, unread: (id: string) => id.startsWith('chat:c1/') };
      st.who = { ...list, awaited: list.unread };
      const view = render(<AskBox />);
      const pick = () => screen.getByRole('button', { name: new RegExp(strings['to.label']) });
      const silentWords = states.missing.replace('{{names}}', 'atlas');
      expect(pick()).not.toHaveTextContent(silentWords);
      expect(screen.getByRole('button', { name: strings['to.send'] })).toHaveAttribute('aria-disabled', 'true');
      st.who = list;
      view.rerender(<AskBox />);
      expect(pick()).toHaveTextContent(silentWords);
    });
  });

  it('nobody is chosen and it is not known which computers there are: the first of the others does not get it, the right one does once it is there', async () => {
    st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
    st.who = { bots: [bot('Chief', 'c2')], chats: [], reading: false, told: false, partial: true, unread: (id) => id.startsWith('bot:c1~') };
    const view = render(<AskBox />);
    await say('For atlas');
    expect(st.left).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: strings['to.send'] })).toHaveAttribute('aria-disabled', 'true');
    st.who = { bots: [bot('Chief', 'c2'), bot('Chief', 'c1')], chats: [], reading: false };
    view.rerender(<AskBox />);
    await userEvent.setup().type(box(), '{Enter}');
    await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c1').key }));
  });

  it('asks for the first Bot only while every computer runs: one that restarts may have Bots', () => {
    st.who = { bots: [], chats: [], reading: false };
    st.computers = [{ id: 'c1', name: 'atlas', running: false }, { id: 'c2', name: 'borealis', running: true }];
    const view = render(<AskBox />);
    expect(box().placeholder).toBe(strings['to.hintAny']);
    st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
    view.rerender(<AskBox />);
    expect(box().placeholder).toBe(strings['to.hintNone']);
  });

  it('the only computer’s list is missing: words are not tied to a new Bot, Chief gets them once it is there, also after a reload', async () => {
    st.who = { bots: [], chats: [], reading: false, partial: true, unread: () => true };
    const view = render(<AskBox />);
    expect(box().placeholder).toBe(strings['to.hintAny']);
    await userEvent.setup().type(box(), 'For Chief');
    view.unmount();
    st.who = { bots: [bot('Chief')], chats: [], reading: false };
    render(<AskBox />);
    await userEvent.setup().type(box(), '{Enter}');
    await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief').key }));
    expect(st.draft).not.toHaveBeenCalled();
  });

  it('nothing is chosen and the kept choice is not read yet: nobody is named, nothing goes', async () => {
    st.ready = false;
    const view = render(<AskBox />);
    await say('Too early');
    expect(st.left).not.toHaveBeenCalled();
    st.ready = true;
    st.to = { id: bot('Digest').id, name: 'Digest' };
    view.rerender(<AskBox />);
    await userEvent.setup().type(box(), '{Enter}');
    await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Digest').key }));
  });

  it('once handed over they are not in the box again; refused, they are', async () => {
    st.left.mockResolvedValueOnce('before');
    const view = render(<AskBox />);
    await say('Restart it');
    await screen.findByText(strings['to.before'].replace('{{name}}', 'Chief'), { exact: false });
    view.unmount();
    const again = render(<AskBox />);
    expect(box()).toHaveValue('Restart it');
    await userEvent.setup().click(screen.getByRole('button', { name: strings['to.send'] }));
    await waitFor(() => expect(st.went).toHaveLength(1));
    // The page may stay loaded behind the Bot: the box is empty at once, not only when it is drawn anew.
    expect(box()).toHaveValue('');
    again.unmount();
    render(<AskBox />);
    expect(box()).toHaveValue('');
  });

  it('no Bot yet: once New Bot has the words, the box is empty without being drawn anew', async () => {
    st.who = { bots: [], chats: [], reading: false };
    render(<AskBox />);
    await say('Watch my site');
    expect(st.draft).toHaveBeenCalledWith('Watch my site');
    await waitFor(() => expect(box()).toHaveValue(''));
  });

  it('one computer does not answer: a Bot of another can be chosen and gets the words at once, and stays chosen when that one answers', async () => {
    st.computers = [{ id: 'c1', name: 'atlas', running: true }, { id: 'c2', name: 'borealis', running: true }];
    st.who = { bots: [bot('Chief', 'c2')], chats: [], reading: true, partial: true, unread: (id) => id.startsWith('bot:c1~') };
    const view = render(<AskBox />);
    const u = userEvent.setup();
    await u.type(box(), 'Hello');
    await u.click(screen.getByRole('button', { name: new RegExp(strings['to.label']) }));
    await u.click(await screen.findByRole('option', { name: /Chief/ }));
    expect(screen.getByRole('button', { name: strings['to.send'] })).not.toHaveAttribute('aria-disabled', 'true');
    st.who = { bots: [bot('Chief', 'c1'), bot('Chief', 'c2')], chats: [], reading: false };
    view.rerender(<AskBox />);
    await u.type(box(), '{Enter}');
    await waitFor(() => expect(st.left.mock.calls[0]![0]).toMatchObject({ botKey: bot('Chief', 'c2').key }));
  });

  it('while the Bots are still being read nothing goes, and nobody is named', async () => {
    st.who = { bots: [], chats: [], reading: true };
    render(<AskBox />);
    await say('Too early');
    expect(st.draft).not.toHaveBeenCalled();
    expect(st.went).toHaveLength(0);
    expect(box()).toHaveValue('Too early');
  });
});
