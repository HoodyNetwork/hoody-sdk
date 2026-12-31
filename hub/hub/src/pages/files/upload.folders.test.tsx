// A folder dropped on Files goes with its files, each at its own place in it: the plan names them, and says what is left out.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { fireEvent, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { hostEnv } from '@core';
import { resetFiles, sentChanges } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import us from './Upload.strings.en.json';
import { resetUploads } from './uploadRun';

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => { resetFiles(); resetUploads(); hostEnv().local?.clear?.(); });

type Thing = File | { readonly folder: string; readonly has: readonly Thing[] };
/** A thing as the browser hands it over: a file entry, or a folder whose reader answers its content once and then nothing. */
const entryOf = (x: Thing, at = ''): unknown => (x instanceof File
  ? { isFile: true, isDirectory: false, name: x.name, fullPath: `${at}/${x.name}`, file: (ok: (f: File) => void) => ok(x) }
  : { isFile: false, isDirectory: true, name: x.folder, fullPath: `${at}/${x.folder}`,
      createReader: () => { let left = x.has.map((y) => entryOf(y, `${at}/${x.folder}`)); return { readEntries: (ok: (e: unknown[]) => void) => { const now = left; left = []; ok(now); } }; } });
/** Drops things on /tmp. */
async function drop(things: readonly Thing[], at = '/tmp', state = 'many') {
  await renderPage(page, { state, path: `/files?a=atlas.00a1&ap=${encodeURIComponent(at)}` });
  const pane = await screen.findByRole('region', { name: strings['pane.a'] });
  const box = await waitFor(() => { const el = pane.querySelector('[data-drop-frame]'); expect(el).not.toBeNull(); return el as HTMLElement; });
  const files = things.map((x) => (x instanceof File ? x : new File([], x.folder)));
  const dataTransfer = { types: ['Files'], files, items: things.map((x, i) => ({ kind: 'file', getAsFile: () => files[i], webkitGetAsEntry: () => entryOf(x) })) };
  fireEvent.dragOver(box, { dataTransfer });
  fireEvent.drop(box, { dataTransfer });
  return within(await screen.findByRole('dialog'));
}
const file = (name: string) => new File(['abc'], name);
const HOLIDAY: Thing = { folder: 'holiday', has: [file('list.txt'), { folder: 'day 1', has: [file('sea.txt')] }] };
const go = (n: number) => (n === 1 ? us.primary_one : us.primary_other).replace('{{count}}', String(n));

it('a folder goes with its files, each into its own place in it', async () => {
  const d = await drop([HOLIDAY]);
  await userEvent.click(await d.findByRole('button', { name: go(2) }));
  await waitFor(() => expect([...sentChanges].sort()).toEqual(['upload:/tmp/holiday/day 1/sea.txt', 'upload:/tmp/holiday/list.txt']));
});

it('a folder with a file beside it: both are in one plan', async () => {
  const d = await drop([HOLIDAY, file('notes.txt')]);
  expect(await d.findByRole('button', { name: go(3) })).toBeInTheDocument();
  expect(d.getByText('holiday/day 1/sea.txt')).toBeInTheDocument();
});

it('an empty folder beside files is left out, and the plan says so; alone it leaves nothing to send', async () => {
  const d = await drop([{ folder: 'holiday', has: [file('list.txt'), { folder: 'later', has: [] }] }]);
  expect(await d.findByRole('button', { name: go(1) })).toBeInTheDocument();
  expect(d.getByText(us['folders.empty'])).toBeInTheDocument();
});

it('nothing but an empty folder: nothing to send', async () => {
  const d = await drop([{ folder: 'later', has: [] }]);
  expect(await d.findByText(us['folders.nothing'])).toBeInTheDocument();
  expect(d.getByRole('button', { name: go(0) })).toBeDisabled();
});

it('a folder whose name is there already gets a number, all of it; nothing goes into the one there', async () => {
  const d = await drop([{ folder: 'documents', has: [file('a.txt'), file('b.txt')] }], '/home/ada', 'placesHome');
  expect(await d.findByText(us['choice.keepFolder'])).toBeInTheDocument();
  await userEvent.click(d.getByRole('button', { name: go(2) }));
  await waitFor(() => expect([...sentChanges].sort()).toEqual(['upload:/home/ada/documents-1/a.txt', 'upload:/home/ada/documents-1/b.txt']));
});
