// "Where" as a choice in New folder, Copy, Move and Download from a link: the shown folder is preset, another folder or computer can be
// chosen, it is made there and the page stays where it is, with a way to go there.
/* eslint-disable no-restricted-globals -- a link download is kept in browser storage: each case starts without one from the case before */
// drawn: the two choosers open from the row and what they answer stands in it
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { act } from '@testing-library/react';
import { toastQueue } from '@kit/states/Toast.store';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findDialog } from '@app/testing.either';
import { exists, resetFiles, sentChanges } from '../fixtures';
import { resetLinksForTest } from '../link/data';
import { closeLink } from '../transfers/testing';
import page from '../page';
import fs from '../strings.en.json';

const WAIT = { timeout: 15_000 };
const nameField = (d: HTMLElement) => within(d).getByRole('textbox', { name: fs['name.label'] });
const place = (d: HTMLElement) => within(within(d).getByRole('group', { name: 'Where' })).getAllByRole('button');
const create = (d: HTMLElement) => within(d).getByRole('button', { name: fs['action.create'] });
const press = async (of: () => HTMLElement) => { await waitFor(() => expect(of()).toBeEnabled(), WAIT); await userEvent.click(of()); };
/** Types a path into the open chooser. */
const typePath = async (path: string) => { const box = await screen.findByRole('combobox', { name: /search, or type a path/ }, WAIT); await userEvent.clear(box); await userEvent.type(box, path); };
const choose = async (field: () => HTMLElement, path: string) => {
  await press(field);
  await typePath(path);
  await press(() => screen.getByRole('button', { name: `Choose ${path}` }));
  await waitFor(() => expect(field()).toHaveTextContent(path), WAIT);
};

beforeAll(async () => { await import('../view'); }, 120_000);
beforeEach(() => { resetFiles(); resetLinksForTest(); localStorage.clear(); for (const x of toastQueue().visibleToasts) toastQueue().close(x.key); });

/** The notices shown now (drawn by the shell, which is not here). */
const said = () => toastQueue().visibleToasts.map((x) => x.content);
const saysOnce = async (words: string) => {
  await waitFor(() => expect(said().map((x) => x.title.replace(/[\u2066-\u2069]/gu, ''))).toEqual([words]), WAIT);
  expect(said()[0]!.action!.label).toBe('Open folder');
};

describe('Copy and Move: another folder than the one it opened with', () => {
  const open = async (how: RegExp) => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Fhome%2Fada&b=atlas.00a1&bp=%2Ftmp' });
    const list = within(await screen.findByRole('region', { name: fs['pane.a'] }, { timeout: 30_000 }));
    await userEvent.click(within(await list.findByRole('row', { name: /notes\.txt/ }, WAIT)).getByRole('button', { name: /actions|more/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: how }));
    const d = await findDialog({}, WAIT);
    return { d, to: () => within(d).getByRole('group', { name: 'To' }) };
  };

  it.each([['copy', /^Copy to ./, 'Copy'], ['move', /^Move to ./, 'Move']] as const)('%s goes there and only there, and says so', async (kind, item, label) => {
    const { d, to } = await open(item);
    await choose(() => within(to()).getByRole('button'), '/home/ada/projects');
    expect(await within(to()).findByTitle('/home/ada/projects/notes.txt')).toBeInTheDocument();
    await press(() => within(d).getByRole('button', { name: label }));
    await waitFor(() => expect(sentChanges).toEqual([`${kind}:/home/ada/notes.txt>/home/ada/projects/notes.txt`]), WAIT);
    await saysOnce(`${kind === 'copy' ? 'Copied' : 'Moved'} notes.txt to /home/ada/projects`);
    expect(exists('/tmp/notes.txt')).toBe(false);
  }, 90_000);

  it('the folder it is in now is refused, with the reason', async () => {
    const { to } = await open(/^Move to ./);
    await press(() => within(to()).getByRole('button'));
    await typePath('/home/ada');
    expect((await screen.findAllByText('This is the folder it is in now. Open another one.', {}, WAIT)).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /^Choose / })).toBeDisabled();
  }, 90_000);
});

