// The Bot page puts the keyboard on a waiting Bot's approval card (the card itself: typed words decide nothing) only while nobody holds
// it: opening a waiting Bot lands on the card, but a card that arrives while the person types (the Activity composer, any field) or has a dialog open
// leaves their focus where it is, so the rest of their letters never fall through to page shortcuts (s opened Settings).
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BotView } from './data';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import S from './strings.en.json';
import K from '@kit/agent/Conversation.strings.en.json';
import N from '@kit/agent/NeedsBar.strings.en.json';
import { withGateArm } from '@kit/agent/gateArm';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const SUPPORT = 'c-atlas~a1b2c3d4e5f60718293a4b5c~support';
const at = `/bots?sel=${encodeURIComponent(CHIEF)}`;

// `hidden`: while true, the view read of CHIEF has no gate (it has not arrived yet); `arrive()` brings it in.
// `replace()` swaps the gate for a newer one (another id) with no empty read between. `both`: SUPPORT waits too, its gate with the same number.
const W = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const tell = () => {
    for (const f of subs) f();
  };
  return {
    hidden: false,
    gateId: '',
    both: false,
    subs,
    arrive() {
      this.hidden = false;
      tell();
    },
    replace(id: string) {
      this.gateId = id;
      tell();
    },
  };
});

vi.mock('@app/fixtures', async (orig) => {
  const fx = await orig<typeof Fixtures>();
  return {
    ...fx,
    fixtureSource: (pageId: string) => {
      const real = fx.fixtureSource(pageId);
      return {
        ...real,
        useQuery: <T,>(key: string) => {
          const r = real.useQuery<T>(key);
          const snap = useSyncExternalStore(
            (f) => {
              W.subs.add(f);
              return () => W.subs.delete(f);
            },
            () => `${W.hidden}:${W.gateId}:${W.both ? 'both' : ''}`,
          );
          if (pageId !== 'bots' || key !== 'view' || snap === 'false::' || !r.data) return r;
          const views = r.data as unknown as Record<string, BotView>;
          const v = views[CHIEF];
          if (!v) return r;
          const other = views[SUPPORT];
          if (W.both && other) return { ...r, data: { ...views, [SUPPORT]: { ...other, gate: v.gate } } as unknown as T };
          // Only the first gate's whole call is in the sample session: a replaced one has its whole text in the Bot's own read.
          const gate = W.hidden ? null : v.gate && W.gateId ? { ...v.gate, id: W.gateId, session: undefined, text: 'npm install && npm run build' } : v.gate;
          return { ...r, data: { ...views, [CHIEF]: { ...v, gate } } as unknown as T };
        },
      };
    },
  };
});

afterEach(() => {
  vi.restoreAllMocks();
});
const extra: Element[] = [];
beforeEach(() => {
  W.hidden = false;
  W.gateId = '';
  W.both = false;
  for (const el of extra.splice(0)) el.remove();
});
/** The page's own slot (data-hub-page), as the shell's page host draws it. */
const pageSlot = () => document.querySelector<HTMLElement>('[data-hub-page]')!;
/** Something put in the document for the test, outside the page unless `into` says where (removed after it). */
function addToDocument(html: string, into: HTMLElement = document.body): HTMLElement {
  const box = document.createElement('div');
  box.innerHTML = html;
  into.append(box);
  extra.push(box);
  return box;
}
/** Every element focus() is called on from now on (the card must never be one while the person holds the keys). */
const focusCalls = () => vi.spyOn(HTMLElement.prototype, 'focus').mock.contexts;

const card = () => screen.findByRole('region', { name: K['agent.needsApproval'] });
const allow = () => screen.findByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) });
/** focus() was called on the card or anything in it. */
const touched = (calls: unknown[], c: HTMLElement) => calls.some((el) => el instanceof Node && c.contains(el));
/** CHIEF's row in the Bot list (the list's own row control, as a person clicks or tabs to it). */
const listRow = () => screen.findByRole('row', { name: /chief/i });
/** Past the page's hand-off delay (80 ms) with room to spare. */
const settle = () => act(() => new Promise((r) => window.setTimeout(r, 300)));

