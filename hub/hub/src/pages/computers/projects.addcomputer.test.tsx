// Projects > "Add a computer to <project>": the computer is made in the project the person pressed, never in the account's
// default one. In All realms, in one realm, when the full list comes late, and for a copy; a project picked by hand wins.
import { answers, fixtureWorld, reply, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import type * as Data from './data';
import { computers, copySends } from './fixtures';
import page from './page';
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

/** Presses Add a computer at that project (its card's button, or its row menu's item) and gives the form. */
async function add(name: string, realm: string, rules?: FixtureRule[]): Promise<HTMLElement> {
  await renderPage(page, { path: '/computers/projects', realm, ...(rules ? { rules } : {}) });
  const row = (await screen.findByText(name, { selector: 'strong' }, { timeout: 40000 })).closest('[data-row-id]') as HTMLElement;
  const inCard = within(row).queryByRole('button', { name: strings['proj.addTo'].replace('{{name}}', name) });
  if (inCard) await userEvent.click(inCard);
  else {
    await userEvent.click(within(row).getByRole('button', { name: 'Row actions' }));
    await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitem', { name: new RegExp(strings['proj.add']) }));
  }
  return screen.findByRole('dialog', { name: strings['create.title'] }, SLOW);
}
const picker = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) });
/** The project list opened once it holds the default project, so nothing about the list is still to come. */
async function openPicker(d: HTMLElement, holds: string): Promise<HTMLElement> {
  await userEvent.click(picker(d));
  const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
  await userEvent.type(within(panel).getByRole('searchbox'), holds);
  await within(panel).findByRole('radio', { name: holds }, SLOW);
  return panel;
}
/** The first Escape empties the search, the second one closes the list. */
async function closePicker(): Promise<void> {
  await userEvent.keyboard('{Escape}');
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['field.project'] })).toBeNull(), SLOW);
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
    expect(within(panel).getByRole('radio', { name: home.name })).not.toBeChecked();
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
    await userEvent.click(within(panel).getByRole('radio', { name: home.name }));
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
    await userEvent.click(within(within(d).getByRole('radiogroup', { name: strings['create.copyFrom'] })).getByRole('radio', { name: new RegExp(`^${src.name}`) }));
    const go = within(d).getByRole('button', { name: strings['copyd.go'] });
    await waitFor(() => expect(go).not.toHaveAttribute('aria-disabled', 'true'), SLOW);
    await userEvent.click(go);
    await waitFor(() => expect(copySends).toHaveLength(1), SLOW);
    expect(copySends[0]).toMatchObject({ target_project_id: other.id });
  }, 120000);
});
