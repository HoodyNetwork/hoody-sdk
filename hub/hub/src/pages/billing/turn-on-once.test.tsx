// Vitest: "Turn on" may charge at once, so two quick presses give one request, whatever becomes of the first answer.
// Drawn: the page's own lock is judged alone (the hook sends all it is asked). Two in the very same moment are the core's to
// refuse: turn-on-once.live.test.tsx.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { pressRenew, renewable, renewOf } from './yourServers.testing';

const seen = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('./data', async (orig) => {
  const a = await orig<typeof import('./data')>();
  return {
    ...a,
    useAutoRenew: () => ({
      running: false, pending: false, run: seen.run, readBack: async () => false, readBackRow: async () => false, rowHeld: () => false,
      heldIds: [], heldAll: false, settle: vi.fn(), discard: vi.fn(), holds: async () => [], dismissHeld: async () => false,
    }),
  };
});
beforeEach(() => { seen.run.mockReset(); });

/** A server whose auto-renew is off, with the question open. */
async function ask(): Promise<{ name: string; button: HTMLElement }> {
  await renderPage(page, { path: '/billing?view=wallet' });
  for (const name of await renewable()) {
    const now = await renewOf(name);
    if (now.isOn !== false || now.locked) continue;
    await pressRenew(name);
    return { name, button: within(await screen.findByRole('alertdialog')).getByRole('button', { name: /^Turn on/ }) };
  }
  throw new Error('no server with auto-renew off');
}

describe('turning auto-renew on, pressed twice', { timeout: 60_000 }, () => {
  it.each([
    ['slow', () => new Promise(() => undefined)],
    ['lost', async () => ({ outcome: 'pending' })],
  ])('the first answer is %s: one request, and the switch stays locked', async (_what, answer) => {
    seen.run.mockImplementation(answer);
    const { name, button } = await ask();
    // The same button both times, with no wait between: it may still be there while the question goes away.
    act(() => button.click());
    act(() => button.click());
    await waitFor(() => expect(seen.run).toHaveBeenCalled());
    expect(seen.run).toHaveBeenCalledTimes(1);
    expect(seen.run.mock.calls[0]![0]).toMatchObject({ auto_renew: true });
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect((await renewOf(name)).locked).toBe(true);
    expect(seen.run).toHaveBeenCalledTimes(1);
  });

  it('a double click by hand: one request', async () => {
    seen.run.mockImplementation(() => new Promise(() => undefined));
    const { button } = await ask();
    await userEvent.dblClick(button);
    expect(seen.run).toHaveBeenCalledTimes(1);
  });
});
