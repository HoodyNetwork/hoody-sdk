// A folder dropped on Files can't be uploaded: the plan says so, alone and beside files, and only the files are offered.
import { beforeAll, beforeEach, expect, it } from 'vitest';
import { fireEvent, renderPage, screen, within } from '@app/testing';
import { hostEnv } from '@core';
import { resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import us from './Upload.strings.en.json';
import { resetUploads } from './uploadRun';

beforeAll(async () => { await import('./view'); }, 120_000);
beforeEach(() => { resetFiles(); resetUploads(); hostEnv().local?.clear?.(); });

/** Drops things on /tmp as the browser hands them over: a folder is a file entry that says it is a directory. */
async function drop(things: readonly { file: File; dir: boolean }[]) {
  await renderPage(page, { path: `/files?a=atlas.00a1&ap=${encodeURIComponent('/tmp')}` });
  const pane = await screen.findByRole('region', { name: strings['pane.a'] });
  await within(pane).findByText(strings['empty.title']);
  const box = pane.querySelector('[data-drop-frame]') as HTMLElement;
  const dataTransfer = {
    types: ['Files'], files: things.map((x) => x.file),
    items: things.map((x) => ({ kind: 'file', getAsFile: () => x.file, webkitGetAsEntry: () => ({ isFile: !x.dir, isDirectory: x.dir }) })),
  };
  fireEvent.dragOver(box, { dataTransfer });
  fireEvent.drop(box, { dataTransfer });
  return within(await screen.findByRole('dialog'));
}
const HOLIDAY = { file: new File([], 'holiday'), dir: true };

it('a folder alone: the plan says it can\'t be uploaded, and there is nothing to send', async () => {
  const d = await drop([HOLIDAY]);
  expect(await d.findByText(us['bad.folders'])).toBeInTheDocument();
  expect(d.getByRole('button', { name: us.primary_other.replace('{{count}}', '0') })).toBeDisabled();
});

it('a folder with a file: the file is offered, and the plan says the folder is left out', async () => {
  const d = await drop([HOLIDAY, { file: new File(['abc'], 'notes.txt'), dir: false }]);
  expect(await d.findByRole('button', { name: us.primary_one.replace('{{count}}', '1') })).toBeInTheDocument();
  expect(d.getByText(us['bad.folders'])).toBeInTheDocument();
});

it('files alone: not a word about folders', async () => {
  const d = await drop([{ file: new File(['abc'], 'notes.txt'), dir: false }]);
  expect(await d.findByRole('button', { name: us.primary_one.replace('{{count}}', '1') })).toBeInTheDocument();
  expect(d.queryByText(us['bad.folders'])).toBeNull();
});
