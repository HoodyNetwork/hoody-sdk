// A list that answers late: after the API confirmed a Stop, Start, Resume or Restart, or a switch, no place shows the old state again.
// The row and the computer's page keep "Stopping" until the list shows it; at the time limit they say "Still stopping" with Check again.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LIFECYCLE, SETTLE, answers, computerLifecycleRoute, containersRoute, goneFrom, isGone, noteSending, reply, resetSettling, settle, settleGone, settleLifecycle, settledBy, settlingOf, useSettling, type FixtureRule } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressIn } from './cards.testing';
import { computers } from './fixtures';
import page from './page';
import { useWaking } from './parts/ops';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 15_000 };
const gaps = SETTLE.gaps;
const atlas = computers.find((c) => c.name === 'atlas')!;
let shown = 'running';
let reads = 0;
const rules: FixtureRule[] = [
  reply(computerLifecycleRoute, () => answers.ok({ data: {} })),
  reply(containersRoute, () => { reads++; return answers.ok({ data: { computers: computers.map((c) => (c.id === atlas.id ? { ...c, status: shown } : c)) } }); }, { when: (r) => r.query.include_expired !== 'true' }),
];
beforeEach(() => { shown = 'running'; reads = 0; resetSettling(); });
afterEach(() => { SETTLE.gaps = gaps; resetSettling(); });

const row = async () => {
  const link = await screen.findByRole('link', { name: 'atlas' }, WAIT);
  return link.closest('[data-row-id]') as HTMLElement;
};
const stop = async (from: HTMLElement) => {
  await userEvent.click(within(from).getByRole('button', { name: /actions|more/i }));
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.stop'] }));
  await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['menu.stop'] }));
};

describe('a confirmed change the list shows late', () => {
  it.each([
    ['stop', 'running', 'stopped'], ['start', 'stopped', 'running'], ['resume', 'paused', 'running'], ['restart', 'failed', 'running'],
  ] as const)('%s: holds until a list shows it, in every list that is older', (op, was, to) => {
    const c = { id: 'a'.repeat(24), status: was };
    settleLifecycle(c, op);
    settledBy([c], Date.now() + 1);
    expect(settlingOf(c, LIFECYCLE, Date.now() + 1)?.value).toBe(op);
    const at = Date.now() + 5;
    settledBy([{ ...c, status: to }], at);
    expect(settlingOf({ ...c, status: to }, LIFECYCLE, at)).toBeNull();
    // The menu's own copy, read before, still shows the old state; a later one that shows it again is a new change.
    expect(settlingOf(c, LIFECYCLE, at - 4)?.value).toBe(op);
    expect(settlingOf(c, LIFECYCLE, at + 1)).toBeNull();
  });

  it('a start that failed in the end is not "Starting" for ever', () => {
    const c = { id: 'a'.repeat(24), status: 'stopped' };
    settleLifecycle(c, 'start');
    expect(settlingOf({ ...c, status: 'starting' }, LIFECYCLE)?.value).toBe('start');
    expect(settlingOf({ ...c, status: 'failed' }, LIFECYCLE)).toBeNull();
  });

  it('a refused change leaves nothing behind, and a confirmed one takes the place of the sending', () => {
    const c = { id: 'a'.repeat(24), autostart: false } as { id: string };
    const refused = noteSending(c.id, 'autostart', true);
    expect(settlingOf(c, 'autostart')?.value).toBe(true);
    refused();
    expect(settlingOf(c, 'autostart')).toBeNull();
    const answered = noteSending(c.id, 'autostart', true);
    settle(c.id, 'autostart', true, (r) => (r as { autostart?: boolean }).autostart === true);
    answered();
    expect(settlingOf(c, 'autostart')?.value).toBe(true);
  });

  it('Start on Home and Files waits until a list shows it, and comes back after a refusal', () => {
    const row = { id: 'b'.repeat(24), status: 'stopped' };
    const hook = renderHook(() => useWaking(row));
    let answered!: (done: boolean) => void;
    act(() => { answered = hook.result.current.sending('start'); });
    expect(hook.result.current.waits).toBe(true);
    act(() => answered(false));
    expect(hook.result.current.waits).toBe(false);
    act(() => { answered = hook.result.current.sending('start'); });
    act(() => answered(true));
    expect(hook.result.current.waits).toBe(true);
    act(() => settledBy([{ ...row, status: 'running' }], Date.now() + 1));
    expect(hook.result.current.waits).toBe(false);
  });

  it('says so at the time limit', async () => {
    SETTLE.gaps = [10];
    const c = { id: 'a'.repeat(24), status: 'running' };
    const hook = renderHook(() => { useSettling(); return settlingOf(c, LIFECYCLE)?.late; });
    act(() => settleLifecycle(c, 'stop'));
    expect(hook.result.current).toBe(false);
    await waitFor(() => expect(hook.result.current).toBe(true));
  });
});

