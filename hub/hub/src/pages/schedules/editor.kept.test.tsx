// The Edit schedule drawer while the list changes under it. The page reads again every 30 seconds: a schedule somebody
// deleted, one read the cron program did not answer, or a computer that stopped never takes the drawer away with what was
// typed. Where it can't be saved any more the drawer says why, and Save is off.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shell from '@shell/strings.en.json';
import type * as Data from './data';
import defaultFixtures from './fixtures';
import type { RawSchedules } from './logic';
import page from './page';
import { interpolate } from '@kit';
import strings from './strings.en.json';

import { box, fillCommand, newWindow } from './testNew';

const stopped = interpolate(strings['st.title.stopped'], { name: 'atlas' });

const raw = (defaultFixtures.states.many!.schedules as { data: RawSchedules }).data;
const S = vi.hoisted(() => ({ data: null as unknown, status: 'running', lifecycle: undefined as string | undefined, ver: 0, listeners: new Set<() => void>() }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const { useSyncExternalStore } = await import('react');
  const useVer = () => useSyncExternalStore((l: () => void) => { S.listeners.add(l); return () => { S.listeners.delete(l); }; }, () => S.ver);
  return {
    ...real,
    // The page's own reads, answering what the test says the next one brought.
    useSchedules: () => {
      useVer();
      const data = S.data as RawSchedules;
      return { data, isPending: false, error: null, refetch: async () => ({ data }) };
    },
    useComputer: () => {
      useVer();
      return { data: { name: 'atlas', status: S.status, ...(S.lifecycle ? { lifecycle: S.lifecycle } : {}) } };
    },
  };
});
const change = (next: { data?: RawSchedules; status?: string; lifecycle?: string }) => act(() => { Object.assign(S, next); S.ver += 1; for (const l of S.listeners) l(); });
const without = (cron: Partial<RawSchedules['cron']>): RawSchedules => ({ ...raw, cron: { ...raw.cron, ...cron } });
beforeEach(() => { S.data = raw; S.status = 'running'; S.lifecycle = undefined; });

