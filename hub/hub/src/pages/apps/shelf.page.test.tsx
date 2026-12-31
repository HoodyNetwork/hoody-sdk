// Vitest: the Apps page over its sample states. One request per Open is launch-safety.test.tsx's; here: what each state
// shows and where its presses lead.
import { act, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { setAskForFixtures, useAskDock } from '@kit';
import { beforeEach, describe, expect, it } from 'vitest';
import { useApps } from './launch/useApps';
import { AppLists } from './menu';
import page from './page';
import { ops } from './parts/ops';
import { TURNED_MS, resetInstalls } from './shelf/installs';

const wait = { timeout: 12_000 };
const open = (state: string, path = '/apps') => renderPage(page, { state, path });

describe('the Apps page', () => {
  // An app opened by one test must not stand in the next one.
  beforeEach(() => { ops.reset(); resetInstalls(); });

  it('shows the shelf, what was opened, and the way to the whole GitHub library', async () => {
    await open('shelf');
    expect(await screen.findByRole('list', { name: 'All apps' }, wait)).toBeInTheDocument();
    for (const name of ['VSCodium', 'Claude Code', 'GIMP', 'ncdu']) expect(await screen.findByRole('button', { name: `Open ${name}` }, wait)).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'All 250' }, wait)).toBeInTheDocument();
  }, 40_000);

  it('an app that runs can be shown and opened once more; one with a fixed address has only Show', async () => {
    const r = await open('shelf');
    const shelf = await screen.findByRole('list', { name: 'All apps' }, wait);
    expect(await within(shelf).findByRole('button', { name: /^Show Firefox/ }, wait)).toBeInTheDocument();
    expect(within(shelf).getByRole('button', { name: /^Show JupyterLab/ })).toBeInTheDocument();
    expect(within(shelf).queryByRole('button', { name: 'Open a new JupyterLab' })).toBeNull();
    await userEvent.click(within(shelf).getByRole('button', { name: 'Open a new Firefox' }));
    await waitFor(() => expect(String((r.router.state.location.search as { app?: string }).app)).toMatch(/^run:local-/), wait);
    expect(ops.get().launches.filter((x) => x.catalogId === 'firefox')).toHaveLength(1);
  }, 40_000);

  it('a narrow card has no room for New: the menu of an app that runs has it too, one with a fixed address has none', async () => {
    await open('shelf');
    const shelf = await screen.findByRole('list', { name: 'All apps' }, wait);
    await userEvent.click(await within(shelf).findByRole('button', { name: 'More for JupyterLab' }, wait));
    expect(await screen.findByRole('menuitem', { name: 'About JupyterLab' }, wait)).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Open a new JupyterLab' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(shelf).getByRole('button', { name: 'More for Firefox' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Open a new Firefox' }, wait));
    await waitFor(() => expect(ops.get().launches.filter((x) => x.catalogId === 'firefox')).toHaveLength(1), wait);
  }, 40_000);

  it('Install hands an agent that is not there to the computer\'s own agent, once, and opens nothing', async () => {
    setAskForFixtures(true);
    try {
      await open('shelf');
      const { result } = renderHook(() => useAskDock());
      await screen.findByRole('button', { name: 'Install Gemini CLI' }, wait);
      // Read first, then pressed: right after Open became Install a press still means Open (shelf/Tile.missing.test.tsx).
      await new Promise((r) => { setTimeout(r, TURNED_MS); });
      await userEvent.click(screen.getByRole('button', { name: 'Install Gemini CLI' }));
      expect(await screen.findByRole('button', { name: 'Look again for Gemini CLI' }, wait)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Install Gemini CLI' })).toBeNull();
      expect(result.current.draft).toMatchObject({ start: true, text: expect.stringContaining('Install Gemini CLI on this computer') });
      expect(ops.get().launches).toHaveLength(0);
      // A start that never reached the agent is no install: the button is back.
      act(() => result.current.draft?.onStart?.('notSent'));
      expect(await screen.findByRole('button', { name: 'Install Gemini CLI' }, wait)).toBeInTheDocument();
    } finally {
      setAskForFixtures(false);
    }
  }, 40_000);

  it('says nothing was found once every place has answered', async () => {
    await open('shelf-none', '/apps?q=qzxv');
    expect(await screen.findByText('Nothing found for "qzxv"', undefined, wait)).toBeInTheDocument();
  }, 40_000);

  it('takes the words out of the address', async () => {
    const r = await open('shelf-found', '/apps?q=jupyter');
    expect(await screen.findByDisplayValue('jupyter', undefined, wait)).toBeInTheDocument();
    await waitFor(() => expect(r.router.state.location.search).not.toHaveProperty('q'), wait);
  }, 40_000);

  it('a result opens the app\'s own view, with the one button', async () => {
    const r = await open('shelf-found', '/apps?q=jupyter');
    await userEvent.click(await screen.findByRole('button', { name: 'jupyter-notebook' }, wait));
    expect(await screen.findByRole('heading', { level: 1, name: 'jupyter-notebook' }, wait)).toBeInTheDocument();
    expect(r.router.state.location.search).toMatchObject({ app: 'found:jupyter-notebook' });
  }, 40_000);

  it('Open on a new app leads to its run, in the same view', async () => {
    const r = await open('shelf-new', '/apps?app=gimp');
    await userEvent.click(await screen.findByRole('button', { name: 'Open GIMP' }, wait));
    await waitFor(() => expect(String((r.router.state.location.search as { app?: string }).app)).toMatch(/^run:/), wait);
    expect(await screen.findByRole('heading', { level: 1, name: 'GIMP' }, wait)).toBeInTheDocument();
  }, 40_000);

  it('no room: names what is open, each with its Stop', async () => {
    await open('shelf-full', '/apps?app=gimp');
    expect(await screen.findByRole('heading', { name: 'No room for GIMP' }, wait)).toBeInTheDocument();
    const list = screen.getByRole('list', { name: /Opened on/ });
    expect(within(list).getAllByRole('button', { name: /^Stop / })).toHaveLength(3);
    // Its question closed again changes nothing; the note of a refused one is said in its row here.
    const row = within(list).getAllByRole('listitem')[0]!;
    const stopped = ops.get().patches;
    await userEvent.click(within(row).getByRole('button', { name: /^Stop / }));
    await screen.findByRole('alertdialog', undefined, wait);
    await userEvent.keyboard('{Escape}');
    expect(ops.get().patches).toBe(stopped);
    act(() => ops.patch('a1b2c3', { note: 'stopFailed' }));
    expect(within(list).getByText("Didn't stop. Try again.")).toBeInTheDocument();
  }, 40_000);

  it.each([['execOff', /This key can no longer start programs/, undefined], ['openKept', /the start it reserved couldn't be cleared/, 'openKept'], ['restartKept', /the new start it reserved couldn't be cleared/, 'restartKept']] as const)('an app started again with its options: an older %s is over, a start still reserved stays said', async (note, words, left) => {
    ops.addLaunch({
      key: 'own4', name: 'GIMP', catalogId: 'gimp', app: 'gimp', opensIn: 'screen', state: 'exited', exitCode: 3, terminal: null, handle: '', source: 'Catalogue', command: '', settings: [],
      urls: {}, startedAt: Date.now(), retryNeedsOptions: true,
    });
    ops.patch('own4', { note });
    await open('shelf', '/apps?app=run%3Aown4');
    expect(await screen.findByText(words, undefined, wait)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    const options = await screen.findByRole('dialog', { name: /Options for GIMP/ }, wait);
    expect(ops.get().patches.get('own4')?.note).toBe(note);
    const launched = ops.get().launches.length;
    await userEvent.click(within(options).getByRole('button', { name: /^Open/ }));
    await waitFor(() => expect(ops.get().launches.length).toBe(launched + 1), wait);
    expect(ops.get().patches.get('own4')?.note).toBe(left);
  }, 40_000);

  it('an old link to one opened app shows that app', async () => {
    await open('shelf', '/apps?sel=b2c3d4');
    expect(await screen.findByRole('heading', { name: 'htop is open' }, wait)).toBeInTheDocument();
  }, 40_000);

  it('all opened apps: one state, words, and each row\'s own steps', async () => {
    await open('many', '/apps?app=opened');
    const list = await screen.findByRole('list', { name: /^Opened on/ }, wait);
    const all = within(list).getAllByRole('listitem').length;
    expect(all).toBeGreaterThan(5);
    await userEvent.click(within(list).getAllByRole('button', { name: /^More for/ })[0]!);
    expect(await screen.findByRole('menuitem', { name: /Remove from the list|Stop tracking/ }, wait)).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search opened apps' }), 'htop');
    await waitFor(() => expect(within(screen.getByRole('list', { name: /^Opened on/ })).getAllByRole('listitem').length).toBeLessThan(all), wait);
  }, 40_000);

  it('the state asked for in the address is the one shown', async () => {
    await open('many', '/apps?app=opened&appf=attention');
    const list = await screen.findByRole('list', { name: /^Opened on/ }, wait);
    expect(await screen.findByRole('heading', { name: /Needs attention/ }, wait)).toBeInTheDocument();
    expect(within(list).queryByText('htop')).toBeNull();
    expect(within(list).getByText('btop')).toBeInTheDocument();
  }, 40_000);

  it('an app opened with options of its own asks for them again, instead of doing nothing', async () => {
    ops.addLaunch({
      key: 'own1', name: 'GIMP', catalogId: 'gimp', app: 'gimp', opensIn: 'screen', state: 'exited', exitCode: 0, terminal: null, handle: '', source: 'Catalogue', command: '', settings: ['LANG'],
      urls: {}, startedAt: Date.now(), retryNeedsOptions: true,
    });
    await open('shelf', '/apps?app=run%3Aown1');
    await userEvent.click(await screen.findByRole('button', { name: 'Options' }, wait));
    expect(await screen.findByRole('dialog', { name: /Options for GIMP/ }, wait)).toBeInTheDocument();
  }, 40_000);

  it('a closed app whose terminal is still there keeps a way to open it again with its options', async () => {
    ops.addLaunch({
      key: 'own3', name: 'GIMP', catalogId: 'gimp', app: 'gimp', opensIn: 'screen', state: 'exited', exitCode: 0, terminal: 15009, handle: '', source: 'Catalogue', command: '', settings: ['LANG'],
      urls: { terminal: 'https://15009-atlas.example.invalid/' }, startedAt: Date.now(), retryNeedsOptions: true,
    });
    await open('shelf', '/apps?app=run%3Aown3');
    expect(await screen.findByRole('heading', { name: 'GIMP is closed' }, wait)).toBeInTheDocument();
    expect(document.querySelector('a[href="https://15009-atlas.example.invalid/"]')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Options' }));
    expect(await screen.findByRole('dialog', { name: /Options for GIMP/ }, wait)).toBeInTheDocument();
  }, 40_000);

  it('while an app is being stopped, its Restart is not there; while it restarts, its Stop is not', async () => {
    await open('shelf', '/apps?app=run%3Ab2c3d4');
    expect(await screen.findByRole('button', { name: 'Stop' }, wait)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restart' })).toBeInTheDocument();
    act(() => ops.patch('b2c3d4', { busy: 'restart' }));
    expect(screen.queryByRole('button', { name: 'Stop' })).toBeNull();
    act(() => ops.patch('b2c3d4', { busy: 'stop' }));
    expect(screen.queryByRole('button', { name: /Restart/ })).toBeNull();
  }, 40_000);

  it('an app that failed and opens again only with its options offers them, instead of doing nothing', async () => {
    ops.addLaunch({
      key: 'own2', name: 'GIMP', catalogId: 'gimp', app: 'gimp', opensIn: 'screen', state: 'exited', exitCode: 3, terminal: 15009, handle: '', source: 'Catalogue', command: '', settings: ['LANG'],
      urls: { terminal: 'https://15009-atlas.example.invalid/' }, startedAt: Date.now(), retryNeedsOptions: true,
    });
    await open('shelf', '/apps?app=run%3Aown2');
    await userEvent.click(await screen.findByRole('button', { name: 'Options' }, wait));
    expect(await screen.findByRole('dialog', { name: /Options for GIMP/ }, wait)).toBeInTheDocument();
  }, 40_000);

  it('a link that asks to stop an app asks, and stops nothing', async () => {
    const r = await open('shelf', '/apps?app=run%3Ab2c3d4&win=app-stop');
    expect(await screen.findByRole('alertdialog', undefined, wait)).toHaveTextContent('htop');
    expect(r.router.state.location.search).not.toHaveProperty('win');
  }, 40_000);

  it('apps that could not be read are said, with Try again; the coding agents stay', async () => {
    await open('catalog-failed');
    expect(await screen.findByText('The apps could not be loaded', undefined, wait)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(await screen.findByText('Claude Code', undefined, wait)).toBeInTheDocument();
  }, 40_000);

  it('an app that cannot be opened here says so and has no Open', async () => {
    await open('many', '/apps?app=vlc');
    // The computer's name in it is a link, so the sentence is read as the heading it is.
    expect(await screen.findByRole('heading', { name: "VLC can't be installed on atlas yet" }, wait)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open VLC' })).toBeNull();
  }, 40_000);

  it('a computer that is off says so and offers no app', async () => {
    await open('stopped');
    expect(await screen.findByText(/^\S+ is off$/, undefined, wait)).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'All apps' })).toBeNull();
  }, 40_000);

  it('the menu lists the apps that run, and none for a computer that is off', async () => {
    const Menu = () => {
      const { rows } = useApps({ keepCodes: true, nav: { select: () => undefined } });
      return <><p>{rows.some((r) => r.state === 'ready' || r.state === 'running') ? 'apps were read' : ''}</p><AppLists draw={(_boards, open) => <p>{`open: ${open.map((x) => x.name).join(', ') || 'none'}`}</p>} /></>;
    };
    const menu = { ...page, load: () => Promise.resolve({ default: Menu }) };
    const on = await renderPage(menu, { state: 'shelf', path: '/apps' });
    expect(await screen.findByText(/^open: .*Firefox/, undefined, wait)).toBeInTheDocument();
    on.unmount();
    await renderPage(menu, { state: 'stopped', path: '/apps' });
    // Its apps were read while it ran: the list leaves them out, it is not merely still empty.
    expect(await screen.findByText('apps were read', undefined, wait)).toBeInTheDocument();
    expect(screen.getByText('open: none')).toBeInTheDocument();
  }, 40_000);
});