describe('a deleted computer', () => {
  const c = { id: 'c'.repeat(24), status: 'stopped' }, other = { id: 'd'.repeat(24), status: 'running' };

  it('is left out of every list for good once one list is without it', async () => {
    SETTLE.gaps = [30];
    expect(isGone(c)).toBe(false);
    settleGone(c.id);
    expect(isGone(c)).toBe(true);
    expect(isGone(other)).toBe(false);
    goneFrom([other], Date.now() + 5);
    await new Promise((r) => setTimeout(r, 200));
    expect(isGone(c)).toBe(true);
  });

  it('that every list still has at the time limit is shown again', async () => {
    SETTLE.gaps = [30];
    settleGone(c.id);
    goneFrom([c, other], Date.now() + 1);
    expect(isGone(c)).toBe(true);
    await waitFor(() => expect(isGone(c)).toBe(false), WAIT);
  });

  it('goes from the page at once although the list still has it', async () => {
    await renderPage(page, { path: '/computers', rules: [reply(routes.remove, () => answers.ok({ data: {} })), ...rules] });
    await row();
    await pressIn('atlas', strings['menu.delete']);
    const asks = await screen.findByRole('alertdialog');
    await userEvent.type(within(asks).getByRole('textbox'), 'atlas');
    const before = reads;
    await userEvent.click(within(asks).getByRole('button', { name: strings['delete.go'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
    await waitFor(() => expect(reads).toBeGreaterThan(before), WAIT);
    expect(document.querySelector(`[data-row-id^="atlas"], [data-row-id="${atlas.id}"]`)).toBeNull();
    expect(screen.getAllByRole('link', { name: 'granite' }).length).toBeGreaterThan(0);
  }, 40_000);
});

describe('Computers, with a late list', () => {
  it('the row says Stopping, never Running again, then Still stopping with Check again, then Stopped', async () => {
    SETTLE.gaps = [150, 150];
    await renderPage(page, { path: '/computers', rules });
    const card = await row();
    expect(card).toHaveTextContent('Running');
    await stop(card);
    await waitFor(() => expect(card).toHaveTextContent(strings['op.busy.stop']), WAIT);
    const words: string[] = [];
    const watch = new MutationObserver(() => words.push(card.textContent ?? ''));
    watch.observe(card, { subtree: true, childList: true, characterData: true });
    const before = reads;
    await waitFor(() => expect(card).toHaveTextContent(strings['op.late.stop']), WAIT);
    expect(reads).toBeGreaterThan(before);
    shown = 'stopped';
    await userEvent.click(within(card).getByRole('button', { name: /^Check again/ }));
    await waitFor(() => expect(card).toHaveTextContent('Stopped'), WAIT);
    watch.disconnect();
    expect(words.filter((w) => w.includes('Running'))).toEqual([]);
  }, 40_000);

  it("the computer's page keeps it too", async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', rules });
    await screen.findAllByText('Running', undefined, WAIT);
    await userEvent.click((await screen.findAllByRole('button', { name: strings['menu.actions'].replace('{{name}}', 'atlas') }))[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.stop'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: strings['menu.stop'] }));
    await screen.findAllByText(strings['op.busy.stop'], undefined, WAIT);
    const before = reads;
    await waitFor(() => expect(reads).toBeGreaterThan(before), WAIT);
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByText('Running')).toBeNull();
    expect(screen.getAllByText(strings['op.busy.stop']).length).toBeGreaterThan(0);
  }, 40_000);
});