describe('Download from a link to another computer', () => {
  it.each([
    ['linkBusyAlways', 'big.iso waits: too many downloads are running on borealis. This tab sends it again by itself.'],
    ['linkLostNone', 'big.iso may be on its way to /tmp on borealis. Look there before you send it again.'],
  ] as const)('%s: it is said, with the way there', async (state, words) => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Ftmp&win=files-a-link', state, realm: 'all' });
    const d = await findDialog({}, WAIT);
    await press(() => place(d)[0]!);
    await userEvent.click(await screen.findByRole('option', { name: /borealis/ }, WAIT));
    await waitFor(() => expect(place(d)[0]).toHaveTextContent('borealis'), WAIT);
    await choose(() => place(d)[1]!, '/tmp');
    await userEvent.click(within(d).getByLabelText('Link'));
    await userEvent.paste('https://downloads.example/big.iso');
    await press(() => within(d).getByRole('button', { name: 'Download' }));
    await saysOnce(words);
    await closeLink(d);
  }, 90_000);

  it('one that waits in another folder of the same computer is said by the page alone', async () => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Ftmp&win=files-a-link', state: 'linkBusyAlways' });
    const d = await findDialog({}, WAIT);
    await choose(() => place(d)[1]!, '/home/ada');
    await userEvent.click(within(d).getByLabelText('Link'));
    await userEvent.paste('https://downloads.example/big.iso');
    await press(() => within(d).getByRole('button', { name: 'Download' }));
    await closeLink(d);
    expect(await screen.findByText('1 download running', undefined, WAIT)).toBeInTheDocument();
    expect(said()).toEqual([]);
  }, 90_000);
});

describe('New folder: where', () => {
  const PATH = '/files?a=atlas.00a1&ap=%2Ftmp&win=files-a-mkdir';

  it('opens on the name, with the shown folder preset', async () => {
    await renderPage(page, { path: PATH });
    const d = await findDialog({}, WAIT);
    await waitFor(() => expect(nameField(d)).toHaveFocus(), WAIT);
    expect(place(d)[0]).toHaveTextContent('atlas');
    expect(place(d)[1]).toHaveTextContent('/tmp');
  }, 60_000);

  it('makes it in the chosen folder, says where, and leaves the page where it was', async () => {
    const r = await renderPage(page, { path: PATH });
    const d = await findDialog({}, WAIT);
    await choose(() => place(d)[1]!, '/home/ada');
    await userEvent.type(nameField(d), 'made-there');
    await press(() => create(d));
    await saysOnce('made-there was created in /home/ada on atlas');
    expect(exists('/home/ada/made-there')).toBe(true);
    expect(exists('/tmp/made-there')).toBe(false);
    const shown = () => (r.router.state.location.search as Record<string, string>).ap;
    expect(shown()).toBe('/tmp');
    act(() => { said()[0]!.action!.onAction(); });
    await waitFor(() => expect(shown()).toBe('/home/ada'), WAIT);
  }, 90_000);

  it('a name the chosen folder has already is refused before anything is sent', async () => {
    await renderPage(page, { path: PATH });
    const d = await findDialog({}, WAIT);
    await choose(() => place(d)[1]!, '/home/ada');
    await userEvent.type(nameField(d), 'projects');
    await waitFor(() => expect(nameField(d)).toBeInvalid(), WAIT);
    expect(create(d)).toBeDisabled();
    expect(sentChanges).toEqual([]);
  }, 90_000);

  it('a folder that cannot be read is said in the row, and nothing can be made there', async () => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Ftmp&win=files-a-mkdir' });
    const d = await findDialog({}, WAIT);
    await press(() => place(d)[1]!);
    // There, but refused: Enter takes it, at once or after the chooser said it can't be opened.
    await typePath('/root');
    const box = () => screen.queryByRole('combobox', { name: /search, or type a path/ });
    const anyway = () => screen.queryByRole('button', { name: /use it anyway/i });
    await waitFor(async () => {
      if (box() !== null && anyway() === null) await userEvent.type(box()!, '{Enter}');
      expect(box() === null || anyway() !== null).toBe(true);
    }, WAIT);
    if (anyway()) await userEvent.click(anyway()!);
    await waitFor(() => expect(place(d)[1]).toHaveTextContent('/root'), WAIT);
    await userEvent.type(nameField(d), 'x');
    expect(await within(d).findByText("This folder can't be read now, so nothing can be put in it.", {}, WAIT)).toBeInTheDocument();
    expect(create(d)).toBeDisabled();
  }, 90_000);
});
