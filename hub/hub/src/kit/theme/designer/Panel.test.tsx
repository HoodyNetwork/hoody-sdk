// Vitest: the Make with AI panel (Panel.tsx) against a fake DesignerSession, and its one entry (Entry.tsx) with the
// compile-time flag turned on (vi.stubGlobal; every build sets __HUB_DESIGNER__ false).
import { readFileSync } from 'node:fs';
import { interpolate } from '@kit';
import strings from './panel.strings.en.json';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { LOOK_NOTE_CODES, lookNoteLine, type LookNote } from '../look/contrast';
import { ThemeDesignerEntry, type DesignerWiring } from './Entry';
import { DesignerPanel, WISH_MAX } from './Panel';
import { escDiscards, takeHeldPreview } from './PreviewBar';
import type { KeepResult } from './apply';
import { NO_NEEDS_YOU, type ChatPlace, type ChatState, type ComputerChoice, type DesignerSession, type Level, type MessageOutcome, type ModelChoice, type Resumed } from './session';

const MODELS: readonly ModelChoice[] = [
  { spec: 'acme/small', label: 'Small model', price: { in: 0.1, out: 0.2 } },
  { spec: 'acme/large', label: 'Large model', price: null },
];
const RUNNING: ComputerChoice = { id: 'c1', name: 'atlas', running: true };

/** Every contrast note there is (look/contrast.ts): the card words each one. */
const HARD_TO_READ: LookNote[] = LOOK_NOTE_CODES.map((code) => ({ code, path: '/look/colours/dark/ink', half: 'dark', ratio: 2.1 }));

const CARD: MessageOutcome = {
  k: 'card',
  doc: { theme: 'dusk' },
  name: 'Dusk',
  reason: 'Calm colours for evenings.',
  summary: [{ key: 'cost.free' }],
  notes: [{ code: 'empty-nav', path: '/nav' }, ...HARD_TO_READ],
  usage: { lines: [{ key: 'cost.provider', vars: { amount: '$0.01' } }] },
};

interface Fake extends DesignerSession {
  sends: Array<{ wish: string; spec: string; level: Level | undefined; resolve: (o: MessageOutcome) => void }>;
  cancel: Mock<() => void>;
  close: Mock<() => void>;
  changed: Mock<() => void>;
  startOver: Mock<() => void>;
  /** The scope moved (as core's watch tells the real session). */
  moveScope(): void;
  /** The computer computer() answers from now on. */
  setComputer(c: ComputerChoice | null): void;
}

function fakeSession(o: { models?: readonly ModelChoice[]; computer?: ComputerChoice | null; start?: DesignerSession['start'] } = {}): Fake {
  const sends: Fake['sends'] = [];
  const scope = new Set<() => void>();
  let pc = o.computer === undefined ? RUNNING : o.computer;
  return {
    sends,
    moveScope: () => { for (const l of [...scope]) l(); },
    setComputer: (c) => { pc = c; },
    onScope: (l) => { scope.add(l); return () => scope.delete(l); },
    models: () => Promise.resolve(o.models ?? MODELS),
    computer: () => pc,
    estimate: () => ({ key: 'estimate.underCent' }),
    send: (wish, spec, level) => new Promise<MessageOutcome>((resolve) => { sends.push({ wish, spec, level, resolve }); }),
    cancel: vi.fn<() => void>(),
    close: vi.fn<() => void>(),
    changed: vi.fn<() => void>(),
    startOver: vi.fn<() => void>(),
    ...(o.start ? { start: o.start } : {}),
  };
}

function setup(session: DesignerSession = fakeSession()) {
  const end = vi.fn();
  const preview = vi.fn(() => end);
  const keep = vi.fn(async (_doc: unknown): Promise<KeepResult> => 'kept');
  const onClose = vi.fn();
  const user = userEvent.setup();
  const view = render(<DesignerPanel session={session} preview={preview} keep={keep} onClose={onClose} />);
  return { user, preview, end, keep, onClose, view };
}

async function pickAndWrite(user: ReturnType<typeof userEvent.setup>, wish = 'dark and calm') {
  await user.click(await screen.findByRole('button', { name: /Model/ }));
  await user.click(screen.getByRole('option', { name: 'Small model' }));
  await user.type(screen.getByRole('textbox', { name: /What would you like to change/ }), wish);
}

/** Another model once one is picked: the list opens short, with that one, and "All models" shows the others (kit/pick/ModelPick.tsx). */
async function pickModel(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(screen.getByRole('button', { name: /Model$/ }));
  await user.click(await screen.findByRole('button', { name: /^All models/ }));
  await user.click(await screen.findByRole('option', { name }));
}

async function sendAndAnswer(f: Fake, user: ReturnType<typeof userEvent.setup>, out: MessageOutcome) {
  await user.click(screen.getByRole('button', { name: 'Create draft' }));
  expect(f.sends).toHaveLength(1);
  await act(async () => { f.sends[0]!.resolve(out); });
}

const KEEP = 'Keep';
const bar = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-designer-bar]');

