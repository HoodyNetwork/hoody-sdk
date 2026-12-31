// Projects > "Add a computer to <project>": the computer is made in the project the person pressed, never in the account's
// default one. In All realms, in one realm, when the full list comes late, and for a copy; a project picked by hand wins.
import { answers, fixtureWorld, reply, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pickOption } from './create.testkit';
import type * as Data from './data';
import { computers, copySends } from './fixtures';
import page from './page';
import { pressAddTo } from './projects.testing';
import { routes } from './routes';
import strings from './strings.en.json';

const sent = vi.hoisted(() => ({ calls: [] as { project: string }[] }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const m = { mutateAsync: (v: { project: string }) => (sent.calls.push(v), Promise.resolve({ outcome: 'done' as const })) };
  return { ...real, useCreate: () => m };
});

const SLOW = { timeout: 20000 };
const REALM = fixtureWorld.projects[0]!.realm;
const id = (i: number) => String(i).padStart(24, '0');
const wire = (i: number, alias: string, isDefault = false) => ({ id: id(i), alias, color: '#3B82F6', realm_ids: [REALM], is_default: isDefault, user_id: fixtureWorld.account.id });
type Wire = ReturnType<typeof wire>;
/** The projects list, 100 a page; every page after the first waits for `later`. */
const list = (rows: readonly Wire[], later?: Promise<void>): FixtureRule => reply(routes.projects, async (req) => {
  const n = Number(req.query.page ?? 1);
  if (n > 1) await later;
  return answers.ok({ data: { projects: rows.slice((n - 1) * 100, n * 100), pagination: { total: rows.length, page: n, limit: 100, totalPages: Math.ceil(rows.length / 100) } } });
});

/** Presses New computer at that project and gives the form. */
async function add(name: string, realm: string, rules?: FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/computers/projects', realm, ...(rules ? { rules } : {}) });
  await pressAddTo(name);
  return screen.findByRole('dialog', { name: strings['create.title'] }, SLOW);
}
/** The project field: its "?" beside it ends in the same word. */
const picker = (d: HTMLElement): HTMLElement => {
  const field = within(d).getAllByRole('button', { name: new RegExp(`${strings['field.project']}$`) }).find((b) => b.hasAttribute('data-pick-field'));
  if (!field) throw new Error('no project field');
  return field;
};
const listOpen = () => screen.queryByRole('dialog', { name: strings['field.project'] });
/** A project's row: its name, then how many computers it has. */
const rowOf = (panel: HTMLElement, name: string) => within(panel).findByRole('option', { name: new RegExp(`^${name}( |$)`) }, SLOW);
/** The project list opened once it holds the default project, so nothing about the list is still to come. */
async function openPicker(d: HTMLElement, holds: string): Promise<HTMLElement> {
  await userEvent.click(picker(d));
  const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
  // A short list has no search box.
  const search = within(panel).queryByRole('combobox');
  if (search) await userEvent.type(search, holds);
  await rowOf(panel, holds);
  return panel;
}
/** With a search typed the first Escape empties it and the second one closes the list; without, the first one closes it. */
async function closePicker(): Promise<void> {
  await userEvent.keyboard('{Escape}');
  await new Promise((r) => setTimeout(r, 100));
  if (listOpen()) await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(listOpen()).toBeNull(), SLOW);
}
async function send(d: HTMLElement): Promise<string> {
  const go = within(d).getByRole('button', { name: strings['create.go'] });
  await waitFor(() => expect(go).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
  await userEvent.click(go);
  await waitFor(() => expect(sent.calls).toHaveLength(1), SLOW);
  return sent.calls[0]!.project;
}

describe('Projects: Add a computer to a project that is not the default one', () => {
  const home = fixtureWorld.projects.find((p) => p.is_default)!;
  const other = fixtureWorld.projects.find((p) => !p.is_default)!;
  beforeEach(() => { sent.calls = []; copySends.length = 0; });

  it('All realms: the form says the pressed project, and the computer is made there', async () => {
    const d = await add(other.name, 'all');
    const panel = await openPicker(d, home.name);
    expect(await rowOf(panel, home.name)).toHaveAttribute('aria-selected', 'false');
    await closePicker();
    expect(picker(d)).toHaveTextContent(other.name);
    expect(await send(d)).toBe(other.id);
  }, 120000);

  it('one realm that holds the default project too: the pressed project stays', async () => {
    const d = await add('Shop', REALM, [list([wire(1, 'Shop'), wire(2, 'Old default', true)])]);
    await openPicker(d, 'Old default');
    await closePicker();
expect(picker(d)).toHaveTextContent('Shop');
    expect(await send(d)).toBe(id(1));
  }, 120000);

  it('the default project comes with a later page of the list: the pressed project stays', async () => {
    let answer = () => {};
    const later = new Promise<void>((res) => { answer = res; });
    const rows = [wire(0, 'A shop'), ...Array.from({ length: 248 }, (_, i) => wire(i + 1, `Project ${i + 1}`)), wire(249, 'Old default', true)];
    const d = await add('A shop', 'all', [list(rows, later)]);
    await waitFor(() => expect(picker(d)).toHaveTextContent('A shop'), SLOW);
    answer();
    await openPicker(d, 'Old default');
    await closePicker();
expect(picker(d)).toHaveTextContent('A shop');
    expect(await send(d)).toBe(id(0));
  }, 120000);

  it('a project then picked by hand wins, the default one too', async () => {
    const d = await add(other.name, 'all');
    const panel = await openPicker(d, home.name);
    await userEvent.click(await rowOf(panel, home.name));
    await waitFor(() => expect(picker(d)).toHaveTextContent(home.name));
    expect(await send(d)).toBe(home.id);
  }, 120000);

  it('an untouched form closes without a question', async () => {
    const d = await add(other.name, 'all');
    await openPicker(d, home.name);
    await closePicker();
await userEvent.click(within(d).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['create.title'] })).toBeNull(), SLOW);
  }, 120000);

  it('a copy made from there lands in the pressed project, not in its source\'s', async () => {
    const src = computers.find((c) => c.project_id === home.id)!;
    const d = await add(other.name, 'all');
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(`^${strings['create.fromCopy']}`) }));
    await pickOption(d, strings['create.copyFrom'], src.name);
    const go = within(d).getByRole('button', { name: strings['copyd.go'] });
    await waitFor(() => expect(go).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    await userEvent.click(go);
    await waitFor(() => expect(copySends).toHaveLength(1), SLOW);
    expect(copySends[0]).toMatchObject({ target_project_id: other.id });
  }, 120000);
});
