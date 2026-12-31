// Vitest: a page's header says in one sentence what the page is for (PageHeader `subtitle`), and the sentence stays when the
// page's data arrives. Counts, failures and what is in use now stand at the head of the list. Only what waits for the person may
// stand after the sentence (Computers: "ember needs you"), because it can be pressed there.
// Every page of the menu is asked, so a new one is too; a page without the sentence stands in SAYS_IT_ELSEWHERE with why.
// drawn: which row of the head a text lands in, and that it stays once the data is there, shows only on the drawn page
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, userEvent, waitFor } from '@app/testing';
import { interpolate, type PageManifest } from '@kit';
import ai from '../pages/ai/page';
import aiStrings from '../pages/ai/strings.en.json';
import bots from '../pages/bots/page';
import startStrings from '../pages/bots/start/start.strings.en.json';
import keys from '../pages/keys/page';
import keysStrings from '../pages/keys/strings.en.json';
import logs from '../pages/logs/page';
import logsStrings from '../pages/logs/strings.en.json';
import mail from '../pages/mail/page';
import mailStrings from '../pages/mail/strings.en.json';
import computers from '../pages/computers/page';
import computersStrings from '../pages/computers/strings.en.json';
import schedules from '../pages/schedules/page';
import schedulesStrings from '../pages/schedules/strings.en.json';
import programs from '../pages/programs/page';
import programsStrings from '../pages/programs/run/strings.en.json';
import scripts from '../pages/scripts/page';
import support from '../pages/support/page';
import supportStrings from '../pages/support/strings.en.json';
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
  files: 'the open folder is the title, in one line, as the files take the full height',
  home: 'greets the person; "What is Hoody?" stands beside the greeting',
  mail: 'the title says it; its other screens have the sentence (below)',
  notes: 'no title of its own: the open note is the page',
};

const head = () => document.querySelector('h1[data-hub-title]')?.closest('header') ?? null;
/** The sentence of the head, without what waits for the person after it. */
const says = () => {
  const p = head()?.querySelector('p')?.cloneNode(true) as HTMLElement | undefined;
  for (const el of p?.querySelectorAll('[data-tone="bad"]') ?? []) el.remove();
  return p?.textContent ?? '';
};
/** The sentence of a head that keeps it behind its help: the "?" of its questions says it first, or its info button does. */
const behindHelp = async () => {
  const asked = head()?.querySelector<HTMLElement>('[data-head-questions][data-about]');
  if (asked?.querySelector('button')) return asked.dataset.about ?? '';
  const info = [...(head()?.querySelectorAll('button') ?? [])].find((el) => el.getAttribute('aria-label')?.startsWith('About '));
  if (!info) return '';
  if (info.getAttribute('aria-expanded') !== 'true') await userEvent.click(info);
  return document.getElementById(info.getAttribute('aria-controls') ?? '')?.textContent ?? '';
};
/** The sentence as the page writes it, with the shown computer's name in its place. */
const said = (sentence: string) => sentence.replace('{{computer}}', 'atlas');

/** Runs `check` on a phone (390 px wide) or on a computer, as far as the kit's width queries can tell. */
async function onScreen(screen: 'phone' | 'computer', check: () => Promise<void>) {
  const own = Object.getOwnPropertyDescriptor(window, 'matchMedia');
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({ matches: screen === 'phone' && 390 < Number(/^\(width < (\d+)px\)$/.exec(query)?.[1] ?? 0), media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }),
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
  // The chats of all computers are drawn together a moment after their answers (ai/parts/AllReads GATHER_MS), and the head may follow
  // them: a sentence that stands there soon counts, one that never comes is still missed.
  let last = '';
  await waitFor(async () => { last = says() || await behindHelp(); expect(last).not.toBe(''); }, { timeout: 3_000 }).catch(() => undefined);
  return { first, last };
}

const MENU = discoverPages().pages.filter((p) => p.nav);

describe('a page of the menu says what it is for', () => {
  it.each(MENU.filter((p) => !(p.id in SAYS_IT_ELSEWHERE)).map((p) => [p.id, p] as const))('%s', async (_, page) => {
    const { first, last } = await sentences(page, page.path);
    expect(last).not.toBe('');
    // A count is a fact of today, not what the page is for: it belongs at the head of the list.
    expect(last).not.toMatch(/\d/);
    if (first !== '') expect(last).toBe(first);
  }, 60_000);

  // On a phone the sentence stands behind the "?" of the head, which takes plain words only: a page that hands over anything else is mute there.
  it.each(MENU.filter((p) => !(p.id in SAYS_IT_ELSEWHERE)).map((p) => [p.id, p] as const))('%s, on a phone too', async (_, page) => {
    await onScreen('phone', async () => {
      const { last } = await sentences(page, page.path);
      expect(last).not.toBe('');
      expect(last).not.toMatch(/\d/);
    });
  }, 60_000);

  it('every exception is a page of the menu', () => {
    const ids = new Set(MENU.map((p) => p.id));
    expect(Object.keys(SAYS_IT_ELSEWHERE).filter((id) => !ids.has(id))).toEqual([]);
  });
});

