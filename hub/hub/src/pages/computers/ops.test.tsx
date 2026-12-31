// A lifecycle press whose answer is unknown stays "pending" across a remount (core's lock, not hook state):
// the row still says so in a fresh mount and offers no second Start.
import { describe, expect, it, vi } from 'vitest';
import type * as RecentPages from '@shell/recentPages';
import { act, renderPage, waitFor, screen, userEvent, within } from '@app/testing';
import { cardOf } from './cards.testing';
import page from './page';
import strings from './strings.en.json';

const recent = vi.hoisted(() => ({ max: 3 }));
vi.mock('@shell/recentPages', async (orig) => {
  const real = await orig<typeof RecentPages>();
  return { ...real, get RECENT_MAX() { return recent.max; } };
});
/** A computer stands on the page shown, not on one that rests behind it. */
const inSight = () => [...document.querySelectorAll('[data-row-id]')].some((x) => !x.closest('[data-hub-page-hidden]'));

describe('lifecycle held state survives a remount', () => {
  // Left, the page stays loaded among the last visited (3), or unloads (0): then core's registry alone knows of the press.
  it.each([{ max: 3, back: 'as it was left' }, { max: 0, back: 'in a fresh mount' }])('a pending Start shows pending on the page that comes back $back, and cannot be pressed again', async ({ max }) => {
    recent.max = max;
    const first = await renderPage(page, { state: 'pendingOps' });
    // The card's own Start is named with its computer: "Start cedar".
    const start = `${strings['menu.start']} cedar`;
    await userEvent.click(within(await cardOf('cedar')).getByRole('button', { name: start }));
    expect(await within(await cardOf('cedar')).findByText(strings['op.pill.pending'])).toBeInTheDocument();
    const row = document.querySelector('[data-row-id]');
    expect(row).not.toBeNull();
    // Leave the page and come back through the same router.
    await act(async () => { await first.router.navigate({ to: '/__elsewhere' as never }); });
    await waitFor(() => expect(inSight()).toBe(false));
    expect(row!.isConnected).toBe(max > 0);
    await act(async () => { await first.router.navigate({ to: page.path as never }); });
    await waitFor(() => expect(inSight()).toBe(true));
    expect(row!.isConnected).toBe(max > 0);
    expect(await within(await cardOf('cedar')).findByText(strings['op.pill.pending'])).toBeInTheDocument();
    expect(within(await cardOf('cedar')).queryByRole('button', { name: new RegExp(`^${strings['menu.start']}`) })).toBeNull();
  }, 40000);

  it('Dismiss frees the held press in core, after a warning', async () => {
    await renderPage(page, { state: 'pendingOps', path: '/computers?sel=cedar.00c3' });
    const start = async () => (await screen.findAllByRole('button', { name: strings['menu.start'] }, { timeout: 8000 }))[0]!;
    await userEvent.click(await start());
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismiss'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    // Gone for good: core's lock is released, so the held band does not come back from it.
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['held.dismiss'] })).toBeNull());
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(screen.queryByRole('button', { name: strings['held.dismiss'] })).toBeNull();
  });
});
