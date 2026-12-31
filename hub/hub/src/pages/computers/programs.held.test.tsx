// A press that may have gone through, on a computer's Programs & addresses, told apart by who sent it (core's shared program
// lock): one this page sent stays its own after a remount (core answers READ_BACK_FIRST: Check again and the warned Dismiss);
// one the page Programs sent (HELD_BY_OTHER) is read-only here and leads to that page.
import { chooseComputer, defineMutation, fixtureWorld, programLock, programOp, programRoutes, rememberedComputerId } from '@core';
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { subjectOf, targetOf } from './data';
import page from './page';
import { PLACE, placeRow, SLOW, unfoldedRow } from './place.testing';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });

const press = (row: HTMLElement, label: string) => within(row).queryByRole('button', { name: `${label}: web` });
// The row is drawn again on every change: read it afresh each time. The state is a short word; the full sentence is its tip.
const pill = async () => within(await placeRow('web')).findByRole('button', { name: strings['op.pill.pending'] }, SLOW);
async function shows(text: string) {
  const word = await pill();
  await userEvent.click(word);
  expect(word).toHaveAccessibleDescription(text);
  await userEvent.keyboard('{Escape}');
  expect(word).not.toHaveAccessibleDescription(text);
}
const noPill = () => waitFor(async () => expect(within(await placeRow('web')).queryByRole('button', { name: strings['op.pill.pending'] })).toBeNull(), SLOW);
/** Every press that would change the program waits. */
const allWait = (row: HTMLElement) => {
  for (const k of ['prog.start', 'prog.stop', 'prog.restart'] as const) {
    const b = press(row, strings[k]);
    if (b) expect(b, k).toHaveAttribute('aria-disabled', 'true');
  }
};
/** The same stop, sent by the page Programs. */
const sentByPrograms = () => {
  const op = programOp({ id: '1', act: 'stop', port: null, range: false });
  return defineMutation<{ id: string }>(programRoutes.stop, {
    input: () => ({ target: targetOf(subjectOf(fixtureWorld.current)), params: { id: '1' }, body: op.body }),
    lock: programLock.stop,
    lockKey: () => op.identity,
    page: 'programs',
  });
};

describe('computers: a held program press, by its sender', () => {
  it('this page\'s own press after a remount keeps Check again and the warned Dismiss', async () => {
    const first = await renderPage(page, { state: 'pendingPrograms', path: PLACE });
    await userEvent.click(press(await unfoldedRow('web'), strings['prog.stop'])!);
    await shows(strings['op.pending']);
    // Leave and come back: the page's own state is gone, core's hold stays.
    await act(async () => { await first.router.navigate({ to: '/__elsewhere' as never }); });
    await waitFor(() => expect(screen.queryByRole('button', { name: 'web' })).toBeNull());
    await act(async () => { await first.router.navigate({ to: page.path as never, search: { sel: 'atlas.00a1', tab: 'programs' } as never }); });
    // Shown from core on mount, before any press; every other action of the program waits too.
    await shows(strings['op.pending']);
    const row = await unfoldedRow('web');
    expect(press(row, strings['outcome.check'])).toBeInTheDocument();
    allWait(row);
    await userEvent.click(press(row, strings['held.dismiss'])!);
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    await noPill();
  });

  it('a press the page Programs sent is read-only here: no Check again, no Dismiss', async () => {
    await renderPage(page, { state: 'pendingPrograms', path: PLACE });
    await placeRow('web');
    const programs = sentByPrograms();
    let hold = '';
    await act(async () => { const res = await programs.run({ id: '1' }); expect(res.outcome).toBe('pending'); hold = res.hold ?? ''; });
    expect(hold).not.toBe('');
    await shows(strings['op.pendingElsewhere']);
    const row = await unfoldedRow('web');
    expect(press(row, strings['outcome.check'])).toBeNull();
    expect(press(row, strings['held.dismiss'])).toBeNull();
    allWait(row);
    // The page Programs frees it: the row clears here.
    await act(async () => { expect(await programs.dismiss({ id: '1' }, hold)).toBe(true); });
    await noPill();
  });

  it('Check on Programs makes the held computer current first, so that page shows it', async () => {
    await renderPage(page, { state: 'pendingPrograms', path: PLACE });
    await placeRow('web');
    const atlas = fixtureWorld.current;
    await act(async () => { expect((await sentByPrograms().run({ id: '1' })).outcome).toBe('pending'); });
    await shows(strings['op.pendingElsewhere']);
    // Another computer is current; the hold is on atlas, the one shown here.
    await act(async () => { chooseComputer(fixtureWorld.computers.find((c) => c.name === 'cedar')!); });
    expect(rememberedComputerId()).not.toBe(atlas.id);
    await userEvent.click(press(await placeRow('web'), strings['op.checkOnPrograms'])!);
    expect(rememberedComputerId()).toBe(atlas.id);
  });
});