afterEach(async () => {
  // A panel that goes leaves its preview drawing: the next test starts without it.
  cleanup();
  await act(async () => { await Promise.resolve(); });
  await act(async () => { takeHeldPreview(); });
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

describe('the Make with AI panel', () => {
  it('renders the computer, the models, the wish box and the estimate', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    expect(screen.getByText('Runs on atlas')).toBeTruthy();
    await pickAndWrite(user);
    expect(screen.getByText('Estimate: under $0.01')).toBeTruthy();
    const box = screen.getByRole('textbox', { name: /What would you like to change/ });
    expect(box.getAttribute('maxlength')).toBe(String(WISH_MAX));
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(false);
  });

  it('says when no model can make a theme, and Send stays off', async () => {
    setup(fakeSession({ models: [] }));
    expect(await screen.findByText(interpolate(strings['model.none'], { name: RUNNING.name }))).toBeTruthy();
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(true);
  });

  it('with no running computer: "Needs a running computer" and Send off', async () => {
    const f = fakeSession({ computer: { id: 'c1', name: 'atlas', running: false } });
    const models = vi.spyOn(f, 'models');
    const { user } = setup(f);
    expect(screen.getByText('Needs a running computer')).toBeTruthy();
    // A stopped computer's catalogue is not read: no model to pick.
    expect(screen.queryByRole('button', { name: /Model/ })).toBeNull();
    expect(models).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: /What would you like to change/ }), 'dark and calm');
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(f.sends).toHaveLength(0);
    setupClean();
    const g = fakeSession({ computer: null });
    setup(g);
    expect(screen.getByText('Needs a running computer')).toBeTruthy();
  });

  it('send → spinner with elapsed time → card → preview → Discard by click', async () => {
    const f = fakeSession();
    const { user, preview, end, keep } = setup(f);
    await pickAndWrite(user);
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(f.sends[0]).toMatchObject({ wish: 'dark and calm', spec: 'acme/small' });
    // Heard once; the counting seconds are for the eye only.
    expect(screen.getByRole('status', { name: 'Making your draft' })).toBeTruthy();
    expect(screen.getByText(/Making your draft: \d+ s/).getAttribute('aria-hidden')).toBe('true');
    await act(async () => { f.sends[0]!.resolve(CARD); });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(within(card).getByText('Dusk')).toBeTruthy();
    expect(within(card).getByText('The model\'s explanation')).toBeTruthy();
    expect(within(card).getByText('Calm colours for evenings.')).toBeTruthy();
    expect(within(card).getByText('Free')).toBeTruthy();
    expect(within(card).getByText('The menu is empty (/nav).')).toBeTruthy();
    for (const n of HARD_TO_READ) expect(within(card).getByText(lookNoteLine(n))).toBeTruthy();
    expect(within(card).getByText('Cost: $0.01')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Preview' }));
    expect(preview).toHaveBeenCalledWith(CARD.k === 'card' ? CARD.doc : null, expect.any(Function));
    expect(bar()).not.toBeNull();
    expect(document.documentElement).toHaveAttribute('data-shell-bottom-bar');
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(end).toHaveBeenCalledTimes(1);
    expect(keep).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-shell-bottom-bar');
  });

  it('Esc discards the preview', async () => {
    const f = fakeSession();
    const { user, end, keep } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(end).toHaveBeenCalledTimes(1);
    expect(keep).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
  });

  it('Esc belongs to an overlay that holds focus or took it: the preview stays, and the Esc reaches the overlay', async () => {
    const f = fakeSession();
    const { user, end } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    // A palette-like modal dialog outside the panel, with focus in its field: its own Esc handler sees the key unhandled.
    const dlg = document.createElement('div');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    const field = document.createElement('input');
    dlg.appendChild(field);
    document.body.appendChild(dlg);
    const seen: boolean[] = [];
    const after = (e: KeyboardEvent) => { if (e.key === 'Escape') seen.push(e.defaultPrevented); };
    dlg.addEventListener('keydown', after);
    try {
      field.focus();
      await user.keyboard('{Escape}');
      expect(seen).toEqual([false]);
      expect(end).not.toHaveBeenCalled();
      expect(bar()).not.toBeNull();
      // The modal still open, focus back on the bar: Esc there is the bar's.
      within(bar()!).getByRole('button', { name: 'Discard' }).focus();
      await user.keyboard('{Escape}');
      expect(end).toHaveBeenCalledTimes(1);
      expect(bar()).toBeNull();
    } finally {
      dlg.remove();
    }
  });

  it('an Esc an overlay already handled (default prevented) does not discard', async () => {
    const f = fakeSession();
    const { user, end } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    const taken = (e: KeyboardEvent) => { if (e.key === 'Escape') e.preventDefault(); };
    document.body.addEventListener('keydown', taken);
    try {
      await user.keyboard('{Escape}');
      expect(end).not.toHaveBeenCalled();
      expect(bar()).not.toBeNull();
    } finally {
      document.body.removeEventListener('keydown', taken);
    }
  });

  it('escDiscards: the bar always; an Esc owner holding focus, or an open modal elsewhere, never; else yes', () => {
    const barEl = document.createElement('div');
    const inBar = document.createElement('button');
    barEl.appendChild(inBar);
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const item = document.createElement('button');
    menu.appendChild(item);
    const plain = document.createElement('button');
    document.body.append(barEl, menu, plain);
    try {
      expect(escDiscards(inBar, barEl, document)).toBe(true);
      expect(escDiscards(item, barEl, document)).toBe(false);
      expect(escDiscards(plain, barEl, document)).toBe(true);
      expect(escDiscards(null, barEl, document)).toBe(true);
      const modal = document.createElement('dialog');
      modal.setAttribute('open', '');
      document.body.appendChild(modal);
      expect(escDiscards(plain, barEl, document)).toBe(false);
      expect(escDiscards(inBar, barEl, document)).toBe(true);
      modal.remove();
    } finally {
      barEl.remove();
      menu.remove();
      plain.remove();
    }
  });

  it('Keep calls keep with the previewed document; kept → the bar goes and the preview is not ended by the panel', async () => {
    const f = fakeSession();
    const { user, end, keep } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await act(async () => { await user.click(within(bar()!).getByRole('button', { name: KEEP })); });
    expect(keep).toHaveBeenCalledWith({ theme: 'dusk' });
    expect(end).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
  });

  for (const [r, text, keepOff] of [
    ['changed', /changed on another device meanwhile/, false],
    ['failed', /Couldn't keep this theme/, false],
    ['full', /no room for another theme/, false],
    ['unknown', /couldn't confirm the save/, true],
  ] as const) {
    it(`keep answers ${r}: the preview stays live with a line saying so; Keep ${keepOff ? 'is gone (never retried)' : 'tries again'}`, async () => {
      const f = fakeSession();
      const end = vi.fn();
      const keep = vi.fn(async (): Promise<KeepResult> => r);
      const user = userEvent.setup();
      render(<DesignerPanel session={f} preview={() => end} keep={keep} onClose={vi.fn()} />);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, CARD);
      await user.click(screen.getByRole('button', { name: 'Preview' }));
      await act(async () => { await user.click(within(bar()!).getByRole('button', { name: KEEP })); });
      expect(end).not.toHaveBeenCalled();
      expect(bar()).not.toBeNull();
      expect(within(bar()!).getByText(text)).toBeTruthy();
      // Focus is still in the bar; where Keep is gone, on the button that leaves it.
      expect(bar()!.contains(document.activeElement)).toBe(true);
      if (keepOff) expect(document.activeElement).toBe(bar()!.querySelector('[data-designer-discard]'));
      expect(within(bar()!).queryByRole('button', { name: KEEP })).toBeNull();
      if (keepOff) {
        expect(within(bar()!).queryByRole('button', { name: 'Try again' })).toBeNull();
        expect(within(bar()!).getAllByRole('button')).toHaveLength(1);
      } else {
        await act(async () => { await user.click(within(bar()!).getByRole('button', { name: 'Try again' })); });
      }
      expect(keep).toHaveBeenCalledTimes(keepOff ? 1 : 2);
      // Nothing that may have been saved is "discarded": the button then says only what it does.
      await user.click(within(bar()!).getByRole('button', { name: keepOff ? 'End preview' : 'Discard' }));
      expect(end).toHaveBeenCalledTimes(1);
      expect(bar()).toBeNull();
    });
  }

  it('a keep that rejects counts as unknown (never retried)', async () => {
    const f = fakeSession();
    const keep = vi.fn(async (): Promise<KeepResult> => { throw new Error('x'); });
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => vi.fn()} keep={keep} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await act(async () => { await user.click(within(bar()!).getByRole('button', { name: KEEP })); });
    expect(bar()!.querySelector('[data-designer-keep-note="unknown"]')).not.toBeNull();
    expect(within(bar()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['End preview']);
  });

  it('no preview started (no shell registered): no bar, a line saying preview isn’t available', async () => {
    const f = fakeSession();
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => null} keep={vi.fn()} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()).toBeNull();
    expect(screen.getByText(/Previewing a theme isn't available yet/)).toBeTruthy();
  });

  it('the Hub ending the preview itself (another preview, an account change) drops the bar; end is not called again', async () => {
    const f = fakeSession();
    const end = vi.fn();
    let hubEnds: (() => void) | undefined;
    const preview = vi.fn((_doc: unknown, onEnded?: () => void) => { hubEnds = onEnded; return end; });
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={preview} keep={vi.fn()} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()).not.toBeNull();
    act(() => hubEnds?.());
    expect(bar()).toBeNull();
    expect(end).not.toHaveBeenCalled();
    expect(isOff(screen.getByRole('button', { name: 'Preview' }))).toBe(false);
  });

  it('an asynchronous keep: the bar waits (Keep off, Discard and Esc ignored); kept → bar gone, preview not ended', async () => {
    const f = fakeSession();
    const end = vi.fn();
    let answer!: (r: KeepResult) => void;
    const keep = vi.fn(() => new Promise<KeepResult>((r) => { answer = r; }));
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => end} keep={keep} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await user.click(within(bar()!).getByRole('button', { name: KEEP }));
    expect(isOff(within(bar()!).getByRole('button', { name: KEEP }))).toBe(true);
    expect(within(bar()!).getByText('Saving')).toBeTruthy();
    // Closing the panel would end the preview before the answer: it waits too.
    expect(isOff(screen.getByRole('button', { name: 'Close' }))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(f.close).not.toHaveBeenCalled();
    // The pending keep's Esc does nothing here and is left unhandled for anything else listening.
    const seen: boolean[] = [];
    const after = (e: KeyboardEvent) => { if (e.key === 'Escape') seen.push(e.defaultPrevented); };
    window.addEventListener('keydown', after);
    await user.keyboard('{Escape}');
    window.removeEventListener('keydown', after);
    expect(seen).toEqual([false]);
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(end).not.toHaveBeenCalled();
    expect(bar()).not.toBeNull();
    await act(async () => { answer('kept'); });
    expect(bar()).toBeNull();
    expect(end).not.toHaveBeenCalled();
    expect(keep).toHaveBeenCalledTimes(1);
  });


  it('a model change calls session.changed; picking the same model again does not', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    expect(f.changed).toHaveBeenCalledTimes(1);
    await pickModel(user, 'Large model');
    expect(f.changed).toHaveBeenCalledTimes(2);
    await pickModel(user, 'Large model');
    expect(f.changed).toHaveBeenCalledTimes(2);
  });

  it('a stopped computer offers Start; its outcome is shown and the button goes while it is sent', async () => {
    let finish!: (o: 'sent' | 'busy' | 'failed') => void;
    const start = vi.fn(() => new Promise<'sent' | 'busy' | 'failed'>((r) => { finish = r; }));
    const f = fakeSession({ computer: { id: 'c1', name: 'atlas', running: false, startable: true }, start });
    const { user } = setup(f);
    await user.click(screen.getByRole('button', { name: 'Start atlas' }));
    expect(start).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Start atlas' })).toBeNull();
    expect(screen.getByText('Starting atlas')).toBeTruthy();
    await act(async () => { finish('busy'); });
    expect(screen.getByText(/Another change to atlas is still in progress/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start atlas' })).toBeTruthy();
  });

  it('a Start answering after a scope change shows nothing in the new scope', async () => {
    let finish!: (o: 'sent' | 'busy' | 'failed') => void;
    const start = vi.fn(() => new Promise<'sent' | 'busy' | 'failed'>((r) => { finish = r; }));
    const f = fakeSession({ computer: { id: 'c1', name: 'atlas', running: false, startable: true }, start });
    const { user } = setup(f);
    await user.click(screen.getByRole('button', { name: 'Start atlas' }));
    act(() => f.moveScope());
    // Same computer id in the new scope (a realm switch, say): the old Start's answer is not shown there.
    await act(async () => { finish('busy'); });
    expect(screen.queryByText(/Another change to atlas is still in progress/)).toBeNull();
    expect(screen.queryByText('Starting atlas')).toBeNull();
    expect(screen.getByRole('button', { name: 'Start atlas' })).toBeTruthy();
  });

  it('a keep still answering at a scope change leaves the new scope free: Keep and Discard work there', async () => {
    const f = fakeSession();
    let answer!: (r: KeepResult) => void;
    const keep = vi.fn((): Promise<KeepResult> => new Promise((r) => { answer = r; }));
    const end = vi.fn();
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => end} keep={keep} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await user.click(within(bar()!).getByRole('button', { name: KEEP }));
    act(() => f.moveScope());
    expect(bar()).toBeNull();
    // A new card in the new scope: its bar is not held by the old keep.
    await pickAndWrite(user, 'bright');
    await act(async () => { await user.click(screen.getByRole('button', { name: 'Create draft' })); });
    await act(async () => { f.sends[1]!.resolve(CARD); });
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(isOff(within(bar()!).getByRole('button', { name: KEEP }))).toBe(false);
    // The old keep's late answer changes nothing in the new bar.
    await act(async () => { answer('changed'); });
    expect(bar()!.querySelector('[data-designer-keep-note]')).toBeNull();
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(bar()).toBeNull();
  });

  it('no Start offer without a start action, for a computer that is not stopped, or with none', () => {
    setup(fakeSession({ computer: { id: 'c1', name: 'atlas', running: false, startable: true } }));
    expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
    setupClean();
    setup(fakeSession({ computer: { id: 'c1', name: 'atlas', running: false, startable: false }, start: vi.fn() }));
    expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
    setupClean();
    setup(fakeSession({ computer: null, start: vi.fn() }));
    expect(screen.queryByRole('button', { name: /Start/ })).toBeNull();
  });

  it('Cancel calls session.cancel, and a late answer never reaches the card', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(f.cancel).toHaveBeenCalledTimes(1);
    // What Cancel cannot take back is said.
    expect(screen.getByText('Cancelled. A request that had already started may still be charged.')).toBeTruthy();
    await act(async () => { f.sends[0]!.resolve(CARD); });
    expect(document.querySelector('[data-designer-card]')).toBeNull();
  });

  it('closing calls session.close: by the Close button, and by unmount', async () => {
    const f = fakeSession();
    const { user, onClose } = setup(f);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    setupClean();
    const g = fakeSession();
    const { view } = setup(g);
    view.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(g.close).toHaveBeenCalledTimes(1);
  });

  it('Close during a preview ends the preview', async () => {
    const f = fakeSession();
    const { user, end } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(end).toHaveBeenCalledTimes(1);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(bar()).toBeNull();
  });

  describe('leaving the page during a preview', () => {
    /** A preview drawing, and the panel gone with its page. */
    async function left() {
      const f = fakeSession();
      const end = vi.fn();
      const ended: Array<() => void> = [];
      const preview = vi.fn((_doc: unknown, onEnded?: () => void) => { ended.push(onEnded!); return end; });
      let answer!: (r: KeepResult) => void;
      const keep = vi.fn((_doc: unknown) => new Promise<KeepResult>((r) => { answer = r; }));
      const user = userEvent.setup();
      const panel = (s: DesignerSession) => render(<DesignerPanel session={s} preview={preview} keep={keep} onClose={vi.fn()} />);
      const view = panel(f);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, CARD);
      await user.click(screen.getByRole('button', { name: 'Preview' }));
      expect(screen.getByRole('link', { name: 'See it in AI & Bots' }).getAttribute('href')).toContain('/overview');
      view.unmount();
      await act(async () => { await Promise.resolve(); });
      expect(f.close).toHaveBeenCalledTimes(1);
      return { user, end, keep, panel, hubEnds: () => act(async () => { ended[0]!(); }), answer: (r: KeepResult) => act(async () => { answer(r); }) };
    }
    const inBar = (name: string) => within(bar()!).getByRole('button', { name });

    it('leaves it drawing with its bar; Discard there ends it', async () => {
      const { user, end } = await left();
      expect(end).not.toHaveBeenCalled();
      expect(bar()!.contains(document.activeElement)).toBe(false);
      await user.click(inBar('Discard'));
      expect(end).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(bar()).toBeNull());
    });
    it('Keep there says how it went, and goes once it is kept', async () => {
      const { user, end, keep, answer } = await left();
      await user.click(inBar(KEEP));
      expect(within(bar()!).getByText('Saving')).toBeTruthy();
      await answer('failed');
      expect(bar()!.querySelector('[data-designer-keep-note="failed"]')).not.toBeNull();
      await user.click(inBar('Try again'));
      await answer('kept');
      expect(keep).toHaveBeenCalledTimes(2);
      expect(end).not.toHaveBeenCalled();
      await waitFor(() => expect(bar()).toBeNull());
    });
    it('the Hub ending it takes the bar away', async () => {
      const { hubEnds, end } = await left();
      await hubEnds();
      expect(end).not.toHaveBeenCalled();
      await waitFor(() => expect(bar()).toBeNull());
    });
    it('the panel opened again takes it back, a save still out included', async () => {
      const { user, end, panel, answer, hubEnds } = await left();
      await user.click(inBar(KEEP));
      panel(fakeSession());
      await act(async () => { await Promise.resolve(); });
      expect(document.querySelectorAll('[data-designer-bar]')).toHaveLength(1);
      expect(within(bar()!).getByText('Saving')).toBeTruthy();
      await answer('changed');
      expect(bar()!.querySelector('[data-designer-keep-note="changed"]')).not.toBeNull();
      await hubEnds();
      expect(bar()).toBeNull();
      expect(end).not.toHaveBeenCalled();
    });
  });

  it('an end outcome shows its text and usage', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, { k: 'end', why: 'refusedTwice', text: { key: 'end.refusedTwice' }, usage: { lines: [{ key: 'cost.unknown' }] } });
    expect(screen.getByText("The model couldn't make a valid theme. Try again, or pick another model.")).toBeTruthy();
    expect(screen.getByText('Cost unknown')).toBeTruthy();
    expect(document.querySelector('[data-designer-card]')).toBeNull();
  });

  it('a stale answer shows nothing', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, { k: 'stale' });
    expect(document.querySelector('[data-designer-card]')).toBeNull();
    expect(document.querySelector('[data-designer-end]')).toBeNull();
  });

  it('summary lines name pages, screens and values in words, and counts pick their plural', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, {
      ...(CARD as Extract<MessageOutcome, { k: 'card' }>),
      summary: [
        { key: 'summary.variant', vars: { where: '#where.home.main-dashboard', value: '#variant.grid' } },
        { key: 'summary.moved', vars: { where: '#where.programs.running-main-detail', count: '1' } },
        { key: 'summary.moved', vars: { where: '#where.programs.running-main-detail', count: '3' } },
        { key: 'summary.view', vars: { page: '#page.mailx', value: '#view.mailx.inbox' } },
      ],
    });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(within(card).getByText('AI & Bots: cards in a dense grid')).toBeTruthy();
    expect(within(card).getByText('An open program: one part moved')).toBeTruthy();
    expect(within(card).getByText('An open program: 3 parts moved')).toBeTruthy();
    // A name the table lacks shows the id, never the key or a "#".
    expect(within(card).getByText('mailx opens on inbox')).toBeTruthy();
  });

  it('a planted <b>x</b> name and reason render as literal text, never as markup', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, { ...(CARD as Extract<MessageOutcome, { k: 'card' }>), name: '<b>x</b>', reason: '<img src=x onerror=alert(1)>' });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(card.querySelector('b, img')).toBeNull();
    expect(within(card).getByText('<b>x</b>')).toBeTruthy();
    expect(within(card).getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()!.querySelector('b')).toBeNull();
    expect(bar()!.textContent).toContain('Previewing <b>x</b>');
  });

  it('with a "no nav" preview the Keep/Discard bar stays in the top layer, outside the shell root, and works', async () => {
    const root = document.createElement('div');
    root.id = 'root';
    document.body.appendChild(root);
    const f = fakeSession();
    const end = vi.fn(() => { root.removeAttribute('inert'); root.hidden = false; });
    // The planted preview hides the whole shell: no menu entry, no nav, nothing to click inside #root.
    const preview = vi.fn(() => { root.setAttribute('inert', ''); root.hidden = true; return end; });
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={preview} keep={vi.fn()} onClose={vi.fn()} />, { container: root.appendChild(document.createElement('div')) });
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    const b = bar()!;
    expect(root.contains(b)).toBe(false);
    expect(b.parentElement).toBe(document.body);
    expect(b.getAttribute('popover')).toBe('manual');
    // Keyboard: focus is on Discard, outside the inert shell.
    expect(document.activeElement).toBe(within(b).getByRole('button', { name: 'Discard' }));
    await user.keyboard('{Enter}');
    expect(end).toHaveBeenCalledTimes(1);
    expect(root.hasAttribute('inert')).toBe(false);
    // Pointer, on a second preview.
    await user.click(within(root).getByRole('button', { name: 'Preview' }));
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(end).toHaveBeenCalledTimes(2);
    expect(bar()).toBeNull();
  });
});

