// Get a computer with more projects than one page of the list holds: the first page can be picked from at once, every other one
// is read behind it, and a search never says "no match" for a project that is not read yet. The account's default project is
// the starting pick wherever it stands.
import { answers, fixtureWorld, reply, type FixtureAnswer, type FixtureRule } from '@core';
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import kit from '@kit/pickers/PickerPanel.strings.en.json';
import picker from '@kit/pickers/ProjectPicker.strings.en.json';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const REALM = fixtureWorld.projects[0]!.realm;
const id = (i: number) => String(i).padStart(24, '0');
interface Wire { id: string; alias: string; color: string; realm_ids: string[]; is_default: boolean; user_id: string }
const wire = (i: number, more: Partial<Wire> = {}): Wire => ({ id: id(i), alias: `Project ${i}`, color: '#3B82F6', realm_ids: [REALM], is_default: false, user_id: fixtureWorld.account.id, ...more });
/** 250 projects, newest first; the oldest is the account's default one. */
const all = Array.from({ length: 250 }, (_, i) => wire(i, i === 249 ? { alias: 'Old default', is_default: true } : {}));

function projects(rows: readonly Wire[], answer?: (page: number) => Promise<FixtureAnswer | undefined> | undefined) {
  const asked: number[] = [];
  return { asked, rule: reply(routes.projects, async (req) => {
    const n = Number(req.query.page ?? 1);
    asked.push(n);
    return (await answer?.(n)) ?? answers.ok({ data: { projects: rows.slice((n - 1) * 100, n * 100), pagination: { total: rows.length, page: n, limit: 100, totalPages: Math.ceil(rows.length / 100) } } });
  }) };
}
const open = async (rules: FixtureRule[]) => {
  await renderPage(page, { path: '/computers', rules, realm: 'all' });
  await userEvent.click(await screen.findByRole('button', { name: strings['action.get'] }, { timeout: 20000 }));
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 20000 });
};
const button = (d: HTMLElement) => within(d).getByRole('button', { name: new RegExp(`${strings['field.project']}$`) });
const words = (key: keyof typeof kit, q: string) => kit[key].replace('{{q}}', q);

describe('Get a computer with more projects than one page', () => {
  it('the first page can be picked from while the rest is read; a search for a later one says "so far", then finds it', async () => {
    let answer = () => {};
    const held = new Promise<undefined>((res) => { answer = () => res(undefined); });
    const list = projects(all, (n) => (n > 1 ? held : undefined));
    const d = await open([list.rule]);
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 0'), { timeout: 20000 });
    await userEvent.click(button(d));
    const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
    expect(within(panel).getByText(kit['pp.moreLoading'])).toBeInTheDocument();
    await userEvent.type(within(panel).getByRole('searchbox', { name: picker.search }), 'Project 237');
    expect(within(panel).getByText(words('pp.noMatchYet', 'Project 237'))).toBeInTheDocument();
    answer();
    await userEvent.click(await within(panel).findByRole('radio', { name: 'Project 237' }, { timeout: 20000 }));
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 237'));
    // One read of the page's own first page, then one walk: no page is asked for twice in it.
    expect(list.asked.filter((n) => n === 2)).toHaveLength(1);
    expect(list.asked.filter((n) => n === 3)).toHaveLength(1);
  }, 60000);

  it('starts on the default project although it is the last of the list', async () => {
    const d = await open([projects(all).rule]);
    await waitFor(() => expect(button(d)).toHaveTextContent('Old default'), { timeout: 20000 });
  }, 60000);

  it('a project the person picked stays when the default one is read later', async () => {
    let answer = () => {};
    const held = new Promise<undefined>((res) => { answer = () => res(undefined); });
    const d = await open([projects(all, (n) => (n > 1 ? held : undefined)).rule]);
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 0'), { timeout: 20000 });
    await userEvent.click(button(d));
    const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
    await userEvent.click(within(panel).getByRole('radio', { name: 'Project 5' }));
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 5'));
    answer();
    // The later pages are in: the default project can be found now, and the pick is still the person's.
    await userEvent.click(button(d));
    const again = await screen.findByRole('dialog', { name: strings['field.project'] });
    await userEvent.type(within(again).getByRole('searchbox', { name: picker.search }), 'Old default');
    expect(await within(again).findByRole('radio', { name: 'Old default' }, { timeout: 20000 })).not.toBeChecked();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 5'));
  }, 60000);

  it('the later pages cannot be read: the first ones stay, and Try again brings the others', async () => {
    let broken = true;
    const list = projects(all, async (n) => (n === 2 && broken ? answers.refused(500, 'SERVER_ERROR') : undefined));
    const d = await open([list.rule]);
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 0'), { timeout: 20000 });
    await userEvent.click(button(d));
    const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
    await within(panel).findByText(kit['pp.moreError'], {}, { timeout: 20000 });
    expect(within(panel).getByRole('radio', { name: 'Project 99' })).toBeInTheDocument();
    broken = false;
    await userEvent.click(within(panel).getByRole('button', { name: /try again/i }));
    await userEvent.type(within(panel).getByRole('searchbox', { name: picker.search }), 'Project 237');
    await within(panel).findByRole('radio', { name: 'Project 237' }, { timeout: 20000 });
  }, 60000);

  it('one page of projects is the whole list: no other page is asked for', async () => {
    const list = projects(all.slice(0, 40));
    const d = await open([list.rule]);
    await waitFor(() => expect(button(d)).toHaveTextContent('Project 0'), { timeout: 20000 });
    await userEvent.click(button(d));
    const panel = await screen.findByRole('dialog', { name: strings['field.project'] });
    await userEvent.type(within(panel).getByRole('searchbox', { name: picker.search }), 'Project 237');
    expect(within(panel).getByText(words('pp.noMatch', 'Project 237'))).toBeInTheDocument();
    expect(list.asked.every((n) => n === 1)).toBe(true);
  }, 60000);
});
