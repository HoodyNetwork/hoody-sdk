// Vitest: "New VM", "Add from a link" of the Images view and the forms of a VM's Ports and Storage tabs ask before an address
// of this page without them takes what was typed; an untouched one goes at once.
import { afterEach, beforeEach, expect } from 'vitest';
import { keepsWords, press, typed, WAIT, type Filled } from '@app/testing.kept';
import { cleanup, screen, userEvent, waitFor, within } from '@app/testing';
import './fixtures'; // first: the state files below are loaded by it (an import cycle the other way round)
import { resetCreateFixtures } from './fixtures.create';
import { resetChangeFixtures } from './fixtures.ports';
import page from './page';
import strings from './strings.en.json';
import { chooseFile, fileField } from './testing.file';

beforeEach(() => {
  resetCreateFixtures();
  resetChangeFixtures();
});
afterEach(() => cleanup());

const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key]);
const VM = { vm: 'win11' };
/** A field that takes its value when it is left (a port, a size). */
const left = (role: 'textbox', name: string, text: string, first?: (d: HTMLElement) => Promise<void>): Filled => {
  const field = (d: HTMLElement) => within(d).findByRole<HTMLInputElement>(role, { name }, WAIT);
  return {
    fill: async (d) => {
      await first?.(d);
      await userEvent.clear(await field(d));
      await userEvent.type(await field(d), text);
      await userEvent.tab();
    },
    holds: async (d) => {
      await waitFor(async () => expect((await field(d)).value).toContain(text), WAIT);
    },
  };
};
/** "Insert a disc" of the empty third drive, in that drive's own menu. */
const insert = async () => {
  const drives = await screen.findByRole('list', { name: say('storage.discs.label', VM) }, WAIT);
  const row = within(drives).getByText(new RegExp(`^${say('storage.slot', { n: 3 })}`)).closest('li') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /more actions/i }));
  await press('menuitem', new RegExp(`^${strings['storage.disc.insert']}`));
};

keepsWords(page, [
  { what: 'a new VM', at: '/vms?new=1', without: '/vms', title: /^New VM/, open: { state: 'create-ok' }, ...typed(strings['create.name'], 'kept-1') },
  {
    what: 'an image from a link', at: '/vms?view=images', without: '/vms', title: strings['images.add.title'], open: { state: 'images-many' },
    enter: () => press('button', strings['images.add.open']), ...typed(new RegExp(`^${strings['images.add.url']}`), 'https://example.com/a.iso'),
  },
  {
    what: "a VM's ports", at: '/vms/win11?tab=ports', without: '/vms/win11', title: say('ports.drawer.title', VM), open: { state: 'ports-saved' },
    enter: () => press('button', strings['ports.open']),
    ...left('textbox', say('ports.row.guest', { n: 1 }), '8000', (d) => press('button', strings['ports.add'], d)),
  },
  {
    what: "a VM's disk size", at: '/vms/win11?tab=storage', without: '/vms/win11', title: say('storage.grow.title', VM), open: { state: 'storage-saved' },
    enter: () => press('button', strings['storage.grow']), ...left('textbox', strings['storage.grow.size'], '100'),
  },
  {
    what: "a disc in a VM's drive", at: '/vms/win11?tab=storage', without: '/vms/win11', title: say('storage.disc.title', { n: 3, ...VM }), open: { state: 'storage-saved' },
    enter: insert,
    fill: (d) => chooseFile(d, strings['storage.disc.path'], '/isos/kept.iso'),
    holds: async (d) => { await waitFor(async () => expect(await fileField(d, strings['storage.disc.path'])).toHaveTextContent('/isos/kept.iso'), WAIT); },
  },
]);