describe('the bar keeps clear of the shell\'s Reset corner', () => {
  it('stands above the bottom inline-end corner (logical sides, so RTL too), never in it', () => {
    const css = readFileSync(`${import.meta.dirname}/Panel.module.css`, 'utf8');
    const bar = /\n\.bar \{([^}]*)\}/.exec(css)?.[1] ?? '';
    // Above Reset's 54 px box (px, so a small root font cannot shrink the reserve below it), or 5rem when larger.
    expect(bar).toMatch(/inset-block-end: calc\(2 \* var\(--sp-3\) \+ max\(54px, 5rem\)\);/);
    // On a window wider than the Hub it keeps to the Hub's own edge (--hub-side, kit/base.css: 0 on every other).
    expect(bar).toMatch(/inset-inline-end: calc\(var\(--hub-side\) \+ var\(--sp-3\)\);/);
    // No physical side, no shorthand that sets one: the corner the bar sits in follows the writing direction.
    expect(bar).not.toMatch(/\b(?:right|left|bottom|top)\s*:/);
    expect(bar).toMatch(/inset: auto;/);
    // The shell's preview Reset owns the block-end/inline-START corner (AppShell .previewReset): the bar never sets
    // an inline-start side, so it can only reach that side by growing, and it stays raised above that row.
    expect(bar).not.toMatch(/inset-inline-start\s*:/);
  });
});

