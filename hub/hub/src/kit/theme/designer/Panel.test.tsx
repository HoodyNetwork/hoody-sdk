// Vitest: the Make with AI panel (Panel.tsx) against a fake DesignerSession, and its one entry (Entry.tsx) with the
// compile-time flag turned on (vi.stubGlobal; every build sets __HUB_DESIGNER__ false).
import { readFileSync } from 'node:fs';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import { ThemeDesignerEntry, type DesignerWiring } from './Entry';
import { DesignerPanel, escDiscards, WISH_MAX } from './Panel';
import type { KeepResult } from './apply';
import type { ComputerChoice, DesignerSession, MessageOutcome, ModelChoice } from './session';

const MODELS: readonly ModelChoice[] = [
  { spec: 'acme/small', label: 'Small model', price: { in: 0.1, out: 0.2 } },
  { spec: 'acme/large', label: 'Large model', price: null },
];
const RUNNING: ComputerChoice = { id: 'c1', name: 'atlas', running: true };

const CARD: MessageOutcome = {
  k: 'card',
  doc: { theme: 'dusk' },
  name: 'Dusk',
  reason: 'Calm colours for evenings.',
  summary: [{ key: 'cost.free' }],
  notes: [{ code: 'empty-nav', path: '/nav' }],
  usage: { lines: [{ key: 'cost.provider', vars: { amount: '$0.01' } }] },
};

interface Fake extends DesignerSession {
  sends: Array<{ wish: string; spec: string; resolve: (o: MessageOutcome) => void }>;
  cancel: Mock<() => void>;
  close: Mock<() => void>;
  changed: Mock<() => void>;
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
    send: (wish, spec) => new Promise<MessageOutcome>((resolve) => { sends.push({ wish, spec, resolve }); }),
    cancel: vi.fn<() => void>(),
    close: vi.fn<() => void>(),
    changed: vi.fn<() => void>(),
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
  await user.type(screen.getByRole('textbox', { name: /What should it look like/ }), wish);
}

async function sendAndAnswer(f: Fake, user: ReturnType<typeof userEvent.setup>, out: MessageOutcome) {
  await user.click(screen.getByRole('button', { name: 'Send' }));
  expect(f.sends).toHaveLength(1);
  await act(async () => { f.sends[0]!.resolve(out); });
}

const bar = (): HTMLElement | null => document.querySelector<HTMLElement>('[data-designer-bar]');

