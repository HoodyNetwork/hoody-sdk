// A note into a chosen section: the rules (who may add, what a move answers), and the page over its sample Notes.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, screen, userEvent, waitFor, within } from '@app/testing';
import { renderPage } from '@app/testing';
import type { Api } from './api';
import { createGuard, moveGuard } from './logic';
import page from './page';
import { makeSection, moveAnswer, moveNote, parseSections, sectionNamed, whoOf } from './sections';
import strings from './strings.en.json';
import type { Computer, Section } from './types';

const ME = { userId: 'a1b2c3d4e5f6a7b8c9d0e1f2', notebookId: 'b2c3d4e5f6a7b8c9d0e1f2a3', role: 'collaborator' };
const A = 'c3d4e5f6a7b8c9d0e1f2a3b4';
const B = 'd3d4e5f6a7b8c9d0e1f2a3b4';
const OURS = '0123456789abcdef01234508';
const C = { id: 'x', projectId: 'p', name: 'atlas', state: 'running' } as Computer;
const api = (o: Partial<Api>): Api => ({ load: async () => null, send: async () => ({ ok: false, err: {} }), node: async () => ({ ok: false, err: {} }), download: async () => 'saved', ...o });
const refused = (status: number, code: string) => ({ ok: false as const, err: { kind: status === 403 ? 'private' : 'bad_request', status, code, data: { code, message: 'x' } } });

describe('the rules', () => {
  it('a section takes a note from its editors and admins; without a place in it the role in the notebook counts', () => {
    const node = (id: string, collaborators: unknown, visibility?: string) => ({ id, type: 'section', name: id === A ? 'One' : 'Two', collaborators, visibility });
    expect(parseSections({ nodes: [node(A, { [ME.userId]: 'viewer' }), node(B, {}, 'public'), { id: 'bad', type: 'section' }, { id: B, type: 'page' }] }, ME))
      .toEqual([{ id: A, name: 'One', canAdd: false, open: false }, { id: B, name: 'Two', canAdd: true, open: true }]);
    expect(parseSections({ nodes: [node(A, {})] }, { ...ME, role: 'guest' })![0]!.canAdd).toBe(false);
    expect(parseSections({}, ME)).toBeNull();
  });

  it('two sections of one name are never told apart by a guess', () => {
    const s = (id: string, name: string): Section => ({ id, name, canAdd: true, open: true });
    expect(sectionNamed([s(A, 'Work'), s(B, 'Work')], 'Work')).toBeUndefined();
    expect(sectionNamed([s(A, 'Work'), s(B, 'Home')], 'Home')?.id).toBe(B);
  });

  it('the guards admit a section with its name only, and a move with a place only', () => {
    expect(createGuard({ id: OURS, type: 'section', attributes: { name: 'Ideas' } })).toBe(true);
    expect(createGuard({ id: OURS, type: 'section', attributes: { name: 'Ideas', visibility: 'public' } })).toBe(false);
    expect(createGuard({ id: OURS, type: 'section', parentId: A, attributes: { name: 'Ideas' } })).toBe(false);
    expect(moveGuard({ parentId: A, fromParentId: B, dryRun: true })).toBe(true);
    expect(moveGuard({ parentId: A, dryRun: false })).toBe(false);
    expect(moveGuard({ fromParentId: A })).toBe(false);
  });

  it('a section whose answer was lost is read back, and the same id goes out again', async () => {
    const lost = { ok: false as const, err: { kind: 'unreachable', pending: true } };
    const there = { ok: true as const, body: { id: OURS, type: 'section' } };
    expect((await makeSection(api({ addSection: async () => lost, node: async () => there }), C, 'nb', 'Ideas', OURS)).k).toBe('ok');
    expect((await makeSection(api({ addSection: async () => lost }), C, 'nb', 'Ideas', OURS)).k).toBe('unknown');
    expect((await makeSection(api({ addSection: async () => refused(409, 'bad_request'), node: async () => there }), C, 'nb', 'Ideas', OURS)).k).toBe('ok');
    expect((await makeSection(api({ addSection: async () => refused(403, 'forbidden') }), C, 'nb', 'Ideas', OURS)).k).toBe('cant');
  });

  it('a move says each refusal of Notes, and a lost answer is read back', async () => {
    expect(moveAnswer(refused(409, 'node_moved')).k).toBe('again');
    expect(moveAnswer(refused(409, 'threads_stay')).k).toBe('threads');
    expect(moveAnswer(refused(403, 'forbidden')).k).toBe('cant');
    expect(moveAnswer(refused(404, 'not_found')).k).toBe('gone');
    expect(moveAnswer({ ok: true, body: {} }).k).toBe('unknown');
    const move = async () => ({ ok: false as const, err: { pending: true } });
    expect((await moveNote(api({ move, node: async () => ({ ok: true, body: { id: OURS, parentId: A } }) }), C, 'nb', OURS, { parentId: A })).k).toBe('ok');
    expect((await moveNote(api({ move, node: async () => ({ ok: true, body: { id: OURS, parentId: B } }) }), C, 'nb', OURS, { parentId: A })).k).toBe('unknown');
  });

  it('names at most three people, and counts the ones without a name', () => {
    const names = { a: 'Ana', b: 'Ben', c: 'Cem', d: 'Dana' };
    expect(whoOf(['a', 'b', 'c'], names, 'me', 'you')).toEqual({ named: ['Ana', 'Ben', 'Cem'], more: 0 });
    expect(whoOf(['a', 'b', 'c', 'd'], names, 'me', 'you')).toEqual({ named: ['Ana', 'Ben'], more: 2 });
    expect(whoOf(['me', 'x'], names, 'me', 'you')).toEqual({ named: ['you'], more: 1 });
    expect(whoOf(['x', 'y'], names, 'me', 'you')).toEqual({ named: [], more: 2 });
  });
});