describe('the bar says what a preview pauses', () => {
  it('names the sidebar toggle and the light and dark pick as paused until Keep or Discard', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    const paused = bar()!.querySelector('[data-designer-paused]');
    expect(paused?.textContent).toBe('Esc discards it. The sidebar toggle and the light and dark theme pick are paused meanwhile.');
  });
});

describe('the panel across scopes, starts and uncertain keeps', () => {
  it('a scope change clears the answer, the model picked and a message in flight, and reads the models again', async () => {
    const f = fakeSession();
    const models = vi.spyOn(f, 'models');
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    expect(document.querySelector('[data-designer-card]')).not.toBeNull();
    expect(models).toHaveBeenCalledTimes(1);
    act(() => f.moveScope());
    expect(document.querySelector('[data-designer-card]')).toBeNull();
    await waitFor(() => expect(models).toHaveBeenCalledTimes(2));
    // The model is picked again and a new wish written in the new scope before anything can be sent: the old wish is
    // gone from the box, so it is never sent to the new scope.
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(true);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    await user.click(await screen.findByRole('button', { name: /Model/ }));
    await user.click(screen.getByRole('option', { name: 'Small model' }));
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(true);
    // A message in flight at the change: the busy state goes and its late answer is not shown.
    await user.type(screen.getByRole('textbox'), 'a new wish');
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(f.sends[1]!.wish).toBe('a new wish');
    expect(screen.getByRole('status', { name: /Making your draft/ })).toBeTruthy();
    act(() => f.moveScope());
    expect(screen.queryByRole('status', { name: /Making your draft/ })).toBeNull();
    await act(async () => { f.sends[1]!.resolve(CARD); });
    expect(document.querySelector('[data-designer-card]')).toBeNull();
  });

  it('a stopped computer that starts: the line follows and its models are read once it runs', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const f = fakeSession({ computer: { id: 'c1', name: 'atlas', running: false } });
      const models = vi.spyOn(f, 'models');
      setup(f);
      expect(screen.getByText('Needs a running computer')).toBeTruthy();
      expect(models).not.toHaveBeenCalled();
      f.setComputer(RUNNING);
      await act(async () => { vi.advanceTimersByTime(2100); });
      expect(screen.getByText('Runs on atlas')).toBeTruthy();
      await waitFor(() => expect(models).toHaveBeenCalledTimes(1));
      expect(await screen.findByRole('button', { name: /Model/ })).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('a scope change ends a preview drawing and drops its bar', async () => {
    const f = fakeSession();
    const end = vi.fn();
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => end} keep={vi.fn(async (): Promise<KeepResult> => 'kept')} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()).not.toBeNull();
    act(() => f.moveScope());
    expect(end).toHaveBeenCalledTimes(1);
    expect(bar()).toBeNull();
  });

  it('after an uncertain keep, Keep stays off for that document in a later preview too', async () => {
    const f = fakeSession();
    const end = vi.fn();
    const keep = vi.fn(async (): Promise<KeepResult> => 'unknown');
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={() => end} keep={keep} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await user.click(within(bar()!).getByRole('button', { name: KEEP }));
    await user.click(await within(bar()!).findByRole('button', { name: 'End preview' }));
    expect(bar()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()!.querySelector('[data-designer-keep-note="unknown"]')).not.toBeNull();
    expect(within(bar()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['End preview']);
    expect(keep).toHaveBeenCalledTimes(1);
  });
});

