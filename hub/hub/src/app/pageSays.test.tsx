// Vitest: a page's header says in one sentence what the page is for (PageHeader `subtitle`), and the sentence stays when the
// page's data arrives. Counts, failures and what is in use now stand in the header's own row under it (`context`).
// Every page of the menu is asked, so a new one is too; a page without the sentence stands in SAYS_IT_ELSEWHERE with why.
// drawn: which row of the head a text lands in, and that it stays once the data is there, shows only on the drawn page
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, waitFor } from '@app/testing';
import type { PageManifest } from '@kit';
import ai from '../pages/ai/page';
import aiStrings from '../pages/ai/strings.en.json';
import bots from '../pages/bots/page';
import botsStrings from '../pages/bots/strings.en.json';
import keys from '../pages/keys/page';
import keysStrings from '../pages/keys/strings.en.json';
import logs from '../pages/logs/page';
import logsStrings from '../pages/logs/strings.en.json';
import mail from '../pages/mail/page';
import mailStrings from '../pages/mail/strings.en.json';
import schedules from '../pages/schedules/page';
import schedulesStrings from '../pages/schedules/strings.en.json';
import programs from '../pages/programs/page';
import scripts from '../pages/scripts/page';
import tunnels from '../pages/tunnels/page';
import vms from '../pages/vms/page';
import shellStrings from '../shell/strings.en.json';
import { discoverPages } from './pages';

const SLOW = { timeout: 20_000 };
afterEach(cleanup);

/** Pages of the menu whose header holds no such sentence, and where a person reads it instead. */
const SAYS_IT_ELSEWHERE: Readonly<Record<string, string>> = {
  board: 'no title: the empty Board says it in its middle, and one with tiles needs none',
  feed: 'draws its own head',
  home: 'greets the person; "What is Hoody?" stands beside the greeting',
  mail: 'the title says it; its other screens have the sentence (below)',
};

const head = () => document.querySelector('h1[data-hub-title]')?.closest('header') ?? null;
const says = () => head()?.querySelector('p')?.textContent ?? '';

/** Runs `check` on a phone or on a computer, as far as the kit's useIsPhone (kit/overlays/shared.ts) can tell. */
async function onScreen(screen: 'phone' | 'computer', check: () => Promise<void>) {
  const own = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: screen === 'phone' && query === '(width < 600px)', media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
  });
  try {
    await check();
  } finally {
    cleanup();
    if (own) Object.defineProperty(window, 'matchMedia', own);
    else delete (window as { matchMedia?: unknown }).matchMedia;
  }
}

/** The page at rest: its header is drawn and nothing is being read any more. Returns the first sentence and the last one. */
async function sentences(page: PageManifest, path: string, computer?: false, state?: string) {
  const { queryClient } = await renderPage(page, { path, ...(computer === false ? { computer } : {}), ...(state ? { state } : {}) });
  await waitFor(() => expect(head()).not.toBeNull(), SLOW);
  const first = says();
  await waitFor(() => expect(queryClient.isFetching()).toBe(0), SLOW);
  return { first, last: says() };
}

const MENU = discoverPages().pages.filter((p) => p.nav);

