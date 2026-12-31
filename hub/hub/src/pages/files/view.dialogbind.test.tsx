// Vitest: New folder, Rename, Download from link and a row's Copy are bound to the folder they were opened on. When the pane shows another folder of the
// same computer (Back, Forward, a crumb), the dialog closes, Back to the first folder does not bring it back, and
// nothing is sent to either folder (AGENTS.md "Attempts bind to their target").
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetFiles, sentChanges } from './fixtures';
import { linkSends } from './link/fixtures';
import ls from './link/link.strings.en.json';
import ks from '@kit/overlays/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const FIRST = { timeout: 30_000 } as const;
const ADA = `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}`;
const PROJECTS = `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada/projects')}`;
const pane = () => screen.findByRole('region', { name: strings['pane.a'] }, FIRST);
const table = async () => within(await pane()).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) }, FIRST);
const dialog = () => screen.findByRole('dialog');
/** Typed text is never dropped unasked: the window asks first, and only Discard lets the pane go on. */
const discard = async () => userEvent.click(await screen.findByRole('button', { name: ks.discard }));
/** A window has an address, so Back to it opens it again: anew, on its own folder, with nothing of what was discarded. */
const anew = (typed: string) => { expect(screen.queryByDisplayValue(typed)).toBeNull(); };

beforeAll(async () => {
  await import('./view');
}, 120_000);
beforeEach(() => resetFiles());

describe('folder dialogs keep the folder they were opened on', () => {
  it('Rename closes when the pane moves to another folder, and Back does not reopen it', async () => {
    const { router } = await renderPage(page, { path: ADA });
    const r = await within(await table()).findByRole('row', { name: /notes\.txt/ });
    await userEvent.click(within(r).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: strings['action.rename'] }));
    const d = await dialog();
    const field = within(d).getByRole('textbox', { name: strings['name.label'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'todo.txt');

    act(() => router.history.push(PROJECTS));
    await discard();
    await waitFor(() => expect(router.state.location.search).toMatchObject({ ap: '/home/ada/projects' }));
    await within(await table()).findByRole('row', { name: /README\.md/ });
    expect(screen.queryByRole('dialog')).toBeNull();

    act(() => router.history.back());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ ap: '/home/ada', win: 'files-a-rename' }));
    anew('todo.txt');
    expect(sentChanges).toEqual([]);
  }, 60_000);

  it('New folder closes when the pane moves to another folder; nothing is made in either', async () => {
    const { router } = await renderPage(page, { path: ADA });
    await table();
    await userEvent.click(screen.getByRole('button', { name: strings['action.newFolder'] }));
    const d = await dialog();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['name.label'] }), 'drafts');

    act(() => router.history.push(PROJECTS));
    await discard();
    await within(await table()).findByRole('row', { name: /README\.md/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sentChanges).toEqual([]);
  }, 60_000);

  it('Download from link closes when the pane moves to another folder; nothing is sent to either', async () => {
    const { router } = await renderPage(page, { path: ADA });
    await table();
    await userEvent.click((await screen.findAllByRole('button', { name: strings['action.more'] }))[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: `${ls.action}…` }));
    const d = await dialog();
    await userEvent.click(within(d).getByLabelText(ls['field.link']));
    await userEvent.paste('https://example.com/big%20file.iso');

    act(() => router.history.push(PROJECTS));
    await discard();
    await within(await table()).findByRole('row', { name: /README\.md/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => router.history.back());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ win: 'files-a-link' }));
    anew('https://example.com/big%20file.iso');
    expect(linkSends).toEqual([]);
  }, 60_000);

  it("a row's Copy closes when its pane moves to another folder; nothing is copied from either", async () => {
    const two = `${ADA}&panes=two&b=atlas.00a1&bp=${encodeURIComponent('/tmp')}`;
    const { router } = await renderPage(page, { path: two });
    const r = await within(await table()).findByRole('row', { name: /notes\.txt/ });
    await userEvent.click(within(r).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: /^Copy to .*tmp/ }));
    await dialog();

    act(() => router.history.push(`${PROJECTS}&panes=two&b=atlas.00a1&bp=${encodeURIComponent('/tmp')}`));
    await within(await table()).findByRole('row', { name: /README\.md/ });
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => router.history.back());
    await waitFor(() => expect(router.state.location.search).toMatchObject({ ap: '/home/ada' }));
    expect(sentChanges).toEqual([]);
  }, 60_000);
});
