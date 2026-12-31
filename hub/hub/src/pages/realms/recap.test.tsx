// What the New realm window says once it is made: the saved name and colour, and only the computers confirmed in the realm.
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetRealmsWorld } from './fixtures';
import { create, named, pick, T } from './new-realm.testkit';
import page from './page';
import strings from './strings.en.json';

const [ATLAS, BOREALIS, CEDAR] = fixtureWorld.computers;
if (!ATLAS || !BOREALIS || !CEDAR) throw new Error('fixture computers');

/** A fact's value by its label, inside `root`. */
const fact = (root: HTMLElement, label: string) => {
  const term = within(root).getByText(label, { selector: 'dt' });
  const value = term.nextElementSibling ?? term.parentElement?.nextElementSibling;
  if (!value) throw new Error(`no value for ${label}`);
  return value as HTMLElement;
};
const doneSection = async (title: string) => (await screen.findByRole('heading', { name: title }, { timeout: T })).closest('section') as HTMLElement;

beforeEach(() => resetRealmsWorld());

describe('the window says which computers are picked', () => {
  it('names them in its closed field, with how many; one taken out again is gone from it', async () => {
    await renderPage(page, { path: '/realms/new' });
    await pick(ATLAS.name, BOREALIS.name, CEDAR.name);
    const field = () => within(screen.getByRole('dialog', { name: strings.title })).getByRole('button', { name: new RegExp(strings['summary.computers']) });
    for (const c of [ATLAS, BOREALIS, CEDAR]) expect(field()).toHaveTextContent(c.name);
    expect(field()).toHaveTextContent('3 chosen');
    // Pressed once more in the list, a computer is taken out.
    await pick(BOREALIS.name);
    expect(field()).toHaveTextContent(ATLAS.name);
    expect(field()).not.toHaveTextContent(BOREALIS.name);
    expect(field()).toHaveTextContent('2 chosen');
  });

  it('opens every name under the field before Create; one picked needs no such button', async () => {
    await renderPage(page, { path: '/realms/new' });
    await pick(ATLAS.name);
    const more = (n: number) => screen.queryByRole('button', { name: strings['summary.names'].replace('{{n}}', String(n)) });
    expect(more(1)).toBeNull();
    await pick(BOREALIS.name, CEDAR.name);
    expect(more(3)).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(more(3)!);
    const list = screen.getByRole('list', { name: strings['summary.picked'] });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(expect.arrayContaining([ATLAS.name, BOREALIS.name, CEDAR.name]));
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
  });
});

describe('the window says what was made', () => {
  it('a computer that joined is listed by name, with the realm\'s name and colour', async () => {
    await renderPage(page, { path: '/realms/new', state: 'computerHeld' });
    await named('Studio');
    await userEvent.click(screen.getByRole('radio', { name: strings['color.pink'] }));
    await pick(ATLAS.name);
    await create();
    const done = await doneSection(strings['done.ok'].replace('{{name}}', 'Studio'));
    expect(fact(done, strings['summary.name'])).toHaveTextContent('Studio');
    expect(fact(done, strings['summary.color'])).toHaveTextContent(strings['color.pink']);
    expect(fact(done, strings['done.joined'])).toHaveTextContent(ATLAS.name);
  });

  it('a refused computer is left out: Computers added says None, and the count line says it is not in the realm', async () => {
    await renderPage(page, { path: '/realms/new', state: 'computerRefused' });
    await named('Studio');
    await pick(ATLAS.name);
    await create();
    const done = await doneSection(strings['done.made'].replace('{{name}}', 'Studio'));
    expect(fact(done, strings['done.joined'])).toHaveTextContent(strings['done.joinedNone']);
    expect(fact(done, strings['done.joined'])).not.toHaveTextContent(ATLAS.name);
    expect(within(done).getByText(strings['count.refused_one'].replace('{{count}}', '1'))).toBeInTheDocument();
  });

  it('mixed ends: only the computer that joined is listed; the unknown and the refused ones keep their count lines', async () => {
    await renderPage(page, { path: '/realms/new', state: 'computerMixed' });
    await named('Studio');
    await pick(ATLAS.name, BOREALIS.name, CEDAR.name);
    await create();
    const done = await doneSection(strings['done.made'].replace('{{name}}', 'Studio'));
    const joined = fact(done, strings['done.joined']);
    await waitFor(() => expect(within(done).getByText(strings['count.unknown_one'].replace('{{count}}', '1'))).toBeInTheDocument(), { timeout: T });
    expect(joined.textContent?.trim()).toBe(ATLAS.name);
    expect(joined).not.toHaveTextContent(BOREALIS.name);
    expect(joined).not.toHaveTextContent(CEDAR.name);
    expect(within(done).getByText(strings['count.refused_one'].replace('{{count}}', '1'))).toBeInTheDocument();
  });

  it('only unknown ends: Computers added says None, beside the line that it may have been added', async () => {
    await renderPage(page, { path: '/realms/new', state: 'computerUnknown' });
    await named('Studio');
    await pick(ATLAS.name);
    await create();
    const done = await doneSection(strings['done.made'].replace('{{name}}', 'Studio'));
    await waitFor(() => expect(within(done).getByText(strings['count.unknown_one'].replace('{{count}}', '1'))).toBeInTheDocument(), { timeout: T });
    expect(fact(done, strings['done.joined'])).toHaveTextContent(strings['done.joinedNone']);
    expect(fact(done, strings['done.joined'])).not.toHaveTextContent(ATLAS.name);
  });
});
