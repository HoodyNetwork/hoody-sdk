// A folder's Repository tab on real core (fixture transport). Every read goes to the folder's own computer, realm and
// path (never the top bar's); the status is labelled as this computer's view with the time it was read; the changed files
// stand there once each, with one file's change; new files are counted and a cut diff is said; History and Branches;
// not a repository; an account failure in the agent's typed words with the way to Connections; any other failure retries.
import { FIXTURE_REALM, FIXTURE_TARGET, bootFixtureCore, fixtureWorld, queryClient, type FixtureRequest } from '@core';
import { pin } from '@core/realm';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- a test harness for the tab, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { useAccountsPlace, pickAccountsPlace } from '../settings/connections/data';
import { folderOk, repoTable, useRepoStatus, type FolderAt } from './data';
import { STAGED_DIFF, UNSTAGED_DIFF, agentError, repoRules, type RepoOpts } from './fixtures';
import { ACCOUNT_FAILURES } from './logic';
import Repository, { connectionsHref, GLOBAL_CONNECTIONS_TO, type FolderNames } from './Repository';
import { interpolate } from '@kit';
import strings from './strings.en.json';
import readStrings from '@kit/data/GroupNotes.strings.en.json';
import stateStrings from '@kit/states/strings.en.json';

// borealis in Acme client: another computer and realm than the booted context (atlas in Personal).
const BOREALIS = fixtureWorld.computers.find((c) => c.name === 'borealis')!;
const REALM = BOREALIS.realm_ids[0]!;
const AT: FolderAt = { target: { project: { id: BOREALIS.project_id }, container: { id: BOREALIS.id, server_name: BOREALIS.server_name } }, realm: REALM, cwd: '/home/ada/shop' };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k] ?? ''));

let sent: FixtureRequest[] = [];
async function show(o: RepoOpts = {}, at: FolderAt = AT, names: FolderNames = { computer: 'borealis' }, pinTo?: string) {
  sent = [];
  bootFixtureCore({ rules: repoRules({ ...o, onSend: (r) => sent.push(r) }) });
  // A shared-access (token) session is pinned to its realm by the page boot (core/realm.ts pin), which fixture boot leaves out.
  if (pinTo !== undefined) pin(pinTo);
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Repository at={at} names={names} /> }),
    history: createMemoryHistory({ initialEntries: ['/ai/f/shop'] }),
  });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  return router;
}
function gate(): { p: Promise<void>; open: () => void } {
  let open = () => {};
  const p = new Promise<void>((r) => { open = r; });
  return { p, open };
}
/** A changed file's row, by its whole path (its title); null while it is not listed. */
const rowOf = (path: string) => screen.queryAllByTitle(path).find((e) => e.tagName === 'BUTTON') ?? null;
const findRow = (path: string) => waitFor(() => { const e = rowOf(path); if (!e) throw new Error(`no row ${path}`); return e; });
const branchShown = () => screen.findByText('main', { selector: 'strong' });
const settle = async () => { await act(async () => { await new Promise((r) => setTimeout(r, 40)); }); };
afterEach(() => {
  cleanup();
  queryClient.clear();
  // A test that picks Global and fails midway must not leave it picked for the next one.
  pickAccountsPlace('realm');
});