describe('the panel says what it is about and offers the way on', () => {
  const asked = () => document.querySelector('[data-designer-asked]')?.textContent;

  it('an answer names the wish it is for, whatever the box holds by then', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user, 'dark and calm');
    await sendAndAnswer(f, user, CARD);
    await user.type(screen.getByRole('textbox'), ' with more space');
    expect(asked()).toBe('You asked: dark and calm');
  });

  it('with a draft on screen the next message refines it; Start over drops the draft, the wish and the conversation', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    expect(document.querySelector('[data-designer-start-over]')).toBeNull();
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    expect(screen.queryByRole('button', { name: 'Create draft' })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: 'Refine draft' }))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(f.startOver).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-designer-card]')).toBeNull();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    // The model stays picked: only a wish is missing.
    await user.type(screen.getByRole('textbox'), 'bright');
    expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(false);
  });

  it('after a refine that was cancelled the conversation goes on: Refine stays its name, and Start over stays offered', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Refine draft' }));
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull(); // while it works: Cancel
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(document.querySelector('[data-designer-card]')).toBeNull();
    expect(screen.getByRole('button', { name: 'Refine draft' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(f.startOver).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Create draft' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start over' })).toBeNull();
  });

  it('a button that goes away when pressed leaves focus in the panel; a preview that ends leaves it on Preview', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    const panel = document.querySelector<HTMLElement>('[data-designer-panel]')!;
    const inPanel = () => waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
    await pickAndWrite(user);
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    await inPanel();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await inPanel();
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    await act(async () => { f.sends[1]!.resolve(CARD); });
    for (const how of ['Discard', KEEP]) {
      await user.click(screen.getByRole('button', { name: 'Preview' }));
      await act(async () => { await user.click(within(bar()!).getByRole('button', { name: how })); });
      expect(bar(), how).toBeNull();
      await waitFor(() => expect(document.activeElement, how).toBe(screen.getByRole('button', { name: 'Preview' })));
    }
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    await inPanel();
  });

  it('one status line, always there, says when the draft is ready and when the theme is saved', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    const said = document.querySelector<HTMLElement>('[data-designer-said]')!;
    expect(said.getAttribute('role')).toBe('status');
    expect(said.textContent).toBe('');
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    expect(said.textContent).toBe('Your draft is ready.');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(said.textContent).toBe('');
    await act(async () => { await user.click(within(bar()!).getByRole('button', { name: KEEP })); });
    expect(said.textContent).toBe('Saved to your account.');
    expect(document.querySelector('[data-designer-said]')).toBe(said);
  });

  it('the Hub ending a preview while it is being saved: the panel is free again, and the late answer changes nothing', async () => {
    const f = fakeSession();
    let answer!: (r: KeepResult) => void, hubEnds: (() => void) | undefined;
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={(_d, onEnded) => { hubEnds = onEnded; return vi.fn(); }} keep={() => new Promise<KeepResult>((r) => { answer = r; })} onClose={vi.fn()} />);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await user.click(within(bar()!).getByRole('button', { name: KEEP }));
    expect(isOff(screen.getByRole('button', { name: 'Close' }))).toBe(true);
    act(() => hubEnds?.());
    expect(bar()).toBeNull();
    expect(isOff(screen.getByRole('button', { name: 'Close' }))).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await act(async () => { answer('failed'); });
    expect(bar()!.querySelector('[data-designer-keep-note]')).toBeNull();
    expect(isOff(within(bar()!).getByRole('button', { name: KEEP }))).toBe(false);
  });

  it('Start over waits while a preview is on', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(isOff(screen.getByRole('button', { name: 'Start over' }))).toBe(true);
  });

  it('"compared with" lines head the lines after them; the model\'s own words follow, each in its own direction', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, {
      ...(CARD as Extract<MessageOutcome, { k: 'card' }>),
      summary: [{ key: 'summary.shellOwn' }, { key: 'summary.against' }, { key: 'summary.variant', vars: { where: '#where.home.main-dashboard', value: '#variant.grid' } }],
    });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(within(card).getByText('Compared with Hoody\'s standard layout').closest('li')).toBeNull();
    const lists = [...card.querySelectorAll('ul')];
    expect(lists[0]!.textContent).toBe('Where the menu and bars sit: changed');
    expect(lists[1]!.textContent).toBe('AI & Bots: cards in a dense grid');
    const reason = card.querySelector('[data-designer-reason]')!;
    expect(reason.getAttribute('dir')).toBe('auto');
    expect(card.querySelector('[data-designer-name]')!.getAttribute('dir')).toBe('auto');
    expect(lists[1]!.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('models that could not be read: Check again reads them, with the wish kept', async () => {
    const f = fakeSession();
    const models = vi.spyOn(f, 'models').mockRejectedValueOnce(new Error('unread'));
    const { user } = setup(f);
    await user.type(screen.getByRole('textbox'), 'dark');
    await screen.findByText('The models couldn\'t be loaded.');
    await user.click(screen.getByRole('button', { name: 'Check again' }));
    expect(await screen.findByRole('button', { name: /Model/ })).toBeTruthy();
    expect(models).toHaveBeenCalledTimes(2);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('dark');
  });

  it('no usable model: the way to connect one, where the page gives it', async () => {
    const onAiSettings = vi.fn();
    const user = userEvent.setup();
    render(<DesignerPanel session={fakeSession({ models: [] })} preview={() => null} keep={vi.fn()} onAiSettings={onAiSettings} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Connect a model' }));
    expect(onAiSettings).toHaveBeenCalledTimes(1);
    setupClean();
    setup(fakeSession({ models: [] }));
    expect(await screen.findByRole('button', { name: 'Check again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Connect a model' })).toBeNull();
  });

  for (const why of ['noModel', 'uncapped'] as const) {
    it(`an answer that the picked model cannot be used (${why}) unpicks it and reads the models again`, async () => {
      const f = fakeSession();
      const models = vi.spyOn(f, 'models');
      const { user } = setup(f);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, { k: 'end', why, text: { key: `end.${why}` }, usage: { lines: [] } });
      await waitFor(() => expect(models).toHaveBeenCalledTimes(2));
      expect((await screen.findByRole('button', { name: /Model/ })).textContent).toContain('Pick a model');
      expect(isOff(screen.getByRole('button', { name: 'Create draft' }))).toBe(true);
    });
  }

  it('a Start that never makes it run stops saying "is starting" and is offered again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const start = vi.fn(async () => 'sent' as const);
      setup(fakeSession({ computer: { id: 'c1', name: 'atlas', running: false, startable: true }, start }));
      await act(async () => { screen.getByRole('button', { name: 'Start atlas' }).click(); });
      expect(screen.getByText(/atlas is starting/)).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Start atlas' })).toBeNull();
      await act(async () => { vi.advanceTimersByTime(110_000); });
      expect(screen.getByText(/atlas is starting/)).toBeTruthy();
      await act(async () => { vi.advanceTimersByTime(14_000); });
      expect(screen.queryByText(/atlas is starting/)).toBeNull();
      expect(screen.getByText(/atlas still isn't running/)).toBeTruthy();
      await act(async () => { screen.getByRole('button', { name: 'Start atlas' }).click(); });
      expect(start).toHaveBeenCalledTimes(2);
      expect(screen.getByText(/atlas is starting/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the agent behind the panel', () => {
  const NEW = { ...(CARD as Extract<MessageOutcome, { k: 'card' }>), show: true as const };
  const PLACE: ChatPlace = { computer: 'atlas.aaaa', realm: 'global', sid: 's1', id: 'c1' };
  /** A session that has a chat, and a last one to take up again. */
  function chatting(o: { resumed?: Resumed | null } = {}) {
    let chat: ChatState | null = null;
    const heard = new Set<() => void>();
    const look = vi.fn<(doc: unknown) => void>();
    const f: Fake = Object.assign(fakeSession(), {
      chat: () => chat,
      onChat: (l: () => void) => { heard.add(l); return () => { heard.delete(l); }; },
      resume: () => Promise.resolve(o.resumed ?? null),
      look,
    });
    return { f, look, waits: (waits: ChatState['waits']) => act(() => { chat = { place: PLACE, running: true, waits }; for (const l of [...heard]) l(); }) };
  }
  function draw(f: Fake) {
    const preview = vi.fn((_doc: unknown, _ended?: () => void) => vi.fn());
    const keep = vi.fn(async () => 'kept' as const);
    const user = userEvent.setup();
    render(<DesignerPanel session={f} preview={preview} keep={keep} chatHref={(c) => `/ai/chat/${c.sid}`} onClose={vi.fn()} />);
    return { user, preview, keep };
  }

  it('a new design is previewed at once, focus stays in the panel, and the next wish goes out while it draws', async () => {
    const { f, look } = chatting();
    const { user, preview } = draw(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, NEW);
    expect(preview).toHaveBeenCalledTimes(1);
    expect(look).toHaveBeenLastCalledWith((CARD as { doc: unknown }).doc);
    expect(bar()).not.toBeNull();
    expect(bar()!.contains(document.activeElement)).toBe(false);
    expect(isOff(screen.getByRole('button', { name: 'Preview' }))).toBe(true);
    await user.type(screen.getByRole('textbox'), ' and larger');
    await user.click(screen.getByRole('button', { name: 'Refine draft' }));
    expect(f.sends).toHaveLength(2);
    expect(bar()).not.toBeNull();
    await act(async () => { f.sends[1]!.resolve({ ...NEW, name: 'Larger', doc: { theme: 'larger' } }); });
    expect(preview).toHaveBeenCalledTimes(2);
    expect(bar()!.textContent).toContain('Larger');
  });

  it('the model a new chat takes here is picked already; the last chat\'s own model comes before it', async () => {
    const models: readonly ModelChoice[] = [{ spec: 'acme/large', label: 'Large model', price: null }, { spec: 'claude-code', label: 'Claude Code', price: null, usual: true }];
    const { f } = chatting();
    const { user } = draw(Object.assign(f, { models: () => Promise.resolve(models) }));
    // The field leaves a leading "Claude" to the provider's mark beside it (shortModelName).
    await screen.findByRole('button', { name: /^Code Model$/ });
    await user.type(screen.getByRole('textbox'), 'my shop');
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(f.sends[0]!.spec).toBe('claude-code');
    cleanup();
    const again = chatting({ resumed: { wish: 'my shop', spec: 'acme/large', level: null, running: false, outcome: Promise.resolve(NEW) } });
    draw(Object.assign(again.f, { models: () => Promise.resolve(models) }));
    expect(await screen.findByRole('button', { name: /Large model/ })).toBeTruthy();
  });

  it('how hard the model thinks stands under it, goes with the wish, and is kept only by a model that takes it', async () => {
    const models: readonly ModelChoice[] = [
      { spec: 'acme/small', label: 'Small model', price: null, usual: true, levels: ['low', 'high'] },
      { spec: 'acme/large', label: 'Large model', price: null, levels: ['low'] },
      { spec: 'acme/plain', label: 'Plain model', price: null },
    ];
    const { f } = chatting();
    const { user } = draw(Object.assign(f, { models: () => Promise.resolve(models) }));
    // The levels stand beside the picked model in the list, and the field says the one that is set.
    const field = () => screen.getByRole('button', { name: /Model$/ });
    expect((await screen.findByRole('button', { name: /Small model/ })).textContent).toContain('Thinking: Default');
    await user.click(field());
    const levels = within(await screen.findByRole('group', { name: 'Thinking' }));
    expect(levels.getAllByRole('button').map((b) => b.textContent)).toEqual(['Default', 'Low', 'High']);
    await user.click(levels.getByRole('button', { name: 'High' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(field().textContent).toContain('Thinking: High'));
    await user.type(screen.getByRole('textbox'), 'my shop');
    await user.click(screen.getByRole('button', { name: 'Create draft' }));
    expect(f.sends[0]).toMatchObject({ spec: 'acme/small', level: 'high' });
    await act(async () => { f.sends[0]!.resolve(NEW); });
    await pickModel(user, 'Large model');
    await user.click(screen.getByRole('button', { name: 'Refine draft' }));
    expect(f.sends[1]).toMatchObject({ spec: 'acme/large', level: '' });
    await act(async () => { f.sends[1]!.resolve(NEW); });
    await pickModel(user, 'Plain model');
    await waitFor(() => expect(field().textContent).toContain('Plain model'));
    expect(field().textContent).not.toContain('Thinking');
    cleanup();
    // The last chat does not say its level: that is said, and nothing is set in it.
    const again = chatting({ resumed: { wish: 'my shop', spec: 'acme/small', level: null, running: false, outcome: Promise.resolve(NEW) } });
    const second = draw(Object.assign(again.f, { models: () => Promise.resolve(models) }));
    expect(await screen.findByText('my shop')).toBeTruthy();
    expect(screen.getByText('Thinking: Not known')).toBeTruthy();
    expect(field().textContent).not.toContain('Thinking');
    await second.user.type(screen.getByRole('textbox'), 'larger');
    await second.user.click(screen.getByRole('button', { name: 'Refine draft' }));
    expect(again.f.sends[0]).toMatchObject({ spec: 'acme/small', level: undefined });
  });

  it('a question or an approval is one line with the way to the chat', async () => {
    const { f, waits } = chatting();
    draw(f);
    await screen.findByRole('button', { name: /Model/ });
    expect(screen.queryByRole('link')).toBeNull();
    waits('question');
    expect(screen.getByText(/The agent has a question for you/).getAttribute('role')).toBe('status');
    expect(screen.getByRole('link', { name: 'Open the chat' }).getAttribute('href')).toContain('/ai/chat/s1');
    waits('approval');
    expect(screen.getByText(/asks for your approval/)).toBeTruthy();
    waits(null);
    expect(document.querySelector('[data-designer-chat]')!.textContent).toBe('Open the chat');
  });

  it('opened again it shows the last design with its wish, and draws nothing by itself', async () => {
    const { f } = chatting({ resumed: { wish: 'my shop', spec: 'acme/large', level: null, running: false, outcome: Promise.resolve(NEW) } });
    const { preview } = draw(f);
    expect(await screen.findByText('my shop')).toBeTruthy();
    expect(screen.getByText('This is your last draft from this computer.')).toBeTruthy();
    expect(preview).not.toHaveBeenCalled();
    expect((await screen.findByRole('button', { name: /Model/ })).textContent).toContain('Large model');
    expect(screen.getByRole('button', { name: 'Refine draft' })).toBeTruthy();
  });

  it('opened again while the agent works it says so until the design is there', async () => {
    let done!: (o: MessageOutcome) => void;
    const { f } = chatting({ resumed: { wish: 'my shop', spec: null, level: null, running: true, outcome: new Promise((r) => { done = r; }) } });
    draw(f);
    expect(await screen.findByRole('status', { name: 'Making your draft' })).toBeTruthy();
    await act(async () => { done(NEW); });
    expect(screen.queryByRole('status', { name: 'Making your draft' })).toBeNull();
    expect(screen.getByText('Dusk')).toBeTruthy();
  });

  it('the card says what the agent answered, what it could not do and what is still to connect; a second design is a second card', async () => {
    const { f, look } = chatting();
    const { user, preview } = draw(f);
    await pickAndWrite(user);
    const other = { doc: { theme: 'wall' }, name: 'Wall', reason: '', summary: [], notes: [] };
    await sendAndAnswer(f, user, { ...NEW, answer: 'Here it is.', cannot: ['No map.'], open: 2, others: [other] });
    expect(document.querySelector('[data-designer-answer]')!.textContent).toBe('Here it is.');
    expect(screen.getByText('No map.')).toBeTruthy();
    expect(screen.getByText(/Data still to connect: 2/)).toBeTruthy();
    const second = document.querySelectorAll<HTMLElement>('[data-designer-card]')[1]!;
    await user.click(within(second).getByRole('button', { name: 'Preview' }));
    expect(preview).toHaveBeenLastCalledWith(other.doc, expect.any(Function));
    expect(look).toHaveBeenLastCalledWith(other.doc);
  });

  describe('what the design lacks, on the preview\'s bar', () => {
    const lacks = () => bar()!.querySelector<HTMLElement>('[data-designer-notes]');
    const shownIn = () => [...bar()!.querySelectorAll('li')].map((li) => li.textContent);

    it('says how many; a press opens the sentences and Esc closes them before it discards', async () => {
      const { f } = chatting();
      const { user } = draw(f);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, { ...NEW, cannot: ['No form for guests.', 'No button that deletes.'] });
      expect(lacks()!.textContent).toBe('Missing: 2');
      expect(lacks()!.getAttribute('aria-expanded')).toBe('false');
      expect(shownIn()).toEqual([]);
      await user.click(lacks()!);
      expect(lacks()!.getAttribute('aria-expanded')).toBe('true');
      expect(shownIn()).toEqual(['No form for guests.', 'No button that deletes.']);
      within(bar()!).getByRole('region', { name: 'Missing: 2' }).focus();
      await user.keyboard('{Escape}');
      expect(shownIn()).toEqual([]);
      expect(document.activeElement).toBe(lacks());
      await user.keyboard('{Escape}');
      expect(bar()).toBeNull();
    });

    it('a start page without "Needs you" is said on the card and in the bar, also once the panel is left; Keep stays on', async () => {
      const LEAVES_OUT = 'This start page has no "Needs you". It won\'t tell you when a computer needs a look, a Bot is waiting for you or a change was not confirmed.';
      const { f } = chatting();
      const { user } = draw(f);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, { ...NEW, notes: [{ code: NO_NEEDS_YOU, path: '/layout/pages/home' }], cannot: ['No map.'] });
      expect(within(document.querySelector<HTMLElement>('[data-designer-card]')!).getByText(LEAVES_OUT)).toBeTruthy();
      cleanup();
      await act(async () => { await Promise.resolve(); });
      expect(lacks()!.textContent).toBe('Missing: 2');
      await user.click(lacks()!);
      expect(bar()!.querySelector('[data-designer-no-needs]')!.textContent).toBe(LEAVES_OUT);
      expect(shownIn()).toEqual(['No map.']);
      expect(within(bar()!).getByText('What it couldn\'t do')).toBeTruthy();
      expect(isOff(within(bar()!).getByRole('button', { name: KEEP }))).toBe(false);
    });

    it('goes along when the panel is left, and Keep is given the design alone', async () => {
      const { f } = chatting();
      const { user, keep } = draw(f);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, { ...NEW, cannot: ['No map.'] });
      cleanup();
      await act(async () => { await Promise.resolve(); });
      await user.click(lacks()!);
      expect(shownIn()).toEqual(['No map.']);
      await act(async () => { await user.click(within(bar()!).getByRole('button', { name: KEEP })); });
      expect(keep).toHaveBeenCalledExactlyOnceWith((NEW as { doc: unknown }).doc);
    });

    it('another design in the bar shows its own, closed; one that lacks nothing has no button', async () => {
      const { f } = chatting();
      const { user } = draw(f);
      await pickAndWrite(user);
      const design = (name: string, cannot: string[]) => ({ doc: { theme: name }, name, reason: '', summary: [], notes: [], cannot });
      await sendAndAnswer(f, user, { ...NEW, cannot: ['No map.'], others: [design('Wall', ['No form.', 'No sound.']), design('Whole', [])] });
      await user.click(lacks()!);
      const cards = document.querySelectorAll<HTMLElement>('[data-designer-card]');
      await user.click(within(cards[1]!).getByRole('button', { name: 'Preview' }));
      expect(lacks()!.textContent).toBe('Missing: 2');
      expect(shownIn()).toEqual([]);
      await user.click(within(cards[2]!).getByRole('button', { name: 'Preview' }));
      expect(bar()).not.toBeNull();
      expect(lacks()).toBeNull();
    });
  });

  it('an end without a design shows the agent\'s own words below the line', async () => {
    const { f } = chatting();
    const { user } = draw(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, { k: 'end', why: 'noDesign', text: { key: 'end.noDesign' }, answer: 'Which shop?', usage: { lines: [] } });
    expect(screen.getByText('The agent answered without a new design.')).toBeTruthy();
    expect(screen.getByText('Which shop?')).toBeTruthy();
  });
});

describe('the entry (flag on)', () => {
  const wiring = (): DesignerWiring & { session: Fake } => {
    const session = fakeSession();
    return { session, open: vi.fn(() => session), preview: vi.fn(() => vi.fn()), keep: vi.fn() };
  };

  it('draws nothing while __HUB_DESIGNER__ is off', () => {
    vi.stubGlobal('__HUB_DESIGNER__', false);
    const { container } = render(<ThemeDesignerEntry wiring={wiring()} />);
    expect(container.innerHTML).toBe('');
  });

  it('opens the panel with a fresh session; Close closes that session and shows the row again', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const w = wiring();
    const user = userEvent.setup();
    render(<ThemeDesignerEntry wiring={w} />);
    await user.click(screen.getByRole('button', { name: 'Make with AI' }));
    expect(w.open).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('Theme designer')).toBeTruthy();
    // The pressed button is gone: focus went on into the panel, and comes back to the button on Close.
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-designer-panel]')));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    // The panel closes it, and the entry closes what it opened (a second close of a session does nothing).
    await waitFor(() => expect(w.session.close).toHaveBeenCalled());
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Make with AI' }));
  });

  it('leaving the page closes the session the entry opened, whether or not the panel mounted', async () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    const w = wiring();
    const user = userEvent.setup();
    const view = render(<ThemeDesignerEntry wiring={w} />);
    await user.click(screen.getByRole('button', { name: 'Make with AI' }));
    expect(w.open).toHaveBeenCalledTimes(1);
    view.unmount();
    await waitFor(() => expect(w.session.close).toHaveBeenCalled());
  });

  it('without wiring the row shows with its button off', () => {
    vi.stubGlobal('__HUB_DESIGNER__', true);
    render(<ThemeDesignerEntry />);
    expect(isOff(screen.getByRole('button', { name: 'Make with AI' }))).toBe(true);
    expect(screen.getByText('Not available yet.')).toBeTruthy();
  });
});

function isOff(b: HTMLElement): boolean {
  return b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true' || b.hasAttribute('data-disabled');
}

function setupClean() {
  document.body.replaceChildren();
}
