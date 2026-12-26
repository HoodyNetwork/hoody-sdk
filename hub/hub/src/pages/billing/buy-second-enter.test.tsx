// Vitest: Enter pressed twice, and Enter held down, while buying a plan on the web: at most one payment, ever. A held key
// is one keydown and then repeats of it, each to whatever has the focus by then, as a browser sends them. The same in a
// real browser: buy-second-enter.spec.ts. In the terminal: buy-second-enter.term.test.tsx.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetUnknownCheckouts } from './data';
import page from './page';

afterEach(cleanup);

const BUY = '/billing?checkout=buy&plan=fam-plus';
const rest = (ms = 30) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

/** The page, and every send made from here on. */
async function open(path: string, state?: string): Promise<() => number> {
  resetUnknownCheckouts();
  const { queryClient } = await renderPage(page, { path, ...(state ? { state } : {}) });
  let n = 0;
  queryClient.getMutationCache().subscribe((e) => { if (e.type === 'added') n += 1; });
  return () => n;
}
/** Enter held down on what has the focus; `first` false: it is already down. */
async function hold(first: boolean): Promise<void> {
  for (let i = 0; i < 20; i++) {
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Enter', code: 'Enter', repeat: !first || i > 0 });
    await rest(10);
  }
}
const letGo = async () => {
  fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Enter', code: 'Enter' });
  await rest(100);
};
const checkout = async (): Promise<HTMLElement> => {
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
  return dialog;
};
const ticked = async (): Promise<HTMLElement> => {
  const dialog = await checkout();
  await userEvent.click(within(dialog).getByRole('checkbox', { name: /^I understand/ }));
  within(dialog).getByRole('button', { name: /^Buy Plus for / }).focus();
  return dialog;
};

describe('Enter on a plan\'s own button', () => {
  it('a second Enter, and a held one, do nothing in the checkout that opened', async () => {
    const sends = await open('/billing');
    // The one on the plan's card: the head of its column in Compare plans holds the same button again.
    within(await screen.findByRole('group', { name: 'Plus' }, { timeout: 20000 })).getByRole('button', { name: 'Choose Plus' }).focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard('{Enter}');
    const dialog = await checkout();
    expect(dialog.contains(document.activeElement)).toBe(true);
    await hold(false);
    await letGo();
    expect(sends()).toBe(0);
    const still = await checkout();
    expect(within(still).getByRole('checkbox', { name: /^I understand/ })).not.toBeChecked();
    expect(still.contains(document.activeElement)).toBe(true);
  }, 60_000);
});

describe('Enter on Buy', () => {
  it('three times in one moment, nothing drawn between them: one payment', async () => {
    const sends = await open(BUY);
    await ticked();
    const buy = document.activeElement!;
    // One act: only the checkout's own memory of the first press can stop the others.
    act(() => {
      for (let i = 0; i < 3; i++) {
        fireEvent.keyDown(buy, { key: 'Enter', code: 'Enter' });
        fireEvent.keyUp(buy, { key: 'Enter', code: 'Enter' });
      }
    });
    await screen.findByText(/^Charged \$10\.00/, undefined, { timeout: 20000 });
    await rest(300);
    expect(sends()).toBe(1);
  }, 60_000);

  it('pressed twice at once: one payment', async () => {
    const sends = await open(BUY);
    await ticked();
    await userEvent.keyboard('{Enter}{Enter}');
    await screen.findByText(/^Charged \$10\.00/, undefined, { timeout: 20000 });
    await rest(300);
    expect(sends()).toBe(1);
  }, 60_000);

  it('held down until long after the receipt: one payment, and the receipt stays', async () => {
    const sends = await open(BUY);
    await ticked();
    await hold(true);
    await letGo();
    await screen.findByText(/^Charged \$10\.00/, undefined, { timeout: 20000 });
    await hold(false);
    await letGo();
    expect(sends()).toBe(1);
    expect(screen.getByText(/^Charged \$10\.00/)).toBeInTheDocument();
  }, 60_000);

  it('no answer came: a held Enter neither checks nor sends again', async () => {
    const sends = await open(BUY, 'send-unknown');
    const dialog = await ticked();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Check again' })).toBeInTheDocument(), { timeout: 20000 });
    await hold(false);
    await letGo();
    expect(sends()).toBe(1);
    expect(within(dialog).queryByRole('button', { name: 'Send the same request again' })).toBeNull();
  }, 60_000);
});