describe('where the reads go', () => {
  it('each read names the folder: its computer, its realm and its path (X-Hoody-Cwd), from the folder, never the context', () => {
    for (const key of ['status', 'log', 'branches', 'identity'] as const) {
      expect(repoTable.reads[key]!.input!(AT as never)).toEqual({ target: AT.target, realm: REALM, cwd: '/home/ada/shop' });
    }
    expect(repoTable.reads.diff!.input!({ ...AT, staged: true } as never)).toEqual({ target: AT.target, realm: REALM, cwd: '/home/ada/shop', query: { staged: 'true' } });
    expect(repoTable.reads.diff!.input!({ ...AT, staged: false } as never)).toEqual({ target: AT.target, realm: REALM, cwd: '/home/ada/shop', query: {} });
  });
  it('a folder that is not one leaves the status read idle (not sent, not failed)', async () => {
    bootFixtureCore({ rules: repoRules() });
    const wrap = ({ children }: { children: ReactNode }) => <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
    for (const bad of [{ ...AT, realm: 'all' }, { ...AT, cwd: 'shop' }, null]) {
      const { result, unmount } = renderHook(() => useRepoStatus(bad), { wrapper: wrap });
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      expect([result.current.fetchStatus, result.current.status]).toEqual(['idle', 'pending']);
      unmount();
    }
  });
  it('every route takes the folder (cwd) and a realm', () => {
    for (const r of Object.values(repoTable.reads)) expect([r.route.cwd, r.route.realm, r.route.method]).toEqual([true, 'realm', 'GET']);
  });
  it('a folder must be an absolute path on a named computer in one realm or global (never All realms)', () => {
    expect(folderOk(AT)).toBe(true);
    expect(folderOk({ ...AT, realm: 'global' })).toBe(true);
    for (const bad of [{ ...AT, cwd: 'shop' }, { ...AT, cwd: '' }, { ...AT, realm: 'all' }, { ...AT, realm: '' }, { ...AT, target: { project: { id: 'p' }, container: { id: '' } } }]) expect(folderOk(bad)).toBe(false);
    expect(folderOk(null)).toBe(false);
  });
  it('the tab reads the folder computer on the wire; a folder that is not one reads nothing', async () => {
    await show();
    await branchShown();
    expect(sent.length).toBeGreaterThan(0);
    expect([FIXTURE_TARGET.container.id, FIXTURE_REALM]).not.toEqual([BOREALIS.id, REALM]);
    // The realm rides the URL core builds after the fixture's view of the request (core/kit.ts): the input test above proves it.
    for (const r of sent) expect([r.path, r.target?.container.id]).toEqual([r.path, BOREALIS.id]);
    cleanup();
    await show({}, { ...AT, cwd: 'relative' });
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(sent).toEqual([]);
  });
});