const WAIT = { timeout: 8000 };
let menu: HTMLElement;
beforeEach(() => {
  menu = document.createElement('div');
  menu.innerHTML = '<div data-menu-head="notes"></div><div data-menu-below="notes"></div>';
  document.body.append(menu);
});
afterEach(() => { cleanup(); menu.remove(); });
/** The first computer's folders, in the list by folder. */
const inMenu = () => within(within(menu).getByRole('region', { name: 'atlas' }));
const byFolder = async () => {
  await userEvent.click(await within(menu).findByRole('radio', { name: strings['list.folders'] }, WAIT));
  await within(menu).findByRole('region', { name: 'atlas' }, WAIT);
};
const pick = async (d: HTMLElement, name: string) => {
  await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['col.section']) }));
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(`^${name}`) }, WAIT));
};

describe('the page', () => {
  it('the "+" of a section opens New note with that section, and the note goes into it', async () => {
    await renderPage(page, { state: 'default', path: '/notes' });
    await byFolder();
    await userEvent.click(await inMenu().findByRole('button', { name: 'New note in Projects' }, WAIT));
    const d = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
    expect(within(d).getByText(/It goes into Projects on atlas/)).toBeInTheDocument();
    await userEvent.type(within(d).getByRole('textbox', { name: strings['new.field'] }), 'Restore test');
    await userEvent.click(within(d).getByRole('button', { name: strings['new.create'] }));
    await waitFor(() => expect(within(inMenu().getByRole('region', { name: 'Projects' })).getByRole('button', { name: /^Restore test/ })).toBeInTheDocument(), WAIT);
  });

  it('where one may only read, the "+" is off and says why', async () => {
    await renderPage(page, { state: 'sectionRights', path: '/notes' });
    await byFolder();
    const plus = await inMenu().findByRole('button', { name: 'New note in Projects' }, WAIT);
    expect(plus).toHaveAttribute('aria-disabled', 'true');
    expect(plus).toHaveAccessibleDescription(strings['section.readOnly']);
  });

  it('a new section is made with the note, once it has a name', async () => {
    await renderPage(page, { state: 'default', path: '/notes' });
    await byFolder();
    await userEvent.click(await inMenu().findByRole('button', { name: 'New note in Projects' }, WAIT));
    const d = await screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['new.field'] }), 'First idea');
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(strings['col.section']) }));
    await userEvent.click(await screen.findByRole('button', { name: strings['list.newSection'] }, WAIT));
    const name = await within(d).findByRole('textbox', { name: strings['section.name'] }, WAIT);
    await userEvent.click(within(d).getByRole('button', { name: strings['new.create'] }));
    expect(await within(d).findByText(strings['section.nameFirst'], undefined, WAIT)).toBeInTheDocument();
    await userEvent.type(name, 'Ideas');
    await userEvent.click(within(d).getByRole('button', { name: strings['new.create'] }));
    await waitFor(() => expect(within(inMenu().getByRole('region', { name: 'Ideas' })).getByRole('button', { name: /^First idea/ })).toBeInTheDocument(), WAIT);
  });

  const openMove = async (state: string) => {
    await renderPage(page, { state, path: '/notes?all=1' });
    const row = (await screen.findByRole('row', { name: /Weekly plan/ }, WAIT));
    await userEvent.click(within(row).getByRole('button', { name: /actions/i }));
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['move.action']) }, WAIT));
    return screen.findByRole('dialog', { name: strings['move.title'] }, WAIT);
  };

  it('Move says who loses the note before anything is sent, then moves it', async () => {
    const d = await openMove('default');
    expect(within(d).getByRole('button', { name: strings['move.go'] })).toHaveAttribute('aria-disabled', 'true');
    await pick(d, 'Personal');
    expect(await within(d).findByText('After the move, Mira and Jonas can no longer read it.', undefined, WAIT)).toBeInTheDocument();
    const said = () => within(screen.getByRole('table', { name: strings.table })).getByRole('row', { name: /Weekly plan/ });
    expect(said()).toHaveTextContent('Work');
    await userEvent.click(within(d).getByRole('button', { name: strings['move.go'] }));
    await waitFor(() => expect(said()).toHaveTextContent('Personal'), WAIT);
  });

  it('a move Notes would refuse is said at once, and Move stays off', async () => {
    const d = await openMove('moveRefused');
    await pick(d, 'Personal');
    expect(await within(d).findByText(strings['move.cant'], undefined, WAIT)).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['move.go'] })).toBeDisabled();
  });
});