afterEach(() => {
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
    const box = screen.getByRole('textbox', { name: /What should it look like/ });
    expect(box.getAttribute('maxlength')).toBe(String(WISH_MAX));
    expect(isOff(screen.getByRole('button', { name: 'Send' }))).toBe(false);
  });

  it('says when no model can make a theme, and Send stays off', async () => {
    setup(fakeSession({ models: [] }));
    expect(await screen.findByText(/No model here can make a theme/)).toBeTruthy();
    expect(isOff(screen.getByRole('button', { name: 'Send' }))).toBe(true);
  });

  it('with no running computer: "Needs a running computer" and Send off', async () => {
    const f = fakeSession({ computer: { id: 'c1', name: 'atlas', running: false } });
    const models = vi.spyOn(f, 'models');
    const { user } = setup(f);
    expect(screen.getByText('Needs a running computer')).toBeTruthy();
    // A stopped computer's catalogue is not read: no model to pick.
    expect(screen.queryByRole('button', { name: /Model/ })).toBeNull();
    expect(models).not.toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: /What should it look like/ }), 'dark and calm');
    expect(isOff(screen.getByRole('button', { name: 'Send' }))).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Send' }));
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
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sends[0]).toMatchObject({ wish: 'dark and calm', spec: 'acme/small' });
    expect(screen.getByRole('status', { name: /Working: \d+ s/ })).toBeTruthy();
    await act(async () => { f.sends[0]!.resolve(CARD); });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(within(card).getByText('Dusk')).toBeTruthy();
    expect(within(card).getByText('Why: Calm colours for evenings.')).toBeTruthy();
    expect(within(card).getByText('Free')).toBeTruthy();
    expect(within(card).getByText('The menu is empty (/nav).')).toBeTruthy();
    expect(within(card).getByText('Cost: $0.01')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Preview' }));
    expect(preview).toHaveBeenCalledWith(CARD.k === 'card' ? CARD.doc : null, expect.any(Function));
    expect(bar()).not.toBeNull();
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(end).toHaveBeenCalledTimes(1);
    expect(keep).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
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
    await act(async () => { await user.click(within(bar()!).getByRole('button', { name: 'Keep' })); });
    expect(keep).toHaveBeenCalledWith({ theme: 'dusk' });
    expect(end).not.toHaveBeenCalled();
    expect(bar()).toBeNull();
  });

  for (const [r, text, keepOff] of [
    ['changed', /changed on another device/, false],
    ['failed', /couldn't be saved/, false],
    ['unknown', /couldn't tell whether the theme was saved/, true],
  ] as const) {
    it(`keep answers ${r}: the preview stays live with a line saying so; Keep ${keepOff ? 'stays off (never retried)' : 'tries again'}`, async () => {
      const f = fakeSession();
      const end = vi.fn();
      const keep = vi.fn(async (): Promise<KeepResult> => r);
      const user = userEvent.setup();
      render(<DesignerPanel session={f} preview={() => end} keep={keep} onClose={vi.fn()} />);
      await pickAndWrite(user);
      await sendAndAnswer(f, user, CARD);
      await user.click(screen.getByRole('button', { name: 'Preview' }));
      await act(async () => { await user.click(within(bar()!).getByRole('button', { name: 'Keep' })); });
      expect(end).not.toHaveBeenCalled();
      expect(bar()).not.toBeNull();
      expect(within(bar()!).getByText(text)).toBeTruthy();
      const k = within(bar()!).getByRole('button', { name: 'Keep' });
      expect(isOff(k)).toBe(keepOff);
      await act(async () => { await user.click(k); });
      expect(keep).toHaveBeenCalledTimes(keepOff ? 1 : 2);
      await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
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
    await act(async () => { await user.click(within(bar()!).getByRole('button', { name: 'Keep' })); });
    expect(isOff(within(bar()!).getByRole('button', { name: 'Keep' }))).toBe(true);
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
    await user.click(within(bar()!).getByRole('button', { name: 'Keep' }));
    expect(isOff(within(bar()!).getByRole('button', { name: 'Keep' }))).toBe(true);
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
    await user.click(screen.getByRole('button', { name: /Model/ }));
    await user.click(screen.getByRole('option', { name: 'Large model' }));
    expect(f.changed).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: /Model/ }));
    await user.click(screen.getByRole('option', { name: 'Large model' }));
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
    await user.click(within(bar()!).getByRole('button', { name: 'Keep' }));
    act(() => f.moveScope());
    expect(bar()).toBeNull();
    // A new card in the new scope: its bar is not held by the old keep.
    await pickAndWrite(user, 'bright');
    await act(async () => { await user.click(screen.getByRole('button', { name: 'Send' })); });
    await act(async () => { f.sends[1]!.resolve(CARD); });
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(isOff(within(bar()!).getByRole('button', { name: 'Keep' }))).toBe(false);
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
    await user.click(screen.getByRole('button', { name: 'Send' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(f.cancel).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Cancelled. Nothing was kept.')).toBeTruthy();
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

  it('closing during a preview ends the preview', async () => {
    const f = fakeSession();
    const { user, end, view } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, CARD);
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    view.unmount();
    await act(async () => { await Promise.resolve(); });
    expect(end).toHaveBeenCalledTimes(1);
    expect(f.close).toHaveBeenCalledTimes(1);
    expect(bar()).toBeNull();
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

  it('a planted <b>x</b> name and reason render as literal text, never as markup', async () => {
    const f = fakeSession();
    const { user } = setup(f);
    await pickAndWrite(user);
    await sendAndAnswer(f, user, { ...(CARD as Extract<MessageOutcome, { k: 'card' }>), name: '<b>x</b>', reason: '<img src=x onerror=alert(1)>' });
    const card = document.querySelector<HTMLElement>('[data-designer-card]')!;
    expect(card.querySelector('b, img')).toBeNull();
    expect(within(card).getByText('<b>x</b>')).toBeTruthy();
    expect(within(card).getByText('Why: <img src=x onerror=alert(1)>')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(bar()!.querySelector('b')).toBeNull();
    expect(bar()!.textContent).toContain('Previewing <b>x</b>.');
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
    expect(bar).toMatch(/inset-inline-end: var\(--sp-3\);/);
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
    expect(paused?.textContent).toBe('The sidebar toggle and the light and dark theme pick are paused until you keep or discard it.');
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
    expect(isOff(screen.getByRole('button', { name: 'Send' }))).toBe(true);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    await user.click(await screen.findByRole('button', { name: /Model/ }));
    await user.click(screen.getByRole('option', { name: 'Small model' }));
    expect(isOff(screen.getByRole('button', { name: 'Send' }))).toBe(true);
    // A message in flight at the change: the busy state goes and its late answer is not shown.
    await user.type(screen.getByRole('textbox'), 'a new wish');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(f.sends[1]!.wish).toBe('a new wish');
    expect(screen.getByRole('status', { name: /Working/ })).toBeTruthy();
    act(() => f.moveScope());
    expect(screen.queryByRole('status', { name: /Working/ })).toBeNull();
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
    await user.click(within(bar()!).getByRole('button', { name: 'Keep' }));
    await waitFor(() => expect(isOff(within(bar()!).getByRole('button', { name: 'Keep' }))).toBe(true));
    await user.click(within(bar()!).getByRole('button', { name: 'Discard' }));
    expect(bar()).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    expect(isOff(within(bar()!).getByRole('button', { name: 'Keep' }))).toBe(true);
    expect(bar()!.querySelector('[data-designer-keep-note="unknown"]')).not.toBeNull();
    await user.click(within(bar()!).getByRole('button', { name: 'Keep' }));
    expect(keep).toHaveBeenCalledTimes(1);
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
    expect(await screen.findByText('Make a theme with AI')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    // The panel closes it, and the entry closes what it opened (a second close of a session does nothing).
    await waitFor(() => expect(w.session.close).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Make with AI' })).toBeTruthy();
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