describe('the approval card and the keyboard', () => {
  it('opening a Bot that waits for you puts the keyboard on its card', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    const c = await card();
    await waitFor(() => expect(c).toHaveFocus());
  });

  it('words typed on opening a waiting Bot allow nothing, open nothing and stay with the card', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    const c = await card();
    await waitFor(() => expect(c).toHaveFocus());
    await userEvent.keyboard('yes, but not now');
    await settle();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(await card()).toHaveFocus();
    expect(await allow()).toBeEnabled();
  });

  it('opening a waiting Bot from the list with the pointer puts the keyboard on its card', async () => {
    await renderPage(page, { state: 'waitingApprove', path: ALL_BOTS });
    await userEvent.click(await listRow());
    await waitFor(async () => expect(await card()).toHaveFocus());
  });

  it('opening a waiting Bot from the list with Enter puts the keyboard on its card', async () => {
    await renderPage(page, { state: 'waitingApprove', path: ALL_BOTS });
    (await listRow()).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(async () => expect(await card()).toHaveFocus());
  });

  it.each([['the chat', ''], ['another tab', '&tab=work&wview=list']])('w goes to the waiting card from anywhere on the page (%s), and decides nothing', async (_where, tab) => {
    await renderPage(page, { state: 'waitingApprove', path: `${at}${tab}` });
    // Another tab names the request in one line; the card is in Messages, which `w` opens.
    if (tab) {
      await screen.findByRole('region', { name: N['needs.aria'] });
      expect(screen.queryByRole('region', { name: K['agent.needsApproval'] })).toBeNull();
    } else await card();
    await settle();
    const from = screen.getAllByRole('tab')[0]!;
    act(() => from.focus());
    expect(from).toHaveFocus();
    await userEvent.keyboard('w');
    const c = await card();
    await waitFor(() => expect(c).toHaveFocus());
    expect(await allow()).toBeEnabled();
    // A letter on the card itself is no answer and no page key.
    await userEvent.keyboard('w');
    expect(c).toHaveFocus();
  });

  it('w in the message box is a letter, and with nothing waiting it does nothing', async () => {
    const r = await renderPage(page, { state: 'waitingApprove', path: at });
    await card();
    await settle();
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    await userEvent.click(box);
    await userEvent.keyboard('w');
    expect(box).toHaveValue('w');
    expect(box).toHaveFocus();
    r.unmount();
    await renderPage(page, { state: 'quietNoTasks', path: at });
    const from = (await screen.findAllByRole('tab'))[0]!;
    await settle();
    act(() => from.focus());
    await userEvent.keyboard('w');
    expect(from).toHaveFocus();
  });

  it('a card that arrives while the person types in the composer leaves their focus there, and every letter in the box', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApprove', path: at });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    await userEvent.click(box);
    await userEvent.type(box, 'no, ');
    act(() => W.arrive());
    await card();
    await settle();
    expect(box).toHaveFocus();
    await userEvent.keyboard('use the release branch');
    expect(box).toHaveValue('no, use the release branch');
    // The page's s shortcut (Settings) never ran on a letter meant for the box.
    expect(screen.queryByRole('dialog', { name: /settings/i })).toBeNull();
  });

  it('a card that arrives while the box, still empty, has the keyboard from opening the Bot leaves it there: a key on its way presses nothing', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApprove', path: at });
    const box = await screen.findByRole('textbox', { name: S['say.label'] });
    await waitFor(() => expect(box).toHaveFocus());
    const calls = focusCalls();
    act(() => W.arrive());
    const c = await card();
    await settle();
    expect(box).toHaveFocus();
    expect(touched(calls, c)).toBe(false);
  });

  it('a card that arrives while a dialog is open leaves the focus in the dialog', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApprove', path: at });
    // A running Bot with no card yet, on the Activity tab: Bot settings is the header's main button (Stop is the activity line's).
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${S['bot.settingsButton']}`) }));
    const dlg = await screen.findByRole('dialog');
    const inside = document.activeElement;
    expect(dlg.contains(inside)).toBe(true);
    const calls = focusCalls();
    act(() => W.arrive());
    const c = await card();
    await settle();
    expect(touched(calls, c)).toBe(false);
    expect(document.activeElement).toBe(inside);
  });

  it('a card that arrives while a Select list is open leaves the keyboard on the list, and with focus fallen to the page', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApproveOnly', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    // A React Aria Select or ComboBox draws its options in a popover portaled to the body (data-trigger marks it).
    const list = addToDocument('<div data-trigger="Select"><div role="listbox" aria-label="Model"><div role="option" tabindex="-1" aria-selected="false">One</div></div></div>');
    const option = list.querySelector<HTMLElement>('[role="option"]')!;
    option.focus();
    const calls = focusCalls();
    act(() => W.arrive());
    const c = await card();
    await settle();
    expect(touched(calls, c)).toBe(false);
    expect(option).toHaveFocus();
    // Focus that fell off to the body while the list stays open still leaves the card alone.
    option.blur();
    W.hidden = true;
    act(() => W.replace(''));
    const own = /npm install/;
    await waitFor(() => expect(document.querySelector('[data-ask-gate]')?.textContent ?? '').not.toMatch(own));
    act(() => W.arrive());
    await waitFor(() => expect(document.querySelector('[data-ask-gate]')?.textContent).toMatch(own));
    const again = await card();
    await settle();
    expect(touched(calls, again)).toBe(false);
  });

  it('a card that arrives while a program frame in the page holds the keys leaves them there', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApprove', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    const frame = addToDocument('<div data-hub-keys="frame"><button type="button">Program</button></div>', pageSlot());
    const inside = frame.querySelector('button')!;
    inside.focus();
    act(() => W.arrive());
    await card();
    await settle();
    expect(inside).toHaveFocus();
  });

  it('a card that arrives while focus is outside the page (the Ask dock, the top bar) leaves it there', async () => {
    W.hidden = true;
    await renderPage(page, { state: 'waitingApprove', path: at });
    await screen.findByRole('textbox', { name: S['say.label'] });
    const dock = addToDocument('<aside data-hub-dock=""><button type="button">Ask</button></aside>');
    const ask = dock.querySelector('button')!;
    ask.focus();
    act(() => W.arrive());
    await card();
    await settle();
    expect(ask).toHaveFocus();
  });

  it('a newer gate takes the keyboard over from the card it replaces, and leaves focus held elsewhere', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at });
    const old = await card();
    // The person had moved to Allow once of the old card: the new one gets the keyboard itself, not its Allow once.
    (await allow()).focus();
    act(() => W.replace('gate-2'));
    await waitFor(async () => {
      const next = await card();
      expect(next).not.toBe(old);
      expect(next).toHaveFocus();
    });
    // Focus on another control of the page stays there when the gate is replaced again.
    const stop = screen.getByRole('button', { name: 'Stop Chief' });
    stop.focus();
    act(() => W.replace('gate-3'));
    await settle();
    expect(stop).toHaveFocus();
  });

  it('once the last card is decided, the keyboard goes on to the message box; focus held elsewhere stays', async () => {
    // Its one card: beside a task that waits too, the keyboard would go to that one.
    await renderPage(page, { state: 'waitingApproveOnly', path: at });
    await card();
    const once = await allow();
    act(() => once.focus());
    await userEvent.keyboard('{Shift}');
    act(() => { W.hidden = true; W.replace(''); });
    await waitFor(() => expect(`${document.activeElement?.outerHTML.slice(0, 160)} dock ${document.querySelectorAll('[data-say-dock] textarea').length} cards ${screen.queryAllByRole('region').map((e) => e.getAttribute('aria-label')).join()}`).toMatch(/^<textarea/));
    act(() => { W.hidden = false; W.replace(''); });
    await card();
    const stop = screen.getByRole('button', { name: 'Stop Chief' });
    act(() => stop.focus());
    act(() => { W.hidden = true; W.replace(''); });
    await settle();
    expect(stop).toHaveFocus();
  });

  it('a press on its way to one gate does not answer the one that took its place; a moment later a press does', async () => {
    let now = 10_000;
    const back = withGateArm(600, () => now);
    try {
      await renderPage(page, { state: 'waitingApprove', path: at });
      await card();
      now += 5_000;
      act(() => W.replace('gate-2'));
      now += 100;
      await userEvent.click(await allow());
      await settle();
      expect(await allow()).toBeEnabled();
      now += 600;
      await userEvent.click(await allow());
      await waitFor(() => expect(screen.queryAllByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) }).filter((b) => !(b as HTMLButtonElement).disabled)).toEqual([]));
    } finally { back(); }
  });

  // Each Bot counts its approvals from 1. The card stands above the tabs on every tab but Activity, so it would stay in place.
  it('another Bot whose approval has the same number gets its own card, and a press on its way to the first does not answer it', async () => {
    let now = 10_000;
    const back = withGateArm(600, () => now);
    W.both = true;
    try {
      const { router } = await renderPage(page, { state: 'waitingApprove', path: at });
      const first = await allow();
      now += 5_000;
      await act(async () => { router.history.push(`/bots?sel=${encodeURIComponent(SUPPORT)}`); });
      await waitFor(() => expect(first).not.toBeInTheDocument());
      await userEvent.click(await allow());
      await settle();
      expect(await allow()).toBeEnabled();
      now += 600;
      await userEvent.click(await allow());
      await waitFor(() => expect(screen.queryAllByRole('button', { name: new RegExp(`^${K['agent.allowOnce']}`) }).filter((b) => !(b as HTMLButtonElement).disabled)).toEqual([]));
    } finally { back(); }
  });
});
