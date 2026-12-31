// A program of the list is a card with its name, its address and its state, the same on a phone (390 px) and at 1440 px. While a
// change of it is out, or its answer is lost, or it was refused, the state says so and the address stays. Its buttons go for that
// time; Check again and Dismiss are in its "..." menu, and once the change is over the card is as before.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import run from './run/strings.en.json';
import strings from './strings.en.json';

// Every observer here reports this width for what it observes, like a real layout at that width.
const layout = vi.hoisted(() => ({ width: 390, observers: new Set<() => void>() }));

beforeEach(() => {
  layout.observers = new Set();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private fire: (() => void) | null = null;
      constructor(private cb: (entries: unknown[], o: unknown) => void) {}
      observe(el: Element) {
        this.fire = () => this.cb([{ target: el, contentRect: { width: layout.width, height: 800 } }], this);
        layout.observers.add(this.fire);
        this.fire();
      }
      unobserve() {}
      disconnect() {
        if (this.fire) layout.observers.delete(this.fire);
        this.fire = null;
      }
    },
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const RESTART = interpolate(strings['action.restartName'], { name: 'web' });

/** The card of web now (looked up afresh: it may be drawn anew). */
function card(): HTMLElement {
  const c = screen.getAllByRole('article').find((x) => within(x).queryByText('web', { exact: true }) !== null);
  if (!c) throw new Error('no card for web');
  return c;
}
const restart = () => within(card()).queryByRole('button', { name: RESTART });
const addressStands = () => expect(within(card()).getByRole('button', { name: interpolate(run['addr.copy'], { name: 'web' }) })).toBeInTheDocument();

/** Restart web, then its card says `note`, keeps its address and has no button that would send a second change. */
async function pressed(note: string) {
  await waitFor(() => expect(restart()).not.toBeNull());
  addressStands();
  expect(within(card()).queryByText(note)).toBeNull();
  await userEvent.click(restart()!);
  await waitFor(() => expect(within(card()).getByText(note)).toBeInTheDocument());
  addressStands();
  expect(restart()).toBeNull();
}
async function menu() {
  await userEvent.click(within(card()).getByRole('button', { name: 'Row actions' }));
  return screen.findByRole('menu');
}

describe.each([['phone', 390], ['desktop', 1440]] as const)('a program of the list, %s: what a change does to its card', (_, width) => {
  beforeEach(() => {
    layout.width = width;
  });

  it('an answer that got lost: the state says so, Check again is in the menu', async () => {
    await renderPage(page, { state: 'press-pending', path: '/programs' });
    await pressed(strings['op.pendingRow']);
    expect(within(await menu()).getByRole('menuitem', { name: new RegExp(strings['op.checkAgain']) })).toBeInTheDocument();
  });

  it('a change that is out says what it does; once it lands the card is as before', async () => {
    await renderPage(page, { state: 'press-slow', path: '/programs' });
    await pressed(strings['op.s.restart']);
    await waitFor(() => expect(within(card()).queryByText(strings['op.s.restart'])).toBeNull(), { timeout: 8000 });
    addressStands();
    await waitFor(() => expect(restart()).not.toBeNull());
  }, 20000);

  it('a refused change: the state says so, Dismiss in the menu clears it', async () => {
    await renderPage(page, { state: 'press-failed', path: '/programs' });
    await pressed(strings['op.failedShort']);
    await userEvent.click(within(await menu()).getByRole('menuitem', { name: new RegExp(`^${strings['op.dismissName']}`) }));
    await waitFor(() => expect(within(card()).queryByText(strings['op.failedShort'])).toBeNull());
    addressStands();
  });
});
