// The Overview of a running computer: its desktop, what runs on it, a command or a question, where it runs. A new version is a row
// of the computer's menu and a line in Settings; the Overview only says how a pressed restart goes on.
import { describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { formatTime, interpolate, shotRoutes } from '@kit';
import { answers, lifecycleLock, sendingChanges, computerStatsRoute, computerLifecycleRoute, knownVersion, reply, resetRestarts, versionRoute, RESTART_ENDS_MS, RESTART_OFF_MS } from '@core';
import { computers } from './fixtures';
import page from './page';
import own from './parts/inside/overview/strings.en.json';
import strings from './strings.en.json';

const ATLAS = { name: 'atlas' };
const ATLAS_ID = computers.find((c) => c.name === 'atlas')!.id;
const DESKTOP = { name: interpolate(own['desk.of'], ATLAS) };
const OVERVIEW = '/computers?sel=atlas.00a1';
const SETTINGS = `${OVERVIEW}&tab=settings`;
const NEWEST = '20261228-124500';
const STARTED = '2024-12-24T22:20:00Z';
const LINE = 'Restart atlas to update it';
/** A busy test machine draws the page later than the usual second. */
const BUSY = { timeout: 15_000 };
const agentUp = answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] });

const after = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
const head = () => within(screen.getByRole('heading', { level: 1, name: 'atlas' }).closest('header') as HTMLElement);
const openMenu = async () => userEvent.click(head().getByRole('button', { name: interpolate(strings['menu.actions'], ATLAS) }));
const terminal = () => head().getByRole('button', { name: new RegExp(`^${strings['menu.openTerminal']}`) });
const stats = (restarted: () => boolean) => reply(computerStatsRoute, () => answers.ok({ data: {
  hoody_programs: { running_version: restarted() ? NEWEST : '20261224-101112', available_version: NEWEST, update_ready: !restarted() },
  started_at: STARTED, started_at_exact: true,
} }));

describe('computers: Overview layout', () => {
  it('shows the field to ask an agent, the desktop, what runs on it and where it runs, in that order', async () => {
    await renderPage(page, { path: OVERVIEW });
    const desktop = await screen.findByRole('figure', DESKTOP, { timeout: 8000 });
    const order = [
      screen.getByRole('heading', { name: interpolate(own['ask.title'], ATLAS) }),
      desktop,
      screen.getByRole('heading', { name: interpolate(own['now.title'], ATLAS) }),
      screen.getByRole('region', { name: own['where.title'] }),
    ];
    order.slice(1).forEach((el, i) => expect(after(order[i] as Element, el)).toBe(true));
    expect(within(order[3] as HTMLElement).getByText('200 GB', { exact: false })).toBeInTheDocument();
  }, 40000);

  it('the desktop loads nothing until it is pressed, then stands there live, and goes again when it is paused', async () => {
    await renderPage(page, { path: OVERVIEW });
    const desktop = await screen.findByRole('figure', DESKTOP, { timeout: 8000 });
    const show = await within(desktop).findByRole('button', { name: 'Show desktop' }, { timeout: 8000 });
    expect(desktop.querySelector('iframe')).toBeNull();
    await userEvent.click(show);
    await waitFor(() => expect(desktop.querySelector('iframe')).not.toBeNull(), { timeout: 8000 });
    expect(desktop.querySelector('iframe')!.getAttribute('src')).toMatch(/-desktop-1\./);
    await userEvent.click(within(desktop).getByRole('button', { name: 'Pause' }));
    expect(desktop.querySelector('iframe')).toBeNull();
    expect(within(desktop).getByRole('button', { name: 'Show desktop' })).toHaveFocus();
  }, 40000);
});

it('nobody asks the computer for a picture of its screen while the Overview only stands there', async () => {
  let pictures = 0;
  try {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderPage(page, { path: OVERVIEW, rules: [reply(shotRoutes.capture, () => { pictures++; return answers.refused(503, 'BUSY'); })] });
    const desktop = await screen.findByRole('figure', DESKTOP, { timeout: 8000 });
    await within(desktop).findByRole('button', { name: 'Show desktop' }, { timeout: 8000 });
    await act(async () => { await vi.advanceTimersByTimeAsync(2 * 60_000); });
    expect(pictures).toBe(0);
  } finally { vi.useRealTimers(); }
}, 60000);