describe('a page of the menu says what it is for', () => {
  it.each(MENU.filter((p) => !(p.id in SAYS_IT_ELSEWHERE)).map((p) => [p.id, p] as const))('%s', async (_, page) => {
    const { first, last } = await sentences(page, page.path);
    expect(last).not.toBe('');
    // A count is a fact of today, not what the page is for: it belongs in `context`.
    expect(last).not.toMatch(/\d/);
    if (first !== '') expect(last).toBe(first);
  }, 60_000);

  it('every exception is a page of the menu', () => {
    const ids = new Set(MENU.map((p) => p.id));
    expect(Object.keys(SAYS_IT_ELSEWHERE).filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('the sentence itself, with the page\'s data there', () => {
  it.each<[string, PageManifest, string, string, false?]>([
    ['Bots', bots, '/bots', botsStrings.subtitle],
    ['Schedules', schedules, '/schedules', schedulesStrings.subtitle],
    ['Logs', logs, '/logs', logsStrings.subtitle],
    ['Models & keys', ai, '/ai/models', aiStrings.subtitle],
    ['Email addresses', mail, '/mail/addresses', mailStrings['addr.subtitle']],
    ['Email forwarding', mail, '/mail/forwarding', mailStrings['fwd.subtitle']],
    ['Email senders', mail, '/mail/senders', mailStrings['senders.subtitle']],
    ['SSH keys without a computer', keys, '/keys/ssh', keysStrings['ssh.what'], false],
  ])('%s', async (_, page, path, sentence, computer) => {
    await onScreen('computer', async () => {
      await sentences(page, path, computer);
      await waitFor(() => expect(says()).toBe(sentence), SLOW);
    });
  }, 60_000);

  it.each<[string, PageManifest, string, string]>([
    ['Schedules', schedules, 'stopped', schedulesStrings.subtitle],
    ['Schedules', schedules, 'error', schedulesStrings.subtitle],
    ['Logs', logs, 'stopped', logsStrings.subtitle],
    ['Logs', logs, 'error', logsStrings.subtitle],
  ])('%s without data too (its computer stopped, or the read failed)', async (_, page, state, sentence) => {
    // A stopped computer is never asked, so its reads stay open: the page is at rest once it says so.
    if (state === 'stopped') {
      await renderPage(page, { path: page.path, state });
      await waitFor(() => expect(document.body.textContent).toMatch(/is stopped/), SLOW);
    } else await sentences(page, page.path, undefined, state);
    await waitFor(() => expect(says()).toBe(sentence), SLOW);
  }, 60_000);

  // `?computer=` names a computer that is not in the list: the page says so in place of its own content.
  it.each<[string, PageManifest, string]>([
    ['Logs', logs, '/logs'],
    ['Schedules', schedules, '/schedules'],
    ['Tunnels', tunnels, '/tunnels'],
    ['VMs', vms, '/vms'],
    ['SSH keys', keys, '/keys/ssh'],
    ['Scripts', scripts, '/scripts'],
    ['Programs', programs, '/programs'],
  ])('%s, opened by a link to a computer that is not there', async (_, page, path) => {
    await sentences(page, `${path}?computer=nowhere.0a0b0c0d0e0f`);
    await waitFor(() => expect(document.body.textContent).toContain(shellStrings['lc.none.title']), SLOW);
    expect(says()).not.toBe('');
  }, 60_000);

  // Email's other screens on a phone are the exception: there the sentence would push the create button below the title and the list 80 px down.
  it.each([
    ['/mail/addresses', mailStrings['addr.newMailbox']],
    ['/mail/forwarding', mailStrings['fwd.newRule']],
    ['/mail/senders', mailStrings['senders.addBlock']],
  ])('not on a phone: %s', async (path, create) => {
    await onScreen('phone', async () => {
      await sentences(mail, path);
      // While the page still reads, its head is the title alone: the create button says the real head is there.
      await waitFor(() => expect(head()!.innerHTML).toContain(create), SLOW);
      expect(says()).toBe('');
    });
  }, 60_000);
});

describe('what the head said before is still there, in the row under the sentence', () => {
  it('Schedules: the count, the next run, and today\'s failures in the danger tone', async () => {
    await sentences(schedules, '/schedules');
    const row = head()!.querySelector('p')!.nextElementSibling!;
    expect(row.textContent).toMatch(/schedules on .+ next: .+ failed today/);
    expect(row.querySelector('[data-tone="danger"], [class*="danger"]')?.textContent).toMatch(/failed today/);
  }, 60_000);

  it('Logs: how many events failed', async () => {
    await sentences(logs, '/logs');
    await waitFor(() => expect(head()!.querySelector('p')!.nextElementSibling?.textContent).toMatch(/\d+ .*failed/), SLOW);
  }, 60_000);

  it('Models & keys: what the computer uses now', async () => {
    await sentences(ai, '/ai/models');
    await waitFor(() => expect(head()!.querySelector('p')!.nextElementSibling?.textContent).toMatch(/ uses /), SLOW);
  }, 60_000);
});