describe('the Repository tab', () => {
  it('while the diffs are pending the tab claims nothing; one diff alone is never shown as the change', async () => {
    for (const first of ['staged', 'unstaged'] as const) {
      const u = gate(), st = gate();
      await show({ unstagedGate: u.p, stagedGate: st.p });
      await branchShown();
      await settle();
      expect(screen.queryByText(strings['changes.none'])).toBeNull();
      await act(async () => { (first === 'staged' ? st : u).open(); });
      await settle();
      expect(rowOf(first === 'staged' ? 'src/helpers.ts' : 'src/app.ts')).toBeNull();
      expect(screen.queryByText(strings['changes.none'])).toBeNull();
      await act(async () => { (first === 'staged' ? u : st).open(); });
      await findRow('src/helpers.ts');
      expect(rowOf('src/app.ts')).not.toBeNull();
      cleanup();
      queryClient.clear();
    }
  });
  it.each(['staged', 'unstaged'] as const)('Read again: while the diffs read again nothing old mixes with new, %s answering first', async (first) => {
    const user = userEvent.setup();
    // Before: app.ts unstaged, nothing staged. Then it is staged outside: unstaged empty, staged holds it.
    let after = false;
    let u = gate(), st = gate();
    u.open(); st.open();
    await show({
      unstagedGate: () => u.p,
      stagedGate: () => st.p,
      diffs: () => (after ? { unstaged: '', staged: UNSTAGED_DIFF } : { unstaged: UNSTAGED_DIFF, staged: '' }),
    });
    await findRow('src/app.ts');
    after = true;
    u = gate(); st = gate();
    await user.click(screen.getByRole('button', { name: strings['repo.refresh'] }));
    await act(async () => { (first === 'staged' ? st : u).open(); });
    await settle();
    expect(screen.queryByText(strings['changes.none'])).toBeNull();
    expect(rowOf('src/app.ts')).toBeNull();
    await act(async () => { (first === 'staged' ? u : st).open(); });
    await findRow('src/app.ts');
    within(rowOf('src/app.ts')!).getByText(strings['changes.group.staged']);
  });
  it('a picked file’s diff goes away when a later diff read fails', async () => {
    const user = userEvent.setup();
    let failing = false;
    await show({ diffs: () => { if (failing) throw new Error('down'); return { unstaged: UNSTAGED_DIFF, staged: STAGED_DIFF }; } });
    await user.click(await findRow('src/app.ts'));
    await screen.findByRole('region', { name: fill(strings['changes.diffOf'], { path: 'src/app.ts' }) });
    failing = true;
    await user.click(screen.getByRole('button', { name: strings['repo.refresh'] }));
    await waitFor(() => expect(screen.queryByRole('region', { name: fill(strings['changes.diffOf'], { path: 'src/app.ts' }) })).toBeNull());
  });
  it('Read again reads the changes too: a file changed since shows', async () => {
    const user = userEvent.setup();
    let changed = false;
    await show({ clean: true, diffs: () => (changed ? { unstaged: UNSTAGED_DIFF, staged: '' } : { unstaged: '', staged: '' }) });
    await screen.findByText(strings['changes.none']);
    changed = true;
    await user.click(screen.getByRole('button', { name: strings['repo.refresh'] }));
    await findRow('src/app.ts');
    expect(screen.queryByText(strings['changes.none'])).toBeNull();
  });
  it('Read again on History reads the log again', async () => {
    const user = userEvent.setup();
    await show();
    await branchShown();
    await user.click(screen.getByRole('radio', { name: new RegExp(strings['repo.history']) }));
    await screen.findByText('Read the port from the environment');
    const before = sent.filter((r) => r.path.endsWith('/github/log')).length;
    await user.click(screen.getByRole('button', { name: strings['repo.refresh'] }));
    await waitFor(() => expect(sent.filter((r) => r.path.endsWith('/github/log')).length).toBe(before + 1));
  });
  it('a merge conflict section shows as its own file, kind Merge conflict', async () => {
    await show({ conflicts: 1, diffs: () => ({ unstaged: 'diff --cc src/app.ts\nindex 1,2..0\n--- a/src/app.ts\n+++ b/src/app.ts\n@@@ -1 -1 +1,3 @@@\n++<<<<<<< HEAD\n++=======\n++>>>>>>> theirs\n', staged: '' }) });
    await findRow('src/app.ts');
    within(rowOf('src/app.ts')!).getByText(strings['changes.kind.U']);
    expect(screen.queryByText(strings['changes.none'])).toBeNull();
  });
  it('a file with spaces and no ---/+++ lines shows; the change is never read as none', async () => {
    await show({ diffs: () => ({ unstaged: 'diff --git a/assets/my logo.png b/assets/my logo.png\nBinary files a/assets/my logo.png and b/assets/my logo.png differ\n', staged: '' }) });
    await findRow('assets/my logo.png');
    expect(screen.queryByText(strings['changes.none'])).toBeNull();
  });
  it.each(['changes', 'history', 'branches'] as const)('an account failure on the %s read after a good status keeps its typed words and way out', async (view) => {
    const user = userEvent.setup();
    await show({ readsAccount: 'token_invalid' });
    await branchShown();
    if (view !== 'changes') await user.click(screen.getByRole('radio', { name: new RegExp(strings[view === 'history' ? 'repo.history' : 'repo.branches']) }));
    await screen.findByText(strings['account.title']);
    screen.getByText(strings['account.token_invalid']);
    expect(screen.getByRole('link', { name: strings['account.open'] }).getAttribute('href')).toBe(connectionsHref(AT));
  });
  it('the recovery always names the folder’s computer: Repository takes it', async () => {
    await show({ readsAccount: 'not_linked' });
    await screen.findByText(strings['account.title']);
    screen.getByText(new RegExp(fill(strings['account.where'], { computer: 'borealis', realm: REALM }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  });
  it('the failure\'s body is its cause alone; where it is fixed stays in sight as a band after it', async () => {
    await show({ readsAccount: 'not_linked' }, AT, { computer: 'borealis', realm: 'Acme client' });
    await screen.findByText(strings['account.title']);
    const where = fill(strings['account.where'], { computer: 'borealis', realm: 'Acme client' });
    // The state's own sentence is the cause, and only it: the computer to choose is not in it.
    const cause = screen.getByText(strings['account.not_linked']);
    expect(cause.closest('p')!.textContent).toBe(strings['account.not_linked']);
    // The computer to choose is a band of its own, shown at once (Open Connections picks the place, never the computer).
    const band = screen.getByText(where).closest('[role="status"]');
    expect(band).not.toBeNull();
    expect(band!.contains(cause)).toBe(false);
    expect(cause.closest('p')!.contains(band)).toBe(false);
    // A pinned session's Global folder: the reason it cannot be fixed here is in sight too, with no button.
    cleanup(); queryClient.clear();
    await show({ account: 'token_invalid' }, { ...AT, realm: 'global' }, { computer: 'borealis' }, REALM);
    await screen.findByText(strings['account.title']);
    expect(screen.getByText(strings['account.where.pinned']).closest('[role="status"]')).not.toBeNull();
    // Read again (the store is unreadable for now) has no place to fix: no band.
    cleanup(); queryClient.clear();
    await show({ readsAccount: 'store_unavailable' });
    await screen.findByText(strings['account.title']);
    expect(screen.queryByText(/top bar/)).toBeNull();
  });
  it('a Global folder\'s account failure has an Open Connections BUTTON with no href; pressing it picks Global and goes to All realms', async () => {
    const user = userEvent.setup();
    pickAccountsPlace('realm');
    const place = renderHook(() => useAccountsPlace());
    expect(place.result.current.picked).toBe('realm');
    const router = await show({ account: 'token_invalid' }, { ...AT, realm: 'global' }, { computer: 'borealis' });
    await screen.findByText(strings['account.title']);
    // No link to copy or open in a new tab: the place is memory, so the control is a button.
    expect(screen.queryByRole('link', { name: strings['account.open'] })).toBeNull();
    const btn = screen.getByRole('button', { name: strings['account.open'] });
    expect(btn.getAttribute('href')).toBeNull();
    expect(btn.closest('a')).toBeNull();
    screen.getByText(new RegExp(fill(strings['account.where.global'], { computer: 'borealis' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    // Drawing the button changes nothing; the press does.
    expect(place.result.current.picked).toBe('realm');
    await user.click(btn);
    expect(place.result.current.picked).toBe('global');
    await waitFor(() => expect(router.state.location.pathname).toBe('/ai/connections'));
    expect(router.state.location.search).toEqual({ open_realm: 'all' });
    place.unmount();
    pickAccountsPlace('realm');
    // store_unavailable keeps its Read again in Global too.
    cleanup(); queryClient.clear();
    await show({ account: 'store_unavailable' }, { ...AT, realm: 'global' }, { computer: 'borealis' });
    await screen.findByText(strings['account.title']);
    screen.getByRole('button', { name: strings['repo.refresh'] });
  });
  it('a shared-access session pinned to one realm cannot reach Global: a Global folder shows plain words and no button; pinned to every realm and the unpinned path offer the button', async () => {
    await show({ account: 'token_invalid' }, { ...AT, realm: 'global' }, { computer: 'borealis' }, REALM);
    await screen.findByText(strings['account.title']);
    await screen.findByText(strings['account.where.pinned']);
    screen.getByText(strings['account.global.token_invalid']);
    expect(screen.queryByRole('button', { name: strings['account.open'] })).toBeNull();
    expect(screen.queryByRole('link', { name: strings['account.open'] })).toBeNull();
    expect(document.body.textContent).not.toContain('Connections opens');
    // Pinned to every realm (an access key with no realm limit): its agent calls send the realm each names (core
    // kit.ts agentRealm), as an account session's do, so Connections offers Global and so does the folder: the button.
    cleanup(); queryClient.clear();
    await show({ account: 'token_invalid' }, { ...AT, realm: 'global' }, { computer: 'borealis' }, 'all');
    await screen.findByText(strings['account.title']);
    screen.getByRole('button', { name: strings['account.open'] });
    expect(screen.queryByText(strings['account.where.pinned'])).toBeNull();
    // The unpinned session, same folder: the button and the Connections words (the test above), not the pinned words.
    cleanup(); queryClient.clear();
    await show({ account: 'token_invalid' }, { ...AT, realm: 'global' }, { computer: 'borealis' });
    await screen.findByText(strings['account.title']);
    screen.getByRole('button', { name: strings['account.open'] });
    expect(screen.queryByText(strings['account.where.pinned'])).toBeNull();
    // A realm folder in a pinned session keeps its link (unchanged).
    cleanup(); queryClient.clear();
    await show({ account: 'not_linked' }, AT, { computer: 'borealis', realm: 'Acme client' }, REALM);
    await screen.findByText(strings['account.title']);
    expect(screen.getByRole('link', { name: strings['account.open'] }).getAttribute('href')).toBe(`/ai/connections?open_realm=${REALM}`);
  });
  it.each(['not_linked', 'account_missing', 'token_invalid', 'token_forbidden', 'store_corrupt'] as const)('a Global folder\'s %s says only the cause, never "in Settings → Connections" (the button and the words after it give the way)', async (kind) => {
    await show({ account: kind }, { ...AT, realm: 'global' }, { computer: 'borealis' });
    await screen.findByText(strings['account.title']);
    screen.getByText(strings[`account.global.${kind}`]);
    expect(strings[`account.global.${kind}`]).not.toMatch(/Connections/);
    expect(screen.queryByText(strings[`account.${kind}`])).toBeNull();
    expect(document.body.textContent).not.toMatch(/in Settings → Connections/);
    screen.getByText(new RegExp(fill(strings['account.where.global'], { computer: 'borealis' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  });
  it('account recovery goes to the folder’s realm and names its computer, not the top bar’s', async () => {
    await show({ account: 'not_linked' }, AT, { computer: 'borealis', realm: 'Acme client' });
    await screen.findByText(strings['account.title']);
    const link = screen.getByRole('link', { name: strings['account.open'] });
    expect(link.getAttribute('href')).toBe(`/ai/connections?open_realm=${REALM}`);
    expect(REALM).not.toBe(FIXTURE_REALM);
    screen.getByText(new RegExp(fill(strings['account.where'], { computer: 'borealis', realm: 'Acme client' }).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    // Global has a button (its place is memory), not a link; any other value has no way there either.
    for (const realm of ['global', '', 'all', 'Global', REALM.toUpperCase(), REALM.slice(1)]) expect(connectionsHref({ ...AT, realm })).toBe('');
    expect(GLOBAL_CONNECTIONS_TO).toBe('/ai/connections?open_realm=all');
  });
  it('a realm folder\'s link goes to its realm and picks the realm place, even after Global was picked', async () => {
    const user = userEvent.setup();
    // Global stays picked across realms: the link must not land on it, or a token linked there
    // would serve Global, not the folder's realm.
    pickAccountsPlace('global');
    const place = renderHook(() => useAccountsPlace());
    await show({ account: 'not_linked' }, AT, { computer: 'borealis', realm: 'Acme client' });
    await screen.findByText(strings['account.title']);
    const link = screen.getByRole('link', { name: strings['account.open'] });
    expect(link.getAttribute('href')).toBe(`/ai/connections?open_realm=${REALM}`);
    screen.getByText(strings['account.not_linked']);
    // Drawing the link changes nothing, nor does a modified click (another tab, which starts on the realm place); the press does.
    expect(place.result.current.picked).toBe('global');
    await user.keyboard('{Control>}'); await user.click(link); await user.keyboard('{/Control}');
    expect(place.result.current.picked).toBe('global');
    await user.click(link);
    expect(place.result.current.picked).toBe('realm');
    // Off Apple a Meta click opens no other tab: it is this tab's click, and it picks.
    pickAccountsPlace('global');
    await user.keyboard('{Meta>}'); await user.click(link); await user.keyboard('{/Meta}');
    expect(place.result.current.picked).toBe('realm');
    // From the keyboard too.
    pickAccountsPlace('global');
    link.focus();
    // The pick lands on keydown: in the browser the anchor's click (and the hash route) comes before keyup.
    await user.keyboard('{Enter>}');
    expect(place.result.current.picked).toBe('realm');
    await user.keyboard('{/Enter}');
    expect(place.result.current.picked).toBe('realm');
    // Ctrl+Enter (another tab, off Apple) keeps this tab's pick.
    pickAccountsPlace('global');
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(place.result.current.picked).toBe('global');
    expect(link.getAttribute('href')).toBe(`/ai/connections?open_realm=${REALM}`);
    place.unmount();
  });
  it('says where the branch stands and when it was read, and explains that it is this computer’s own view, never a check with GitHub', async () => {
    await show();
    await branchShown();
    screen.getByText(new RegExp(`^${fill(strings['repo.read'], { time: '' }).trim()} \\d{1,2}[:.]\\d{2}`));
    await userEvent.click(screen.getByRole('button', { name: new RegExp(fill(strings['repo.both'], { behind: fill(strings['repo.toFetch'], { count: 2 }), ahead: fill(strings['repo.toSend'], { count: 1 }) })) }));
    expect(await screen.findByText(strings['repo.localHelp'])).toBeInTheDocument();
  });
  it('a detached head is labelled so', async () => {
    await show({ detached: true });
    await screen.findByText(strings['repo.noBranch']);
  });
  it('the first file with lines to read opens by itself', async () => {
    await show();
    await screen.findByRole('region', { name: fill(strings['changes.diffOf'], { path: 'src/app.ts' }) });
  });
  it('lists each changed file once with what happened to it, and shows the change of the pressed one', async () => {
    const user = userEvent.setup();
    await show();
    await findRow('src/app.ts');
    for (const path of ['src/app.ts', 'docs/old.md', 'src/helpers.ts', 'assets/logo.png']) expect(screen.queryAllByTitle(path).filter((e) => e.tagName === 'BUTTON')).toHaveLength(1);
    within(rowOf('src/app.ts')!).getByText('+2');
    within(rowOf('docs/old.md')!).getByText(strings['changes.kind.D']);
    within(rowOf('src/helpers.ts')!).getByText(strings['changes.group.staged']);
    await user.click(rowOf('src/helpers.ts')!);
    await screen.findByText(fill(strings['changes.renamedFrom'], { from: 'src/util.ts' }));
    await user.click(rowOf('assets/logo.png')!);
    await screen.findByText(strings['changes.binaryWhy']);
    await user.click(rowOf('src/app.ts')!);
    const block = await screen.findByRole('region', { name: fill(strings['changes.diffOf'], { path: 'src/app.ts' }) });
    expect(block.textContent).toContain('start(port);');
    expect(block.textContent).not.toContain('Old notes');
  });
  it('counts the new files the computer does not name, and says when a diff is cut at the agent’s cap', async () => {
    await show({ truncated: true });
    await screen.findByText(fill(strings['changes.fresh_one'], { count: 1 }));
    await screen.findByText(strings['changes.truncated']);
  });
  it('a clean checkout says no changes', async () => {
    await show({ clean: true });
    await screen.findByText(strings['changes.none']);
  });
  it('a failed diff read shows the table’s error with retry, never an empty list', async () => {
    await show({ diffFails: true });
    await screen.findByRole('button', { name: /try again|retry/i });
    expect(screen.queryByText(strings['changes.none'])).toBeNull();
    // Half a list would read as the whole change: the staged files that did load are not shown either.
    expect(rowOf('src/helpers.ts')).toBeNull();
  });
  it('History and Branches', async () => {
    const user = userEvent.setup();
    await show();
    await branchShown();
    await user.click(screen.getByRole('radio', { name: new RegExp(strings['repo.history']) }));
    await screen.findByText('Read the port from the environment');
    screen.getByText('a1b2c3d');
    screen.getByText(strings['history.note']);
    await user.click(screen.getByRole('radio', { name: new RegExp(strings['repo.branches']) }));
    await screen.findByText('try-port');
    screen.getByText('origin/main');
    screen.getByText(strings['branches.current']);
    screen.getByText(strings['branches.noUpstream']);
  });
  it('a repository with no commits yet says so', async () => {
    const user = userEvent.setup();
    await show({ noCommits: true });
    await branchShown();
    await user.click(screen.getByRole('radio', { name: new RegExp(strings['repo.history']) }));
    await screen.findByText(strings['history.empty']);
  });
  it('not a repository', async () => {
    await show({ none: true });
    await screen.findByText(strings['repo.none.title']);
    expect(screen.getByText(interpolate(strings['repo.none.body'], { computer: 'borealis' }))).toBeInTheDocument();
    expect(screen.queryByText('main', { selector: 'strong' })).toBeNull();
  });
  it.each(ACCOUNT_FAILURES)('the account failure %s shows its own words and the way out, never the agent text', async (kind) => {
    await show({ account: kind });
    await screen.findByText(strings['account.title']);
    screen.getByText(strings[`account.${kind}`]);
    if (kind === 'store_unavailable') {
      expect(screen.queryByRole('link', { name: strings['account.open'] })).toBeNull();
      screen.getByRole('button', { name: strings['repo.refresh'] });
    } else {
      expect(screen.getByRole('link', { name: strings['account.open'] }).getAttribute('href')).toBe(connectionsHref(AT));
    }
    expect(screen.queryByText(strings['repo.failed.title'])).toBeNull();
  });
  it('another failure is not an account failure: Couldn’t read, and retry reads again', async () => {
    const user = userEvent.setup();
    await show({ statusFails: true });
    await screen.findByText(strings['repo.failed.title']);
    // The computer answered with a failure of its own: the kit's sentence for it, never "did not answer".
    expect(screen.queryByText(/did not answer/)).toBeNull();
    expect(screen.getByText(readStrings['read.service'])).toBeInTheDocument();
    expect(screen.queryByText(strings['account.title'])).toBeNull();
    const before = sent.filter((r) => r.path.endsWith('/github/status')).length;
    await user.click(screen.getByRole('button', { name: /try again|retry/i }));
    await waitFor(() => expect(sent.filter((r) => r.path.endsWith('/github/status')).length).toBeGreaterThan(before));
  });
  it.each([
    ['its agent\'s own no (403)', agentError(403, 'forbidden'), readStrings['read.refused']],
    ['the computer\'s own password (401)', agentError(401, 'AUTH_REQUIRED'), readStrings['read.password']],
  ])('the computer refuses the read, %s: says so, never that the Hub\'s sign-in ended', async (_what, statusFails, words) => {
    await show({ statusFails });
    await screen.findByText(strings['repo.failed.title']);
    expect(screen.getByText(words)).toBeInTheDocument();
    for (const wrong of [stateStrings['err.signedOut'], stateStrings['err.forbidden']]) expect(screen.queryByText(wrong)).toBeNull();
  });
  it('Read again reads the status again', async () => {
    const user = userEvent.setup();
    await show();
    await branchShown();
    const before = sent.filter((r) => r.path.endsWith('/github/status')).length;
    await user.click(screen.getByRole('button', { name: strings['repo.refresh'] }));
    await waitFor(() => expect(sent.filter((r) => r.path.endsWith('/github/status')).length).toBe(before + 1));
  });
});