const CMD = 'restic backup /home /srv --exclude node_modules';
const typedIn = async (path: string) => {
  await renderPage(page, { path });
  const d = await screen.findByRole('dialog', undefined, { timeout: 8000 });
  if (path.endsWith('new')) await fillCommand(CMD);
  else await userEvent.type(within(d).getByRole('textbox', { name: new RegExp(`^${strings['e.cmd']}`) }), CMD);
};
const drawer = () => within(screen.getByRole('dialog'));
/** The command's field, in the Edit drawer and in the New window. */
const field = () => drawer().getByRole('textbox', { name: new RegExp(`^(${strings['e.cmd']}|${strings['nw.cmd'].replace('?', '\\?')})`) });
const off = (key: 'ed.save' | 'ed.create') => { const b = drawer().getByRole('button', { name: strings[key] }); return b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true'; };
const EDIT = '/schedules?edit=cron%3Auser%2Fa1';

describe('the schedule drawer keeps what was typed', () => {
  it('somebody deleted the schedule: the text stays, the drawer says it is no longer listed, Save is off', async () => {
    await typedIn(EDIT);
    change({ data: without({ items: raw.cron.items.filter((e) => e.id !== 'a1') }) });
    expect(field()).toHaveValue(CMD);
    expect(drawer().getByText(strings['detail.notFound'])).toBeInTheDocument();
    expect(drawer().getByRole('button', { name: strings['ed.save'] })).toBeDisabled();
  });

  it('one read the cron program did not answer: the text stays and nothing is said to be deleted; the next read changes nothing', async () => {
    await typedIn(EDIT);
    change({ data: without({ state: 'failed', complete: false, items: [], hand: [] } as Partial<RawSchedules['cron']>) });
    expect(field()).toHaveValue(CMD);
    expect(drawer().queryByText(strings['detail.notFound'])).toBeNull();
    change({ data: raw });
    expect(field()).toHaveValue(CMD);
    await waitFor(() => expect(drawer().getByRole('button', { name: strings['ed.save'] })).toBeEnabled());
  });

  it.each([['an edit', EDIT, 'ed.save'], ['a new schedule', '/schedules?edit=new', 'ed.create']] as const)('the computer stops while %s is typed: the text stays, the drawer says why it can\'t be saved; running again, it can', async (_n, path, button) => {
    await typedIn(path);
    change({ status: 'stopped' });
    expect(field()).toHaveValue(CMD);
    expect(drawer().getByText(stopped)).toBeInTheDocument();
    expect(off(button)).toBe(true);
    change({ status: 'running' });
    expect(field()).toHaveValue(CMD);
    expect(drawer().queryByText(stopped)).toBeNull();
    await waitFor(() => expect(off(button)).toBe(false));
  });

  it('the computer stops before the page\'s first read has answered: a new schedule stays as typed; closed, the page says that it is stopped', async () => {
    S.data = undefined;
    await typedIn('/schedules?edit=new');
    change({ status: 'stopped' });
    expect(field()).toHaveValue(CMD);
    expect(drawer().getByText(stopped)).toBeInTheDocument();
    change({ status: 'running' });
    change({ data: raw });
    expect(field()).toHaveValue(CMD);
  });

  it('a link to New schedule on a stopped computer whose list was never read opens no drawer', async () => {
    S.data = undefined;
    S.status = 'stopped';
    await renderPage(page, { path: '/schedules?edit=new' });
    // The shared card names the computer; the page adds only what that means for its schedules.
    expect(await screen.findByText(shell['cr.off.title'].replace('{{name}}', 'atlas'), undefined, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByText(strings['st.stoppedWeb'])).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  // The page's `status` is "stopped" for every computer that is not running; how it really stands is its `lifecycle`.
  it.each([
    ['starting', 'cr.starting.title'], ['paused', 'cr.paused.title'], ['failed', 'cr.failed.title'], ['expired', 'cr.expired.title'],
    ['gone', 'cr.gone.title'], ['reinstalled', 'cr.reinstalled.title'], ['attention', 'cr.attention.title'],
  ] as const)('the computer is %s while an edit is typed: Save is off, and the drawer says that in the words every page has', async (lifecycle, words) => {
    await typedIn(EDIT);
    change({ status: 'stopped', lifecycle });
    expect(field()).toHaveValue(CMD);
    expect(drawer().getByText(shell[words].replace('{{name}}', 'atlas'))).toBeInTheDocument();
    expect(drawer().queryByText(stopped)).toBeNull();
    expect(drawer().getByRole('button', { name: strings['ed.save'] })).toBeDisabled();
  });

  // Named like one of the agent's timers meanwhile (in the agent, or by hand): still listed, but not the page's to edit.
  it('the schedule is the agent\'s timer now: the text stays, and the drawer never says it is no longer listed', async () => {
    await typedIn(EDIT);
    change({ data: without({ items: raw.cron.items.map((e) => (e.id === 'a1' ? { ...e, name: 'hoody-timer-nightly' } : e)) }) });
    expect(field()).toHaveValue(CMD);
    expect(drawer().getByText(strings['st.noEdit'])).toBeInTheDocument();
    expect(drawer().queryByText(strings['detail.notFound'])).toBeNull();
    expect(drawer().getByRole('button', { name: strings['ed.save'] })).toBeDisabled();
  });

  it('New schedule says it before anything is written too, and no longer once the computer runs again', async () => {
    await renderPage(page, { path: '/schedules?edit=new' });
    const words = box(await newWindow(), 'ai');
    await userEvent.click(words);
    change({ status: 'stopped' });
    expect(drawer().getByText(stopped)).toBeInTheDocument();
    // The line comes in beside the box, not in its place: the person goes on typing where they were.
    expect(document.activeElement).toBe(words);
    change({ status: 'running' });
    expect(drawer().queryByText(stopped)).toBeNull();
  });

  it('a link to a schedule that is not listed opens no drawer', async () => {
    S.data = without({ items: raw.cron.items.filter((e) => e.id !== 'a1') });
    await renderPage(page, { path: EDIT });
    await screen.findByRole('heading', { level: 1 }, { timeout: 8000 });
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
