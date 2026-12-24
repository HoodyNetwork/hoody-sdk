// Vitest: opening a Bot puts the keyboard in its message box, once (parts/openingFocus.ts). Not on a touch screen, not from a field
// or a control the person is on, not when they come back to Activity from another tab, never while the Bot's approval waits (its
// card has it: gate.focus.page.test.tsx). The terminal's twin: opening.focus.term.test.tsx.
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import page from './page';
import S from './strings.en.json';

const at = (id: string, more = '') => `/bots?sel=${encodeURIComponent(`c-atlas~a1b2c3d4e5f60718293a4b5c~${id}`)}${more}`;
const box = () => screen.findByRole('textbox', { name: S['say.label'] });
/** Past the opening's own delay (80 ms) with room to spare. */
const settle = () => act(() => new Promise((r) => window.setTimeout(r, 300)));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('opening a Bot', () => {
  it('puts the keyboard in its message box; the box left, it does not come back by itself', async () => {
    await renderPage(page, { state: 'quietNoTasks', path: at('chief') });
    const b = await box();
    await waitFor(() => expect(b).toHaveFocus());
    const tab = screen.getAllByRole('tab')[0]!;
    act(() => tab.focus());
    await settle();
    expect(b).not.toHaveFocus();
  });

  it('leaves the keyboard where it is on a touch screen', async () => {
    const real = window.matchMedia;
    vi.stubGlobal('matchMedia', (q: string) => (q === '(pointer: coarse)'
      ? { matches: true, media: q, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false }
      : real.call(window, q)));
    await renderPage(page, { state: 'quietNoTasks', path: at('chief') });
    const b = await box();
    await settle();
    expect(b).not.toHaveFocus();
  });

  it('seen first on another tab, its Activity opened later takes nothing', async () => {
    await renderPage(page, { state: 'quietNoTasks', path: at('chief', '&tab=work') });
    await settle();
    const activity = screen.getAllByRole('tab')[0]!;
    await userEvent.click(activity);
    // Nothing holds the keyboard: only the opening being over keeps the box from taking it.
    act(() => (document.activeElement as HTMLElement).blur());
    const b = await box();
    await settle();
    expect(b).not.toHaveFocus();
  });

  it('the Enter that opened it, pressed twice or held, does not reach the box; the next one does', async () => {
    const enter = (on: Element, repeat = false) => on.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, repeat }));
    const heard = vi.fn();
    let first = 0;
    // The second press comes in the very moment the box has the keyboard, however slow the machine is.
    const early = (e: FocusEvent): void => {
      const el = e.target as Element;
      if (el.matches('textarea')) queueMicrotask(() => { first += 1; enter(el); });
    };
    document.addEventListener('focusin', early);
    document.addEventListener('keydown', heard);
    try {
      await renderPage(page, { state: 'quietNoTasks', path: at('chief') });
      const b = await box();
      await waitFor(() => expect(b).toHaveFocus());
      await act(() => new Promise((r) => window.setTimeout(r, 400)));
      expect(first).toBe(1);
      act(() => { enter(b, true); });
      expect(heard).not.toHaveBeenCalled();
      act(() => { enter(b); });
      expect(heard).toHaveBeenCalledTimes(1);
    } finally {
      document.removeEventListener('focusin', early);
      document.removeEventListener('keydown', heard);
    }
  });

  it('while its approval waits the box does not take it', async () => {
    await renderPage(page, { state: 'waitingApprove', path: at('chief') });
    const b = await box();
    await settle();
    expect(b).not.toHaveFocus();
  });
});
