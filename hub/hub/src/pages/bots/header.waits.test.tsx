// What waits on the person is said in words on every tab, without a menu opened: in the Bot's head, or in the Chat apps list once
// that says it. An app that waits has the warning sign, not its colour alone. The head never has two buttons for one thing, and
// its button, pressed from the keyboard, does not drop the keyboard on the page when it takes itself away.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import slim from '@kit/agent/slim/slim.strings.en.json';
import page from './page';
import rowWords from './parts/TabRow.strings.en.json';
import cardWords from './parts/apps/apps.strings.en.json';
import strings from './strings.en.json';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const TWO = strings['bot.primary.groupWaiting_other'].replace('{{count}}', '2');
const GROUPS = /groups? (is|are) waiting|groups? asks? to be approved/;
let width = 1300;

beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() { this.cb([{ contentRect: { width } }]); }
    unobserve() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  const main = document.createElement('div');
  main.id = 'hub-main';
  document.body.appendChild(main);
});
afterEach(() => {
  document.getElementById('hub-main')?.remove();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = (ms: number) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });
const open = async (state: string, tab: string, at: number) => {
  width = at;
  const r = await renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=${tab}` });
  // A phone's title is the button of the card behind it: "Chief. Where it runs, model and changes".
  if (at < 768) {
    const title = await screen.findByRole('button', { name: slim['head.card'].replace('{{title}}', 'Chief') }, { timeout: 20000 });
    expect(title.closest('h2')).not.toBeNull();
  } else await screen.findByRole('heading', { level: 2, name: 'Chief' }, { timeout: 20000 });
  await settle(300);
  return r;
};
const pane = () => document.querySelector('[data-bot-pane]') as HTMLElement;
const head = () => screen.getByRole('heading', { level: 2, name: 'Chief' }).closest('header') as HTMLElement;
/** The words drawn in the pane, without what only a screen reader gets. */
const seen = () => [...pane().querySelectorAll('button, a, span, p')].filter((el) => !el.closest('[role=tablist]')).map((el) => el.textContent?.trim());

describe('two groups ask to join', () => {
  it.each([['activity', 390], ['work', 390], ['link', 390], ['work', 1300]])('the %s tab at %i px says so in words', async (tab, px) => {
    await open('chatsWaiting', tab, px);
    expect(seen()).toContain(TWO);
  }, 60000);

  it('the Chat apps tab says so when its list is an older read without them', async () => {
    await open('tasksAndGroupsWaiting', 'apps', 1300);
    expect(pane().textContent).toMatch(GROUPS);
  }, 60000);

  it('the Chat apps tab says so when its list could not be read', async () => {
    const { queryClient } = await open('chatsWaiting', 'apps', 1300);
    const reads = queryClient.getQueryCache().findAll().filter((q) => JSON.stringify(q.queryKey).includes('channels'));
    expect(reads.length).toBeGreaterThan(0);
    act(() => { for (const q of reads) q.setState({ ...q.state, data: undefined, status: 'error', error: new Error('no answer') as never, fetchStatus: 'idle' }); });
    await waitFor(() => expect(screen.getByText(strings['chan.empty'])).toBeInTheDocument());
    expect(pane().textContent).toMatch(GROUPS);
  }, 60000);

  it('once the list says it, the head does not say it again', async () => {
    await open('chatsWaiting', 'apps', 1300);
    expect(within(head()).queryByRole('button', { name: TWO })).toBeNull();
    expect(pane().textContent).toMatch(GROUPS);
  }, 60000);

  it('the button of the head, pressed from the keyboard, leaves the keyboard on a control', async () => {
    const { router } = await open('chatsWaiting', 'link', 1300);
    act(() => within(head()).getByRole('button', { name: TWO }).focus());
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect((router.state.location.search as Record<string, unknown>).tab).toBe('apps'));
    await settle(1000);
    expect(document.activeElement).not.toBe(document.body);
  }, 60000);
});

describe('an app that waits on the person', () => {
  it.each([
    ['channelOwnerless', rowWords.noOwner, cardWords.connectOwner],
    ['channelWebhook', strings['flow.wait.webhook'], cardWords.fix],
  ])('says in words what it waits for, with the waiting sign, and its button is the fix (%s)', async (state, words, go) => {
    await open(state, 'apps', 1300);
    const cards = [...pane().querySelectorAll<HTMLElement>('[data-app-card]')].filter((c) => within(c).queryByText(words));
    expect(cards.length).toBeGreaterThan(0);
    for (const c of cards) {
      const state = within(c).getByText(words).closest('[data-tone]');
      expect(state).toHaveAttribute('data-tone', 'wait');
      // The sign beside the words: the state is not said by its colour alone.
      expect(state!.querySelector('[aria-hidden="true"]')).not.toBeNull();
      expect(within(c).getByRole('button', { name: new RegExp(`^${go}`) })).toBeInTheDocument();
    }
  }, 60000);
});

it('a model that needs a key: Fix goes to the settings, so the head has no second button for them', async () => {
  const { router } = await open('needsKey', 'activity', 1300);
  expect(within(head()).queryByRole('button', { name: new RegExp(`^${strings['bot.settingsButton']}`) })).toBeNull();
  await userEvent.click(within(head()).getByRole('button', { name: strings['bot.primary.fix'] }));
  await waitFor(() => expect((router.state.location.search as Record<string, unknown>).settings).toBe('model'));
}, 60000);
