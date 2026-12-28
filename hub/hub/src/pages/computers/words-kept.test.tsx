// Vitest: the forms of a computer's tabs (variables, another exit, a firewall rule, a person, a snapshot, its label, a new
// computer from it, storage and its folder) ask before an address of this page on another tab takes what was typed; an
// untouched one goes at once.
import { afterEach } from 'vitest';
import { keepsWords, press, typed, WAIT } from '@app/testing.kept';
import { cleanup, screen, within } from '@app/testing';
import { answers, reply } from '@core';
import kitStrings from '@kit/strings.en.json';
import { storageStrings as storage } from '../files/links';
import page from './page';
import access from './parts/AccessDrawer.strings.en.json';
import { envRoutes } from './parts/Env.pure';
import env from './parts/Env.strings.en.json';
import exit from './parts/ExitIp.strings.en.json';
import firewall from './parts/Firewall.strings.en.json';
import snapshots from './snapshots/strings.en.json';

afterEach(() => cleanup());

const ATLAS = '/computers?sel=atlas.00a1';
const NETWORK = `${ATLAS}&tab=network`;
const BACKUPS = `${ATLAS}&tab=backups`;
const STORAGE = `${ATLAS}&tab=storage`;
const starts = (label: string) => new RegExp(`^${label.split('{{')[0]!.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').trim()}`);
const variable = typed(env['env.add.key'].replace('{{n}}', '1'), 'KEPT');
/** The first row's ⋯ menu of the table called `table`, then its item. */
const rowItem = async (table: string, item: string | RegExp) => {
  const [first] = await within(await screen.findByRole('table', { name: table }, WAIT)).findAllByRole('button', { name: kitStrings['table.rowActions'] }, WAIT);
  await press('button', kitStrings['table.rowActions'], first!.closest<HTMLElement>('[data-row-id]')!);
  await press('menuitem', item);
};

keepsWords(page, [
  {
    what: 'a new variable', at: ATLAS, without: NETWORK, title: starts(env['env.drawer']),
    open: { rules: [reply(envRoutes.read, answers.ok({ data: { environment_vars: { TZ: 'UTC' }, values_redacted: false, synced: true, env_sync: { pending: false } } }))] },
    enter: () => press('button', env['env.edit']), holds: variable.holds,
    // The form has no empty row of its own: one is added first.
    fill: async (d) => {
      await press('button', env['env.add.more'], d);
      await variable.fill(d);
    },
  },
  {
    what: 'another exit', at: NETWORK, without: ATLAS, title: exit['exit.form.title'], open: { state: 'netDirect' },
    enter: () => press('button', exit['exit.change']), ...typed(starts(exit['exit.form.host']), 'proxy.example.com'),
  },
  { what: 'a firewall rule', at: NETWORK, without: ATLAS, title: firewall['fw.form.addTitle'], enter: () => press('button', starts(firewall['fw.add'])), ...typed(starts(firewall['fw.form.description'])) },
  {
    what: 'a new person', at: `${ATLAS}&tab=permissions`, without: ATLAS, title: access['acc.p.formPerson'],
    enter: async () => {
      await screen.findByText(/^Now:/, undefined, WAIT);
      await press('radio', starts(access['acc.people']));
      await press('button', access['acc.p.addPerson']);
    },
    ...typed(starts(access['acc.p.name']), 'Ana Lopez'),
  },
  {
    what: 'a snapshot', at: BACKUPS, without: ATLAS, title: snapshots['take.title'],
    enter: async () => {
      await screen.findByRole('table', { name: snapshots['snap.list'] }, WAIT);
      await press('button', snapshots['take.go'], document.getElementById('snapshots') ?? undefined);
    },
    ...typed(starts(snapshots['field.snapName']), 'kept-1', true),
  },
  { what: "a snapshot's label", at: BACKUPS, without: ATLAS, title: starts(snapshots['rename.title']), enter: () => rowItem(snapshots['snap.list'], starts(snapshots['snap.row.rename'])), ...typed(starts(snapshots['field.label'])) },
  {
    what: 'a new computer from a snapshot', at: BACKUPS, without: ATLAS, title: starts(snapshots['from.title']),
    enter: () => rowItem(snapshots['snap.list'], starts(snapshots['snap.row.new'])), ...typed(starts(snapshots['field.name']), 'kept-1', true),
  },
  { what: 'new storage', at: STORAGE, without: ATLAS, title: storage.add, enter: () => press('button', storage.add), ...typed(starts(storage['f.access_key_id']), 'AKIDEXAMPLE') },
  {
    what: 'storage being opened as a folder', at: STORAGE, without: ATLAS, title: / as a folder$/, open: { state: 'storageRows' },
    enter: () => rowItem(storage['backends.title'], starts(storage['row.mountName'])), ...typed(starts(storage['mount.label'])),
  },
]);
