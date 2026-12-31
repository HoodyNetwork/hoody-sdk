// parts/BotAsk.tsx: a Bot's question answered in a place of another page, by the Bots page's own card and call. One card at a time,
// a clear way to the next one, and what was decided never turns back into a question. An answer and typed words belong to the one
// request the person saw: when it goes under a press or while they write, nothing is sent and nothing moves to the next one.
// drawn: which card stands after an answer, and that the old question stays away, is only seen once the real card is pressed
import { act, render, screen, userEvent, waitFor } from '@app/testing';
import type * as Fixtures from '@app/fixtures';
import { fixtureStore, loadCoreRules } from '@app/fixtures';
import { CoreQueryProvider, bootFixtureCore, queryClient } from '@core';
import K from '@kit/agent/Conversation.strings.en.json';
import KS from '@kit/states/strings.en.json';
import { withGateArm } from '@kit/agent/gateArm';
import { useSyncExternalStore } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import type { BotView, Gate } from './data';
import { openMoreChoices } from './gate.testkit';
import { BotAsk, type BotAskRef } from './parts/BotAsk';

/** What each Bot's own read says it waits for (none here: as the sample has it), and every decision sent. `lost`: a decision's answer never
 *  comes; `hold`: it waits for this; `settles`: how often the read that settles it was asked, `settlesAt` the first that gets through. */
const W = vi.hoisted(() => ({ hold: null as Promise<void> | null, gates: {} as Record<string, unknown>, sent: [] as Array<{ botKey: string; gate: { id: string; summary: string }; answer?: string }>, n: 0, subs: new Set<() => void>(), lost: false, settles: 0, settlesAt: 1 }));
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useDecideGate: (...a: Parameters<typeof data.useDecideGate>) => {
      const change = data.useDecideGate(...a);
      return { ...change, readBack: async () => { W.settles += 1; return W.settles >= W.settlesAt ? change.readBack() : false; } };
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
          const q = real.useQuery<T>(key);
          useSyncExternalStore((f) => { W.subs.add(f); return () => W.subs.delete(f); }, () => W.n);
          if (pageId !== 'bots' || key !== 'view' || !q.data) return q;
          const views = Object.entries(q.data as unknown as Record<string, BotView>).map(([k, v]) => [k, k in W.gates ? { ...v, gate: W.gates[k] } : v]);
          return { ...q, data: Object.fromEntries(views) as T } as typeof q;
        },
        useMutation: <T, V = void>(key: string) => {
          const mu = real.useMutation<T, V>(key);
          if (pageId !== 'bots' || key !== 'decideGate') return mu;
          const send = mu.mutateAsync as (v: unknown) => Promise<unknown>;
          return { ...mu, mutateAsync: async (v: unknown) => { W.sent.push(v as never); await W.hold; return W.lost ? { outcome: 'pending' } : send(v); } } as unknown as typeof mu;
        },
      };
    },
  };
});
/** The Bot `key` waits for this now, or for nothing. */
const waitsFor = (key: string, gate: Gate | null) => { W.gates[key] = gate; W.n += 1; for (const f of [...W.subs]) f(); };

