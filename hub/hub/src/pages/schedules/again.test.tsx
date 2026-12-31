// Vitest: an action of a schedule that did not happen says which one it was, and Try again presses it once more: Turn off
// at once, Delete through its question. What a second press cannot change is said without it.
// drawn: the way runs from the note through the row's own press and its question to the next note, so no logic test shows it
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type { Can } from './logic';
import { OpNote } from './parts/OpNote';
import { opsStore, type Op } from './parts/ops';
import page from './page';
import type * as Data from './data';

interface Sent { act: string; enabled?: boolean }
const w = vi.hoisted(() => ({ sent: [] as Sent[], answer: { outcome: 'failed' } as { outcome: string; code?: string } }));
vi.mock('./data', async (orig) => ({
  ...(await orig<typeof Data>()),
  useAct: () => async (a: Sent) => {
    w.sent.push({ act: a.act, ...(a.enabled !== undefined ? { enabled: a.enabled } : {}) });
    return w.answer;
  },
}));

beforeEach(() => { w.sent.length = 0; w.answer = { outcome: 'failed' }; opsStore.reset(); });
afterEach(() => opsStore.reset());

const turnOff = async () => userEvent.click((await screen.findAllByRole('switch', { name: 'Pause Nightly backup' }))[0]!);
const note = async (words: string) => (await screen.findAllByText(words))[0]!.closest<HTMLElement>('[data-outcome]')!;

describe('an action that did not happen', () => {
  it('a Turn off that failed is named in the row, and Try again sends it once more', async () => {
    await renderPage(page, { state: 'act-failed', path: '/schedules?view=all' });
    await turnOff();
    await userEvent.click(within(await note("Turn off didn't go through")).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(w.sent).toEqual([{ act: 'pause', enabled: false }, { act: 'pause', enabled: false }]));
    // It works now: nothing is said any more.
    w.answer = { outcome: 'done' };
    await userEvent.click(within(await note("Turn off didn't go through")).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText("Turn off didn't go through")).toBeNull());
    expect(w.sent).toHaveLength(3);
  }, 40_000);

  it('one that was not sent says so', async () => {
    w.answer = { outcome: 'not_sent' };
    await renderPage(page, { state: 'act-refused', path: '/schedules?view=all' });
    await turnOff();
    expect(within(await note("Turn off wasn't sent")).getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  }, 40_000);

  it('a Delete that failed asks again before it is sent once more, also from the open schedule', async () => {
    // The code of a run that cannot start: its sentence is not said under a Delete.
    w.answer = { outcome: 'failed', code: 'disabled' };
    await renderPage(page, { state: 'act-failed', path: '/schedules?sel=cron%3Auser%2Fa3' });
    await userEvent.click((await screen.findAllByRole('button', { name: /More actions/ }))[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: /Delete/ }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Delete/ }));
    const said = await screen.findAllByText("Delete didn't go through");
    const pane = said.map((x) => x.closest<HTMLElement>('[data-outcome]')!).find((x) => within(x).queryByText("That didn't happen. Nothing changed."))!;
    await userEvent.click(within(pane).getByRole('button', { name: 'Try again' }));
    expect(w.sent).toEqual([{ act: 'del' }]);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /Delete/ }));
    await waitFor(() => expect(w.sent).toEqual([{ act: 'del' }, { act: 'del' }]));
  }, 40_000);

  it('no Try again where a second press ends the same way, or another change is still held', async () => {
    await renderPage(page, { state: 'act-failed', path: '/schedules?view=all' });
    await turnOff();
    await note("Turn off didn't go through");
    const [key, op] = [...opsStore.snapshot()][0]!;
    act(() => opsStore.set(key, { ...op, code: 'gone' }));
    expect(within(await note("Turn off didn't go through")).queryByRole('button', { name: 'Try again' })).toBeNull();
    act(() => opsStore.set(key, { ...op, status: 'refused', code: 'HELD_BY_OTHER' }));
    expect(within(await note("Turn off wasn't sent")).queryByRole('button', { name: 'Try again' })).toBeNull();
  }, 40_000);

  it('no Try again for what the schedule no longer offers: it ended, or was paused elsewhere', () => {
    const again = () => screen.queryByRole('button', { name: 'Try again' });
    const shown = (act: Op['act'], can: Can, code?: string, compact = true) => (
      <OpNote op={{ act, status: 'failed', enabled: true, ...(code ? { code } : {}) }} can={can} compact={compact} onCheck={() => {}} onDismiss={() => {}} onAgain={() => {}} />
    );
    const { rerender } = render(shown('loop.pause', { pause: true }));
    expect(again()).not.toBeNull();
    rerender(shown('loop.pause', { del: true }));
    expect(again()).toBeNull();
    rerender(shown('run', { pause: true }));
    expect(again()).toBeNull();
    rerender(shown('del', { del: true }));
    expect(again()).not.toBeNull();
    rerender(shown('del', { del: true }, 'changed'));
    expect(again()).toBeNull();
    rerender(shown('del', { del: true }, 'changed', false));
    expect(again()).not.toBeNull();
    // Changed meanwhile: only the open schedule says so, so only there it can be run again.
    rerender(shown('run', { run: true }, 'changed'));
    expect(again()).toBeNull();
    rerender(shown('run', { run: true }, 'changed', false));
    expect(again()).not.toBeNull();
    expect(screen.getByText(/This schedule changed since you opened it/)).toBeInTheDocument();
  });
});