describe('the sentence itself, with the page\'s data there', () => {
  it.each<[string, PageManifest, string, string, false?]>([
    ['AI & Bots, where something waits', bots, '/bots', startStrings['why.waits']],
    ['Schedules', schedules, '/schedules', schedulesStrings.subtitle],
    ['Logs', logs, '/logs', logsStrings.subtitle],
    ['Models & keys', ai, '/ai/models', aiStrings.subtitle],
    ['Email addresses', mail, '/mail/addresses', mailStrings['addr.subtitle']],
    ['Email forwarding', mail, '/mail/forwarding', mailStrings['fwd.subtitle']],
    ['Email senders', mail, '/mail/senders', mailStrings['senders.subtitle']],
    ['SSH keys without a computer', keys, '/keys/ssh', keysStrings['ssh.web.sub'], false],
  ])('%s', async (_, page, path, sentence, computer) => {
    await onScreen('computer', async () => {
      await sentences(page, path, computer);
      await waitFor(() => expect(says()).toBe(said(sentence)), SLOW);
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
      await waitFor(() => expect(document.body.textContent).toContain(interpolate(shellStrings['cr.off.title'], { name: 'atlas' })), SLOW);
    } else await sentences(page, page.path, undefined, state);
    await waitFor(() => expect(says()).toBe(said(sentence)), SLOW);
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
    expect(await behindHelp()).not.toBe('');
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

describe('what the head said before is still there, at the head of the list', () => {
  /** The line under the title of the area with this name. */
  const note = (area: string) => [...document.querySelectorAll('section h2')].find((el) => el.textContent === area)?.closest('section')?.querySelector(':scope > p');

  it('Schedules: how many on how many computers, and what went wrong with its number', async () => {
    await sentences(schedules, '/schedules');
    await waitFor(() => expect(note(schedulesStrings['ah.next'])?.textContent).toMatch(/^\d+ schedules on \d+ computers\.$/), SLOW);
    const wrong = [...document.querySelectorAll('h2')].find((el) => el.textContent === schedulesStrings['bf.wrong']);
    expect(wrong?.nextElementSibling?.textContent).toMatch(/^\d+$/);
  }, 60_000);

  it('Logs: how many events failed', async () => {
    await sentences(logs, '/logs');
    await waitFor(() => expect(note(logsStrings['area.lines'])?.textContent).toMatch(/\d+ .*failed/), SLOW);
  }, 60_000);

  it('Programs: how many run and how many need a look, which narrows the list to them', async () => {
    await sentences(programs, '/programs');
    await waitFor(() => expect(note(programsStrings['area.title'])?.textContent).toMatch(/^\d+ running on atlas\. \d+ needs? a look$/), SLOW);
    expect(note(programsStrings['area.title'])?.querySelector('button')).not.toBeNull();
  }, 60_000);

  it('Models & keys: what the computer uses now', async () => {
    await sentences(ai, '/ai/models');
    await waitFor(() => expect([...document.querySelectorAll('section > p')].some((el) => /^atlas uses /.test(el.textContent ?? ''))).toBe(true), SLOW);
  }, 60_000);

  it('Support: the replies nobody has read', async () => {
    await sentences(support, '/support');
    await waitFor(() => expect(note(supportStrings['here.title'])?.textContent).toMatch(/^\d+ tickets? with a reply/), SLOW);
  }, 60_000);

  it('Computers: how many run, start and are stopped, each a link; the one that needs the person stays in the head', async () => {
    await sentences(computers, '/computers');
    const counts = () => document.querySelector(`[role="group"][aria-label="${computersStrings['strip.label']}"]`);
    await waitFor(() => expect(counts()?.textContent).toMatch(/^\d+ Running/), SLOW);
    expect(head()?.contains(counts())).toBe(false);
    for (const el of counts()?.children ?? []) expect(el.getAttribute('href')).toContain('state=');
    const needs = head()?.querySelector('p [data-tone="bad"]');
    // One by its name, more by their number (computers/parts/wall/WallHead.tsx): two need the person in the sample account.
    expect(needs?.textContent).toMatch(/^2 computers need you/);
    expect(needs?.querySelector('a')).not.toBeNull();
  }, 60_000);
});
