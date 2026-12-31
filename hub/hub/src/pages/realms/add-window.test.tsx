// The window "Add computers" of a realm: its button counts what it would send, not what was once picked. A picked computer that
// goes meanwhile (deleted, or added to the realm elsewhere) leaves the field, the names and the button's number together.
import { useState } from 'react';
import { beforeEach, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { realmSends, resetRealmsWorld } from './fixtures';
import { option, T } from './new-realm.testkit';
import page from './page';
import { AddWindow } from './parts/MoveWindow';
import strings from './strings.en.json';
import { useRealmWorld } from './account';

/** The window over the page's own world, for its first realm with a computer to add; the button takes computers away by name. */
function Host() {
  const world = useRealmWorld();
  const [gone, setGone] = useState<readonly string[]>([]);
  const rows = world.picker.rows;
  const room = world.rooms?.find((r) => (rows?.filter((c) => !c.realms.includes(r.id)).length ?? 0) >= 2);
  if (!rows || !room) return null;
  const left = rows.filter((c) => !c.realms.includes(room.id)).map((c) => c.name);
  return (
    <>
      <output data-testid="names">{left.join('|')}</output>
      <button type="button" data-testid="one-goes" onClick={() => setGone((g) => [...g, left[g.length]!])}>one goes</button>
      <AddWindow world={{ ...world, picker: { ...world.picker, rows: rows.filter((c) => !gone.includes(c.name)) } }} room={room} onClose={() => undefined} />
    </>
  );
}
const go = (count: number) => (count === 1 ? strings['add.go_one'] : strings['add.go_other']).replace('{{count}}', String(count));

beforeEach(() => resetRealmsWorld());

it('says how many it adds; a picked computer that goes meanwhile is out of the number, and with none left the button is off', async () => {
  await renderPage({ ...page, load: () => Promise.resolve({ default: Host }) }, { path: '/realms' });
  const names = (await screen.findByTestId('names', undefined, { timeout: T })).textContent!.split('|');
  const win = await screen.findByRole('dialog', { name: strings['add.title'] }, { timeout: T });
  await userEvent.click(within(win).getByRole('button', { name: new RegExp(strings['summary.computers']) }));
  for (const n of names.slice(0, 2)) await userEvent.click(await option(n));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0), { timeout: T });
  expect(within(win).getByRole('button', { name: go(2) })).toBeEnabled();
  await userEvent.click(within(win).getByRole('button', { name: strings['summary.names'].replace('{{n}}', '2') }));
  expect(within(within(win).getByRole('list', { name: strings['summary.picked'] })).getAllByRole('listitem').map((x) => x.textContent)).toEqual(expect.arrayContaining(names.slice(0, 2)));

  // The host's button lies behind the window: pressed directly, as a refresh would come.
  const goes = screen.getByTestId('one-goes');
  goes.click();
  expect(await within(win).findByRole('button', { name: go(1) })).toBeEnabled();
  goes.click();
  const off = await within(win).findByRole('button', { name: new RegExp(`^${strings['add.none']}`) });
  expect(off.matches(':disabled, [aria-disabled="true"]')).toBe(true);
  expect(realmSends).toEqual([]);
});
