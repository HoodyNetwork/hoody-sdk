// Vitest: a Reset question is bound to what BOTH reads of the VM say (changes.ts shownByBoth), on the list and on the
// VM's own screen. The VM is paused elsewhere and only one of its two reads has said so yet: the question closes and a
// confirm kept from before sends nothing, whichever read moved first.
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { beforeEach, describe, expect, it } from 'vitest';
// fixtures.ts first: it imports fixtures.power and calls its states(), so it must start the cycle.
import { requestLog } from './fixtures';
import { changeLog, pausePowerRead, resetPowerFixtures } from './fixtures.power';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 10000 };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const settle = (ms = 400) => new Promise((r) => setTimeout(r, ms));
const TITLE = say('power.ask.reset.title', { vm: 'web-1' });
const dialogOf = async () => screen.findByRole('alertdialog', { name: TITLE }, WAIT).catch(() => screen.findByRole('dialog', { name: TITLE }, WAIT));

beforeEach(() => {
  resetPowerFixtures();
  changeLog.length = 0;
  requestLog.length = 0;
});

/** After the question is open: one read says Paused, every read is asked again, and the question must be gone. */
const closesUnsent = async (r: Awaited<ReturnType<typeof renderPage>>, dialog: HTMLElement, read: 'list' | 'own') => {
  const before = requestLog.length;
  pausePowerRead('web-1', read);
  await act(async () => { await r.queryClient.invalidateQueries(); });
  // Both reads answered again (one of them Paused).
  await waitFor(() => {
    const since = requestLog.slice(before);
    expect(since.some((q) => q.route === 'vms')).toBe(true);
    expect(since.some((q) => q.route === 'vm' && q.path.endsWith('/vms/web-1'))).toBe(true);
  }, WAIT);
  await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull(), WAIT);
  // A confirm left over from the closed question sends nothing either.
  await userEvent.click(within(dialog).queryByRole('button', { name: strings['power.reset'] }) ?? document.body);
  await settle();
  expect(changeLog).toEqual([]);
};

describe.each(['list', 'own'] as const)('Reset asked while both reads say Running, then the %s read alone says Paused', (read) => {
  it('the list: the question closes and nothing is sent', async () => {
    const r = await renderPage(page, { state: 'power-ok', path: '/vms?q=web-1' });
    const table = await screen.findByRole('table', { name: say('list.label', { name: 'atlas' }) }, WAIT);
    await within(table).findByText('web-1', undefined, WAIT);
    await userEvent.click(within(table).getByRole('button', { name: 'Row actions' }));
    // Offered once both reads say Running.
    const reset = await screen.findByRole('menuitem', { name: new RegExp(`^${say('power.named.reset', { vm: 'web-1' })}`) }, WAIT);
    await waitFor(() => expect(isOff(reset)).toBe(false), WAIT);
    await userEvent.click(reset);
    await closesUnsent(r, await dialogOf(), read);
  }, 30000);

  it('the VM\'s screen: the question closes and nothing is sent', async () => {
    const r = await renderPage(page, { state: 'power-ok', path: '/vms/web-1' });
    await screen.findByRole('heading', { level: 1, name: 'web-1' }, WAIT);
    await waitFor(async () => expect(isOff(await screen.findByRole('button', { name: strings['power.stop'] }, WAIT))).toBe(false), WAIT);
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(`^${strings['power.reset']}`) }, WAIT));
    await closesUnsent(r, await dialogOf(), read);
  }, 30000);
});

it('the VM\'s screen has a way back to the list, in its head', async () => {
  await renderPage(page, { state: 'power-ok', path: '/vms/web-1' });
  await screen.findByRole('heading', { level: 1, name: 'web-1' }, WAIT);
  await userEvent.click(await screen.findByRole('button', { name: strings['vm.crumb'] }, WAIT));
  expect(await screen.findByRole('table', { name: say('list.label', { name: 'atlas' }) }, WAIT)).toBeInTheDocument();
}, 30000);

it('on a phone too, when it was opened from a link', async () => {
  const real = window.matchMedia;
  window.matchMedia = ((q: string) => ({ ...real.call(window, q), media: q, matches: /width < 768px/.test(q), addEventListener: () => undefined, removeEventListener: () => undefined })) as typeof window.matchMedia;
  try {
    const r = await renderPage(page, { state: 'power-ok', path: '/vms/web-1' });
    await screen.findByRole('heading', { level: 1, name: 'web-1' }, WAIT);
    await userEvent.click(await screen.findByRole('button', { name: new RegExp(strings['vm.crumb']) }, WAIT));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/vms'), WAIT);
  } finally {
    window.matchMedia = real;
  }
}, 30000);

// The VM's screen while its two reads give it different states, with no question open: the list uses
// readsDisagree for "unsure", and the screen must too. Without it the header button and every menu action stay
// enabled with no reason, and a press sends nothing and says nothing.
describe.each([['list', 'power.stop'], ['own', 'power.resume']] as const)('the VM\'s screen while the %s read alone says Paused', (read, primary) => {
  it('every action is off with the still-reading reason, and a press sends nothing', async () => {
    const r = await renderPage(page, { state: 'power-ok', path: '/vms/web-1' });
    await screen.findByRole('heading', { level: 1, name: 'web-1' }, WAIT);
    await waitFor(async () => expect(isOff(await screen.findByRole('button', { name: strings['power.stop'] }, WAIT))).toBe(false), WAIT);
    const before = requestLog.length;
    pausePowerRead('web-1', read);
    await act(async () => { await r.queryClient.invalidateQueries(); });
    await waitFor(() => {
      const since = requestLog.slice(before);
      expect(since.some((q) => q.route === 'vms')).toBe(true);
      expect(since.some((q) => q.route === 'vm' && q.path.endsWith('/vms/web-1'))).toBe(true);
    }, WAIT);
    // The header's action is the one the VM's own read offers, off, with the reason. Resume has the accent, Shut down not.
    await waitFor(() => expect(isOff(screen.getByRole('button', { name: strings[primary] }))).toBe(true), WAIT);
    expect(screen.getByRole('button', { name: strings[primary] })).toHaveAttribute('data-variant', primary === 'power.resume' ? 'primary' : 'secondary');
    expect(screen.getByRole('button', { name: strings[primary] })).toHaveAccessibleDescription(expect.stringContaining(strings['power.why.unread']));
    expect(screen.getAllByText(strings['power.why.unread']).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: strings[primary] }));
    // The menu's actions too (Delete among them when the state offers it).
    await userEvent.click(screen.getByRole('button', { name: 'More actions' }));
    // Copying its name or its id changes nothing, so that one stays on.
    const items = within(await screen.findByRole('menu', undefined, WAIT)).getAllByRole('menuitem').filter((x) => x.textContent !== 'Copy');
    expect(items.length).toBeGreaterThan(0);
    for (const item of items) {
      expect(item.getAttribute('aria-disabled')).toBe('true');
      // Its reason, in the item or in the text that describes it.
      const told = [item, ...(item.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id))].map((el) => el?.textContent ?? '').join(' ');
      expect(told).toContain(strings['power.short.unread']);
      await userEvent.click(item);
    }
    await settle();
    expect(changeLog).toEqual([]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 30000);
});