const words = { next: 'Next question', open: 'Open the conversation', unread: 'Its question could not be read.' };
const CHIEF: BotAskRef = { key: 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief', gate: 'gate-1' };
const SUPPORT = 'c-atlas~a1b2c3d4e5f60718293a4b5c~support';
const LOST: BotAskRef = { key: 'c-atlas~a1b2c3d4e5f60718293a4b5c~nobody', gate: 'gate-2' };
const run = (n: number, text: string): Gate => ({ id: `gate-${n}`, generation: 2, type: 'confirm', summary: text, tool: null, advanced: null, text });
const question = (n: number, summary: string): Gate => ({ id: `gate-${n}`, generation: 2, type: 'question', summary, tool: null, advanced: null });
/** As core's list names it. */
const ref = (key: string, g: Gate): BotAskRef => ({ key, gate: `${g.id}:${g.generation}` });
const allow = new RegExp(`^${K['agent.allowOnce']}`);
const place = (n: number, of: number) => K['agent.asker.place'].replace('{{n}}', `${n}`).replace('{{of}}', `${of}`);
const card = () => document.querySelector('[data-ask-gate]');

let restore: () => void;
beforeEach(() => { W.gates = {}; W.sent = []; W.lost = false; W.hold = null; W.settles = 0; W.settlesAt = 1; restore = withGateArm(0); });
afterEach(() => { restore(); });

async function draw(state: string, asks: readonly BotAskRef[]) {
  fixtureStore.set({ state, latency: 'instant' });
  bootFixtureCore({ rules: await loadCoreRules(['bots'], state) });
  queryClient.clear();
  const view = render(<CoreQueryProvider><BotAsk asks={asks} words={words} /></CoreQueryProvider>);
  return { ...view, now: (next: readonly BotAskRef[]) => view.rerender(<CoreQueryProvider><BotAsk asks={next} words={words} /></CoreQueryProvider>) };
}

describe('a Bot asks on another page', () => {
  it('draws nothing while no Bot waits', async () => {
    const { container } = await draw('asksThree', []);
    expect(container.querySelector('[data-ask-gate]')).toBeNull();
    expect(container.textContent).toBe('');
  });

  it('shows the whole command with its answers, and the way to the conversation', async () => {
    await draw('asksThree', [CHIEF]);
    expect(await screen.findByRole('button', { name: allow })).toBeInTheDocument();
    expect(document.querySelector('[data-ask-gate]')).toHaveTextContent('npm install && npm run build');
    expect(screen.getByRole('link', { name: words.open }).getAttribute('href')).toContain('chief');
    // One request: nothing to count.
    expect(screen.queryByText(place(1, 1))).toBeNull();
  });

  it('allowed: says what was decided, keeps saying it when the list no longer has it, and never asks again', async () => {
    const { now } = await draw('asksThree', [CHIEF]);
    const press = await screen.findByRole('button', { name: allow });
    await waitFor(() => expect(press).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(press);
    await waitFor(() => expect(screen.queryByRole('button', { name: allow })).toBeNull());
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent('Chief');
    // A list from before the answer still names it, then it is gone: both times the decision stands.
    now([CHIEF]);
    expect(screen.queryByRole('button', { name: allow })).toBeNull();
    now([]);
    expect(screen.getByRole('status')).toHaveTextContent('Chief');
    expect(screen.queryByRole('button', { name: words.next })).toBeNull();
  });

  it('two wait: counts them, and after the answer one press leads to the next', async () => {
    await draw('asksThree', [CHIEF, LOST]);
    const press = await screen.findByRole('button', { name: allow });
    expect(screen.getByText(place(1, 2))).toBeInTheDocument();
    await waitFor(() => expect(press).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(press);
    await userEvent.click(await screen.findByRole('button', { name: words.next }));
    expect(screen.queryByRole('button', { name: allow })).toBeNull();
    // The second one: whatever its read says, the card is about that Bot now.
    await waitFor(() => expect(screen.getByRole('link', { name: words.open }).getAttribute('href')).toContain('nobody'));
    // Its read may still end while the card stands.
    await act(async () => { await new Promise((r) => { setTimeout(r, 0); }); });
  });
});

describe('the question changes under a press, with the guard on', () => {
  // Each Bot counts its requests from 1, so both have the same number.
  const A = run(1, 'npm run build'), B = run(1, 'rm -rf dist');
  const both = [ref(CHIEF.key, A), ref(SUPPORT, B)];
  let clock = 10_000;
  /** The page has been drawn: the guard's moment starts there. */
  const drawn = () => act(async () => { for (let i = 0; i < 3; i += 1) await new Promise((r) => { requestAnimationFrame(r); }); });
  const answeredElsewhere = async () => {
    const said = await screen.findByRole('status');
    expect(said).toHaveTextContent('Chief');
    expect(said).toHaveTextContent(K['agent.d.elsewhere']);
    expect(card()).toBeNull();
  };
  const two = async () => {
    waitsFor(CHIEF.key, A);
    waitsFor(SUPPORT, B);
    const view = await draw('asksThree', both);
    const press = await screen.findByRole('button', { name: allow });
    expect(card()).toHaveTextContent('npm run build');
    await drawn();
    clock += 5_000;
    /** Answered in another window: the Bot's own read and the list say so. */
    const gone = () => { act(() => waitsFor(CHIEF.key, null)); view.now([ref(SUPPORT, B)]); };
    return { ...view, press, gone };
  };
  beforeEach(() => { restore(); restore = withGateArm(600, () => clock); });

  it('answered elsewhere between pointer down and up: nothing is sent, the page says so, and the next card waits for a press', async () => {
    const { press, gone } = await two();
    const user = userEvent.setup();
    await user.pointer({ keys: '[MouseLeft>]', target: press });
    gone();
    await answeredElsewhere();
    await user.pointer({ keys: '[/MouseLeft]', target: screen.getByRole('button', { name: words.next }) });
    clock += 5_000;
    await drawn();
    await answeredElsewhere();
    expect(W.sent).toEqual([]);
  });

  it.each([['Enter', '{Enter>}', '{/Enter}'], ['Space', '[Space>]', '[/Space]']])('the same with %s held down: nothing is sent', async (_name, down, up) => {
    const { press, gone } = await two();
    const user = userEvent.setup();
    act(() => press.focus());
    await user.keyboard(down);
    gone();
    await answeredElsewhere();
    // The keyboard is on the line that says so, not on "Next question": letting go of the key presses nothing.
    expect(screen.getByRole('status')).toHaveFocus();
    await user.keyboard(up);
    clock += 5_000;
    await drawn();
    await answeredElsewhere();
    expect(W.sent).toEqual([]);
  });

  it('Next question leads on; a second press in the first moment sends nothing, a later one answers that Bot', async () => {
    const { gone } = await two();
    gone();
    await answeredElsewhere();
    await userEvent.click(screen.getByRole('button', { name: words.next }));
    const press = await screen.findByRole('button', { name: allow });
    expect(card()).toHaveTextContent('rm -rf dist');
    await userEvent.click(press);
    await drawn();
    clock += 599;
    await userEvent.click(press);
    expect(W.sent).toEqual([]);
    clock += 1;
    await userEvent.click(press);
    await waitFor(() => expect(W.sent.map((x) => [x.botKey, x.gate.summary])).toEqual([[SUPPORT, 'rm -rf dist']]));
  });

  it('only the list has lost it and its Bot still waits: the card stays, and a press answers that one', async () => {
    const { now } = await two();
    now([ref(SUPPORT, B)]);
    await drawn();
    expect(card()).toHaveTextContent('npm run build');
    await userEvent.click(screen.getByRole('button', { name: allow }));
    await waitFor(() => expect(W.sent.map((x) => [x.botKey, x.gate.summary])).toEqual([[CHIEF.key, 'npm run build']]));
  });

  it('the same Bot asks its next question under a press: nothing is sent, and the next one gets a card of its own', async () => {
    const { press, now } = await two();
    const C = run(2, 'git push --force');
    const user = userEvent.setup();
    await user.pointer({ keys: '[MouseLeft>]', target: press });
    act(() => waitsFor(CHIEF.key, C));
    await answeredElsewhere();
    await user.pointer({ keys: '[/MouseLeft]', target: document.body });
    now([ref(CHIEF.key, C)]);
    expect(W.sent).toEqual([]);
    await user.click(screen.getByRole('button', { name: words.next }));
    await waitFor(() => expect(card()).toHaveTextContent('git push --force'));
    expect(W.sent).toEqual([]);
  });
});

describe('where the keyboard goes when its button goes with the card', () => {
  const A = run(1, 'npm run build'), B = run(1, 'rm -rf dist');
  const start = async (asks: readonly BotAskRef[]) => {
    waitsFor(CHIEF.key, A);
    waitsFor(SUPPORT, B);
    await draw('asksThree', asks);
    const press = await screen.findByRole('button', { name: allow });
    await waitFor(() => expect(press).not.toHaveAttribute('aria-disabled', 'true'));
    return press;
  };
  const deny = () => screen.getByRole('button', { name: new RegExp(`^${K['agent.deny']}`) });
  const both = [ref(CHIEF.key, A), ref(SUPPORT, B)];

  // The guard against early presses is off here (withGateArm 0): only the place of the keyboard keeps the second Enter from answering.
  it('after an answer it is on Next question, then on the next card itself: further Enters answer nothing', async () => {
    const press = await start(both);
    act(() => press.focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('button', { name: words.next })).toHaveFocus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(card()).toHaveTextContent('rm -rf dist'));
    await waitFor(() => expect(card()).toHaveFocus());
    await userEvent.keyboard('{Enter}y n');
    expect(card()).toHaveFocus();
    expect(W.sent.map((x) => x.gate.summary)).toEqual(['npm run build']);
  });

  it.each([
    ['allow', async () => { act(() => screen.getByRole('button', { name: allow }).focus()); }],
    ['deny', async () => { act(() => deny().focus()); }],
    ['deny with a reason', async () => {
      await openMoreChoices();
      await userEvent.click(screen.getByRole('button', { name: K['agent.addReason'] }));
      await userEvent.type(screen.getByRole('textbox', { name: K['agent.reason'] }), 'not today');
      act(() => deny().focus());
    }],
  ])('no other question waits (%s): it is on the line that says what was decided', async (_name, go) => {
    await start([ref(CHIEF.key, A)]);
    await go();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Chief'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveFocus());
    expect(W.sent).toHaveLength(1);
  });

  it('a typed answer, sent by keyboard: on Next question', async () => {
    const Q = question(1, 'Which branch should I deploy from?');
    waitsFor(CHIEF.key, Q);
    waitsFor(SUPPORT, B);
    await draw('asksThree', [ref(CHIEF.key, Q), ref(SUPPORT, B)]);
    await userEvent.type(await screen.findByRole('textbox', { name: K['agent.somethingElseField'] }), 'release');
    act(() => screen.getByRole('button', { name: K['agent.sendAnswer'] }).focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(W.sent.map((x) => x.answer)).toEqual(['release']));
    await waitFor(() => expect(screen.getByRole('button', { name: words.next })).toHaveFocus());
  });

  it('the person went elsewhere while the answer was on its way: it stays where they are', async () => {
    let arrive = () => {};
    W.hold = new Promise<void>((r) => { arrive = r; });
    const other = document.createElement('button');
    document.body.append(other);
    try {
      const press = await start(both);
      act(() => press.focus());
      await userEvent.keyboard('{Enter}');
      await waitFor(() => expect(W.sent).toHaveLength(1));
      act(() => other.focus());
      await act(async () => { arrive(); await W.hold; });
      expect(await screen.findByRole('button', { name: words.next })).toBeInTheDocument();
      expect(other).toHaveFocus();
    } finally { other.remove(); }
  });

  it('nor does a card that arrives take it from a person who was not in this place', async () => {
    await start(both);
    expect(document.body).toHaveFocus();
    act(() => waitsFor(CHIEF.key, null));
    expect(await screen.findByRole('status')).toHaveTextContent(K['agent.d.elsewhere']);
    expect(document.body).toHaveFocus();
  });
});

// The simulated page has no heights: the test sets the card's. What really slides under a finger is seen in a browser only. The rule
// itself: kit/agent/useLatePress.test.tsx.
describe('a tap that follows a change of the card at once', () => {
  const A = run(1, 'npm run build'), B = run(1, 'rm -rf dist');
  const both = [ref(CHIEF.key, A), ref(SUPPORT, B)];
  // The test's own clock: a slow computer never ends a moment.
  let ahead = 10_000, below: HTMLButtonElement, pressed = 0;
  const later = (ms: number) => { ahead += ms; };
  beforeEach(() => {
    // The clock only goes on: where the test before had its card, the moment is over.
    pressed = 0; later(2000);
    vi.spyOn(performance, 'now').mockImplementation(() => ahead);
    below = document.createElement('button');
    below.addEventListener('pointerdown', () => { pressed += 1; });
    below.addEventListener('click', () => { pressed += 1; });
    document.body.append(below);
  });
  afterEach(() => { below.remove(); vi.restoreAllMocks(); });

  /** The card stands from 100 to 600, for a second already. */
  const start = async (asks: readonly BotAskRef[]) => {
    waitsFor(CHIEF.key, A);
    waitsFor(SUPPORT, B);
    const view = await draw('asksThree', asks);
    const press = await screen.findByRole('button', { name: allow });
    card()!.getBoundingClientRect = () => ({ top: 100, left: 0, right: 390, bottom: 600, width: 390, height: 500, x: 0, y: 100, toJSON: () => '' });
    later(1000); // the person has seen it
    return { ...view, press };
  };
  const tap = (clientY: number, target: Element = below) => userEvent.pointer({ keys: '[MouseLeft]', target, coords: { clientX: 50, clientY } });

  it.each([
    ['decided elsewhere', both, () => { act(() => waitsFor(CHIEF.key, null)); }],
    ['an own answer', both, (press: HTMLElement) => tap(580, press)],
    ['the last question', [ref(CHIEF.key, A)], (press: HTMLElement) => tap(580, press)],
  ])('presses nothing where the card stood, for 600 ms (%s); after it, and below, a tap counts', async (_name, asks, go) => {
    const { press } = await start(asks);
    await go(press);
    await waitFor(() => expect(card()).toBeNull());
    for (const y of [580, 230, 150]) await tap(y);
    expect(pressed).toBe(0);
    await tap(650);
    expect(pressed).toBe(2);
    later(600);
    await tap(580);
    expect(pressed).toBe(4);
  });

  // The next card's answers wait by their own guard: "Next question leads on; a second press in the first moment sends nothing" above.
  it('a second quick tap does not reach Next question, a later one leads on', async () => {
    const { press } = await start(both);
    await tap(580, press);
    const next = await screen.findByRole('button', { name: words.next });
    await tap(200, next);
    expect(screen.getByRole('status')).toHaveTextContent('Chief');
    later(600);
    await tap(200, next);
    await waitFor(() => expect(card()).toHaveTextContent('rm -rf dist'));
    expect(W.sent.map((x) => x.gate.summary)).toEqual(['npm run build']);
  });

  it('a key works at once', async () => {
    const { press } = await start(both);
    await tap(580, press);
    const next = await screen.findByRole('button', { name: words.next });
    act(() => next.focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(card()).toHaveTextContent('rm -rf dist'));
  });
});

describe('an answer that may have gone through, and its question is gone', () => {
  it('is settled by one read; when that fails there is a way to ask again, and then the way to the next question', async () => {
    const A = run(1, 'npm run build'), B = run(1, 'rm -rf dist');
    waitsFor(CHIEF.key, A);
    waitsFor(SUPPORT, B);
    W.lost = true;
    W.settlesAt = 2;
    const { now } = await draw('asksThree', [ref(CHIEF.key, A), ref(SUPPORT, B)]);
    await userEvent.click(await screen.findByRole('button', { name: allow }));
    await waitFor(() => expect(W.sent).toHaveLength(1));
    act(() => waitsFor(CHIEF.key, null));
    now([ref(SUPPORT, B)]);
    const again = await screen.findByRole('button', { name: KS['state.retry'] });
    expect(W.settles).toBe(1);
    await userEvent.click(again);
    expect(await screen.findByRole('button', { name: words.next })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Chief');
    expect(W.settles).toBe(2);
    expect(W.sent).toHaveLength(1);
  });
});

describe('words typed for one question', () => {
  const A = question(1, 'Which branch should I deploy from?'), B = question(2, 'Which name should the tag have?');
  const box = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: K['agent.somethingElseField'] });

  it('never stand under the same Bot\'s next question, and are never sent for it', async () => {
    waitsFor(CHIEF.key, A);
    const { now } = await draw('asksThree', [ref(CHIEF.key, A)]);
    await userEvent.type(await box(), 'release');
    act(() => waitsFor(CHIEF.key, B));
    expect(await screen.findByRole('status')).toHaveTextContent(K['agent.d.elsewhere']);
    // The person writes on, and presses Enter.
    await userEvent.keyboard(' please{Enter}');
    now([ref(CHIEF.key, B)]);
    await userEvent.click(await screen.findByRole('button', { name: words.next }));
    await waitFor(() => expect(card()).toHaveTextContent(B.summary));
    expect((await box()).value).toBe('');
    expect(W.sent).toEqual([]);
  });

  it('nor under one with the same number, asked by a conversation started anew', async () => {
    waitsFor(CHIEF.key, A);
    await draw('asksThree', [ref(CHIEF.key, A)]);
    await userEvent.type(await box(), 'release');
    act(() => waitsFor(CHIEF.key, { ...A, summary: B.summary }));
    await waitFor(() => expect(card()).toHaveTextContent(B.summary));
    expect((await box()).value).toBe('');
    expect(W.sent).toEqual([]);
  });

  it('are there again after a look at another Bot\'s question, which has its own', async () => {
    waitsFor(CHIEF.key, A);
    waitsFor(SUPPORT, B);
    await draw('asksThree', [ref(CHIEF.key, A), ref(SUPPORT, B)]);
    await userEvent.type(await box(), 'release');
    await userEvent.click(screen.getByRole('button', { name: K['agent.asker.next'] }));
    await waitFor(() => expect(card()).toHaveTextContent(B.summary));
    expect((await box()).value).toBe('');
    await userEvent.click(screen.getByRole('button', { name: K['agent.asker.previous'] }));
    await waitFor(() => expect(card()).toHaveTextContent(A.summary));
    expect((await box()).value).toBe('release');
  });
});
