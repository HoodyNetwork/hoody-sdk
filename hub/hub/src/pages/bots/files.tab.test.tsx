// Vitest: a Bot's Files tab on the page, in each of its states: what it says, what a name offers, and which ways are left out because the
// agent does not say what they need. The rules of the lists themselves are in made.test.ts.
// drawn: which line stands in for the list (stopped, too old, refused, none yet) is decided over the whole page, from several reads
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, computerLifecycleRoute, fixtureWorld, reply, resetRestarts, restartView, versionRoute } from '@core';
import page from './page';
import w from './parts/Files.strings.en.json';

beforeAll(async () => {
  await import('./view');
  await import('./parts/FilesTab');
  // The first drawing loads the rest of the page; it is not part of a test's time.
  (await open('sharedOne')).unmount();
}, 90000);
// eslint-disable-next-line no-restricted-globals -- the tab remembers its form there; each test starts without one
beforeEach(() => localStorage.clear());
afterEach(() => resetRestarts());

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const open = (state: string, rest = '&tab=files') => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}${rest}` });
const say = (s: string, v: Record<string, string | number> = {}) => Object.entries(v).reduce((a, [k, x]) => a.replace(`{{${k}}}`, String(x)), s);
const SHARED = say(w['made.shared'], { bot: 'Chief' });
const card = async (title: string) => within((await screen.findByRole('heading', { name: title })).closest('section') as HTMLElement);
const names = (c: Awaited<ReturnType<typeof card>>) => c.getAllByRole('button', { name: /^(Open|Download) \S+\.\w+$/ }).map((b) => b.textContent);

describe('what the agent answers today', () => {
  it('lists what was shared, newest first, and says that the rest is not here', async () => {
    await open('shared');
    const c = await card(SHARED);
    expect(c.getByText(say(w['made.sharedOnly'], { bot: 'Chief' }))).toBeInTheDocument();
    const said = [...new Set(names(c))].filter((n) => n?.includes('.'));
    expect(said).toEqual(['signup-numbers.png', 'start-page.html', 'banner.png', 'release-notes.md', 'prices.csv', 'licences.txt', 'screens-sorted.zip']);
  });

  it('offers no way to a folder or an address the agent did not name', async () => {
    await open('shared');
    await card(SHARED);
    expect(screen.queryByRole('button', { name: /^Show in folder/ })).toBeNull();
    expect(screen.queryByText(w['kind.site'])).toBeNull();
  });

  it('names the computer of a task, and says of one this account cannot open only that', async () => {
    await open('shared');
    const c = await card(SHARED);
    expect(await c.findByText(w.away)).toBeInTheDocument();
    expect(c.queryByText(/elsewhere/)).toBeNull();
  });

  it('shows what the person sent, and the folders of the sessions', async () => {
    await open('shared');
    const sent = await card(w['sent.title']);
    expect(sent.getByRole('button', { name: 'Open app-parts.png' })).toBeInTheDocument();
    const folders = await card(w['folders.title']);
    expect(folders.getByRole('link', { name: say(w['folders.openOne'], { path: '/srv/my-app/public' }) })).toBeInTheDocument();
  });

  it('a picture opens large on the page and closes again', async () => {
    const user = userEvent.setup();
    await open('shared');
    const c = await card(SHARED);
    await user.click(c.getAllByRole('button', { name: 'Open banner.png' })[0]!);
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByRole('img', { name: 'banner.png' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('the other states', () => {
  it('no files yet: says what will stand here, and one press puts an example into the message box', async () => {
    const user = userEvent.setup();
    await open('sharedNone');
    expect(await screen.findByText(say(w['first.title'], { bot: 'Chief' }))).toBeInTheDocument();
    // Who may send files stands in the card's own head, never loose above it.
    expect(screen.getByRole('button', { name: /accepts? files from you/i }).closest('section')).toContainElement(screen.getByRole('button', { name: w['first.go'] }));
    await user.click(screen.getByRole('button', { name: w['first.go'] }));
    await waitFor(() => expect(screen.getByRole('textbox', { name: /message/i })).toHaveValue(w['first.words']));
  });

  it('one file: no switch and no search', async () => {
    await open('sharedOne');
    const c = await card(SHARED);
    expect(c.getAllByText('banner.png').length).toBeGreaterThan(0);
    expect(screen.queryByRole('switch', { name: w.byTask })).toBeNull();
    expect(screen.queryByPlaceholderText(w['made.search'])).toBeNull();
  });

  it('sixty: twenty at first, more on a press, and a search that finds one', async () => {
    const user = userEvent.setup();
    await open('sharedMany');
    const c = await card(SHARED);
    const count = () => c.queryAllByText(/^(start-page|notes|prices|app-words|diagram)-\d\d\.\w+$/).length;
    expect(count()).toBe(20);
    await user.click(c.getByText(/show more/i));
    await waitFor(() => expect(count()).toBe(40));
    await user.click(c.getByPlaceholderText(w['made.search']));
    await user.paste('diagram-01');
    await waitFor(() => expect(count()).toBe(1));
  });

  it('a copy that is kept no longer says so and offers nothing', async () => {
    await open('sharedLost');
    const c = await card(SHARED);
    expect(c.getByText('old-banner.png')).toBeInTheDocument();
    expect(c.getByText('File expired')).toBeInTheDocument();
    expect(c.getByText('File deleted')).toBeInTheDocument();
    expect(c.queryByRole('button', { name: /old-banner\.png|draft\.md/ })).toBeNull();
  });

  it('loading: no words about files that are not known yet', async () => {
    await open('sharedLoading');
    await card(SHARED);
    expect(screen.queryByRole('button', { name: w['first.go'] })).toBeNull();
  });

  it('a refused read says so, never "no files"', async () => {
    await open('sharedRefused');
    expect(await screen.findByText(w.loadFailed)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: w['first.go'] })).toBeNull();
  });

  it('a stopped computer: one line over the list, and no name offers to open', async () => {
    await open('sharedStopped');
    expect(await screen.findByText(say(w['stop.band'], { computer: 'atlas' }))).toBeInTheDocument();
    const c = await card(SHARED);
    expect(c.getByText('banner.png')).toBeInTheDocument();
    expect(c.queryByRole('button', { name: /banner\.png/ })).toBeNull();
  });

  it.each([['sharedStarting', 'starting.band'], ['sharedAttention', 'attention.band']] as const)('%s: the band says that state, never "stopped", and no name offers to open', async (state, words) => {
    await open(state);
    expect(await screen.findByText(say(w[words], { computer: 'atlas' }))).toBeInTheDocument();
    const c = await card(SHARED);
    expect(c.getByText('banner.png')).toBeInTheDocument();
    expect(c.queryByRole('button', { name: /banner\.png/ })).toBeNull();
    expect(screen.queryByText(/atlas is stopped/)).toBeNull();
  });

  it('a list that was read empty, and the computer is stopped now: the band stands there with the way to the computer', async () => {
    await open('sharedNoneStopped');
    expect(await screen.findByText(say(w['stop.unread'], { computer: 'atlas' }))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: say(w['stop.go'], { computer: 'atlas' }) })).toBeInTheDocument();
    expect(screen.queryByText(say(w['stop.band'], { computer: 'atlas' }))).toBeNull();
  });

  it('a task of the address that no file here came from filters nothing, and its id is not shown', async () => {
    const { router } = await open('sharedMany', '&tab=files&ftask=sess-of-another-bot');
    const c = await card(SHARED);
    expect(c.queryAllByText(/^(start-page|notes|prices|app-words|diagram)-\d\d\.\w+$/)).toHaveLength(20);
    expect(screen.queryByText(w['made.noMatch'])).toBeNull();
    expect(screen.queryByText(/sess-of-another-bot/)).toBeNull();
    await waitFor(() => expect(router.state.location.href).not.toContain('ftask'));
    expect(router.state.location.href).toContain('tab=files');
  });

  it('Restart for a too old agent looks first: one that lists files by now is not restarted', async () => {
    const user = userEvent.setup();
    const sent: string[] = [];
    // Somebody else restarts it while the question is open.
    let fresh = false;
    let looked = 0;
    const atlas = fixtureWorld.computers[0]!;
    await renderPage(page, {
      state: 'sharedOld', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=files`,
      shell: { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] },
      rules: [
        reply(computerLifecycleRoute, (r) => { sent.push(r.path); return answers.ok({ status: 'success', data: {} }); }),
        reply(versionRoute, () => { if (fresh) looked++; return answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: fresh ? [{ name: 'bot_files', supported: true, available: true }] : [] }); }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: 'Restart atlas' }));
    const box = await screen.findByRole('alertdialog', { name: 'Restart atlas?' });
    fresh = true;
    await user.click(within(box).getByRole('button', { name: 'Restart' }));
    await waitFor(() => expect(looked).toBeGreaterThan(0));
    await waitFor(() => expect(restartView(atlas.id).at).not.toBe('working'));
    expect(sent).toEqual([]);
  });

  it('an agent that is too old is said, never "no files"', async () => {
    await open('sharedOld');
    // The words are the start of the line that offers the restart.
    expect(await screen.findByText((said) => said.startsWith(say(w.old, { computer: 'atlas' })))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: w['first.go'] })).toBeNull();
  });
});

describe('by task', () => {
  it('shows the same files as tiles under their tasks, and the choice stays when the tab is left and opened again', async () => {
    const user = userEvent.setup();
    await open('shared');
    await user.click(await screen.findByRole('switch', { name: w.byTask }));
    expect(await screen.findByRole('heading', { name: 'Build the start page' })).toBeInTheDocument();
    // What the Bot shared itself, without a task, stands under the conversation.
    expect(screen.getByRole('list', { name: w['tasks.chat'] })).toHaveTextContent('signup-numbers.png');
    await user.click(screen.getByRole('tab', { name: 'Link and keys' }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Build the start page' })).toBeNull());
    await user.click(screen.getByRole('tab', { name: w.tab }));
    expect(await screen.findByRole('heading', { name: 'Build the start page' })).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: w.byTask }));
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Build the start page' })).toBeNull());
  });
});

describe('in the conversation', () => {
  it('a report names how many files its task shared and leads to them', async () => {
    await open('shared', '');
    const line = await screen.findByRole('link', { name: say(w.line_other, { count: 3 }) });
    expect(line.getAttribute('href')).toContain('ftask=sess-b1');
  });
});