it('a new version is a band under the head on every tab and the first row of the menu; both ask before anything is sent', async () => {
  let sent = 0;
  await renderPage(page, { path: OVERVIEW, rules: [reply(computerLifecycleRoute, () => { sent++; return answers.ok({ data: {} }); })] });
  await screen.findByRole('figure', DESKTOP, { timeout: 8000 });
  // Known before the menu opens: a row that comes to an open menu joins at its end (kit Menu.still.ts).
  await waitFor(() => expect(knownVersion(ATLAS_ID)?.programs?.ready).toBe(true), { timeout: 8000 });
  await openMenu();
  const row =await screen.findByRole('menuitem', { name: new RegExp(`^${own['version.row']}`) });
  expect(screen.getAllByRole('menuitem')[0]).toBe(row);
  await userEvent.keyboard('{Escape}');
  expect(screen.getByText(LINE)).toBeVisible();
  await userEvent.click(screen.getByRole('tab', { name: strings['place.settings'] }));
  // Once on the page: Settings has no line of its own.
  expect(await screen.findAllByText(LINE)).toHaveLength(1);
  expect(screen.queryByText(/New version ready/)).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'Restart atlas' }));
  const dialog = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
  expect(dialog).toHaveTextContent(/unsaved work is lost/);
  await userEvent.click(within(dialog).getByRole('button', { name: 'Not now' }));
  await userEvent.click(screen.getByRole('button', { name: 'Later' }));
  expect(screen.queryByText(LINE)).toBeNull();
  // Put away: the menu still says it, and its row asks the same question.
  await openMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${own['version.row']}`) }));
  expect(await screen.findByRole('alertdialog', { name: 'Restart atlas?' })).toBeVisible();
  expect(screen.queryByText(LINE)).toBeNull();
  expect(sent).toBe(0);
}, 40000);

it('while a restart goes on the head says Restarting, its terminal is off, and the focus is on the title', async () => {
  try {
    await renderPage(page, { path: SETTINGS, rules: [reply(computerLifecycleRoute, answers.ok({ data: {} }))] });
    const restart = await screen.findByRole('button', { name: 'Restart atlas' }, { timeout: 8000 });
    const title = screen.getByRole('heading', { level: 1, name: 'atlas' });
    // The focus goes only to a title that is drawn; here nothing has a box.
    vi.spyOn(title, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);
    await userEvent.click(restart);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Restart' }));
    expect(await screen.findByText(interpolate(strings['ov.opensSoon'], ATLAS))).toBeVisible();
    // Nothing on it opens for these seconds, so no press leads to an error page.
    expect(terminal()).toHaveAttribute('aria-disabled', 'true');
    expect(terminal()).toHaveAccessibleDescription('Restarting');
    expect(head().getByText('Restarting', { ignore: '[hidden]' })).toBeVisible();
    expect(head().queryByText('Running')).toBeNull();
    await waitFor(() => expect(title).toHaveFocus());
  } finally {
    vi.restoreAllMocks();
    await waitFor(() => expect(sendingChanges(lifecycleLock.lock)).toHaveLength(0));
    act(() => resetRestarts());
  }
}, 40000);

it('a restart from the menu: the Overview says how it goes on, Settings that it is up to date once fresh stats confirm it', async () => {
  let restarted = false;
  let asked = 0;
  await renderPage(page, { path: SETTINGS, rules: [
    reply(computerLifecycleRoute, () => { restarted = true; return answers.ok({ data: {} }); }),
    // Its agent is down for two asks.
    reply(versionRoute, () => (asked++ < 2 ? answers.pending5xx() : agentUp), { when: () => restarted }),
    stats(() => restarted),
  ] });
  await screen.findByText(LINE, undefined, BUSY);
  await openMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.restart'] }, BUSY));
  const ask = await screen.findByRole('alertdialog', undefined, BUSY);
  expect(restarted).toBe(false);
  await userEvent.click(within(ask).getByRole('button', { name: 'Restart' }));
  expect(await screen.findByText(interpolate(strings['ov.opensSoon'], ATLAS))).toBeVisible();
  expect(screen.queryByText(/^Up to date since /)).toBeNull();
  expect(await screen.findByText(`Up to date since ${formatTime(STARTED)}`, undefined, { timeout: 25_000 })).toBeVisible();
  expect(asked).toBeGreaterThan(2);
  expect(screen.queryByText(LINE)).toBeNull();
  expect(terminal()).not.toHaveAttribute('aria-disabled', 'true');
  act(() => resetRestarts());
}, 60000);

it('a computer that never answers: its programs open again after a minute, and after five the Overview says so with a way out', async () => {
  let restarted = false;
  try {
    await renderPage(page, { path: OVERVIEW, rules: [
      reply(computerLifecycleRoute, () => { restarted = true; return answers.ok({ data: {} }); }),
      reply(versionRoute, answers.pending5xx(), { when: () => restarted }),
      stats(() => restarted),
    ] });
    await screen.findByRole('figure', DESKTOP, { timeout: 8000 });
    await openMenu();
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['menu.restart'] }));
    const ask = await screen.findByRole('alertdialog');
    vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    await userEvent.setup({ advanceTimers: (ms) => { vi.advanceTimersByTime(ms); } }).click(within(ask).getByRole('button', { name: 'Restart' }));
    await waitFor(() => expect(terminal()).toHaveAttribute('aria-disabled', 'true'), BUSY);
    await act(async () => { await vi.advanceTimersByTimeAsync(RESTART_OFF_MS); });
    expect(terminal()).not.toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText(interpolate(strings['ov.tryTerminal'], ATLAS))).toBeVisible();
    await act(async () => { await vi.advanceTimersByTimeAsync(RESTART_ENDS_MS - RESTART_OFF_MS); });
    expect(await screen.findByText(interpolate(strings['ov.noAnswer'], ATLAS))).toBeVisible();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeEnabled();
    expect(screen.queryByText(/^Up to date since /)).toBeNull();
  } finally {
    act(() => resetRestarts());
    vi.useRealTimers();
  }
}, 60000);
