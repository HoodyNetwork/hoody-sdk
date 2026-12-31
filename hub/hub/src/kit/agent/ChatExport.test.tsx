// drawn: the window's order (reading, choices, saved or refused) and its presses show only on the drawn window; the files it writes are logic tests in export/
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { boot } from '@core/test/env';
import { setIdentity } from '@core/ctx';
import { ChatExport } from './ChatExport';
import { pressed } from './ExportRows';
import { checkHide, readExport } from './export';
import { reads, source } from './export/fixtures.testdata';
import samples from './export/hide.samples.json';
import { hide, output } from './exportOutput';
import { readSelection } from './exportReads';

vi.mock('./exportReads', () => ({ readSelection: vi.fn() }));
const copy = vi.hoisted(() => vi.fn());
vi.mock('./exportHost', async () => {
  const { run } = await import('./exportJob');
  return { copyAll: copy, copyLimit: 16, canSave: true,
    writer: (batch: Parameters<typeof run>[0]) => async (job: Parameters<typeof run>[1]) => run(batch, job) };
});

const chat = { id: 's', realm: 'global', title: 'Compare prompt versions', kind: 'chat' as const,
  target: { project: { id: 'p' }, container: { id: 'c' } } };
const click = async (name: string) => userEvent.click(await screen.findByRole('button', { name }));
const read = vi.mocked(readSelection);
async function sample() {
  const api = reads([{ kind: 'text', text: 'Compare the two evaluation runs.' }]);
  api.tasks = async () => ({ items: [{ id: 'task' }] });
  const doc = await readExport({ ...source, title: chat.title }, api);
  return { docs: [doc!], unread: [] };
}
beforeEach(async () => {
  boot();
  read.mockReset().mockResolvedValue(await sample());
});
afterEach(cleanup);

it('hides the sample keys and counts only new marks', () => {
  // The samples are invented. Some write their first letter as an escape, so that no scanner takes the file for one with real keys.
  expect(checkHide(hide, samples)).toEqual([]);
  expect(hide('[hidden] sk-abcdefghijklmnop sk-1234567890abcdef').count).toBe(2);
});

it('opening starts the read and closing stops it even when a late answer arrives', async () => {
  let finish!: (batch: Awaited<ReturnType<typeof sample>>) => void;
  read.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  render(<ChatExport chats={[chat]} />);
  expect(read).not.toHaveBeenCalled();
  await click('Export');
  const [, , signal, progress] = read.mock.calls[0]!;
  act(() => progress(500));
  expect(screen.getByText(/500 messages so far/)).toBeInTheDocument();
  // Nothing to choose yet, so the window's one button closes it (the x in its head does the same).
  await userEvent.click(document.querySelector('[data-dialog-cancel]')!);
  expect(signal.aborted).toBe(true);
  await act(async () => finish(await sample()));
  expect(screen.queryByText('Save file')).toBeNull();
});

const row = (name: RegExp) => screen.findByRole('button', { name });

it('choices do not read again; format and steps are kept for the next time, the agents and the hiding start afresh', async () => {
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await userEvent.click(await row(/^Keys and passwords/));
  await userEvent.click(await screen.findByRole('switch', { name: 'Hide keys and passwords' }));
  expect(await row(/^Keys and passwords.*Not hidden/)).toBeInTheDocument();
  await userEvent.click(await row(/^Format/));
  await userEvent.click(await screen.findByRole('radio', { name: 'JSON' }));
  await userEvent.click(await row(/^Steps/));
  await userEvent.click(await screen.findByRole('switch', { name: 'Include steps and command outputs' }));
  await userEvent.click(await row(/^The agents' work.*Included, 1 agent/));
  await userEvent.click(await screen.findByRole('checkbox'));
  expect(await row(/^The agents' work.*Left out/)).toBeInTheDocument();
  expect(read).toHaveBeenCalledTimes(1);
  await click('Cancel');
  await click('Export');
  expect(await row(/^The agents' work.*Included, 1 agent/)).toBeInTheDocument();
  // Hiding is on again: the chat is searched, and this one has no key in it.
  expect(await row(/^Keys and passwords.*None found/)).toBeInTheDocument();
  expect(await row(/^Format.*JSON/)).toBeInTheDocument();
  expect(await row(/^Steps.*Left out/)).toBeInTheDocument();
});

it('an agent goes with what it started, and coming back brings the ones above it', () => {
  const a = (id: string, ...parents: string[]) => ({ id, title: id, count: 1, depth: parents.length, parents });
  const all = [a('one'), a('below', 'one'), a('two')];
  expect(pressed(all[0]!, all, [])).toEqual(['one', 'below']);
  expect(pressed(all[1]!, all, ['one', 'below', 'two'])).toEqual(['two']);
  expect(pressed(all[0]!, all, ['one'])).toEqual([]);
});

it('changing account removes the previous chat and its file actions', async () => {
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await screen.findByText('Save file');
  act(() => setIdentity({ id: 'another', banned: false }));
  expect(screen.queryByText('Save file')).toBeNull();
  expect(read.mock.calls[0]![2].aborted).toBe(true);
});

it('offers saving when the complete copy is too large', async () => {
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await click('Copy as Markdown');
  await waitFor(() => expect(screen.getByText(/Too large to copy/)).toBeInTheDocument());
  expect(copy).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Save file' })).toBeEnabled();
});

it('helpers make a ZIP and copy as one document', async () => {
  const batch = await sample();
  const choice = { helpers: true, format: 'json' as const, bulk: false, hideKeys: true };
  expect(output(batch, choice, false).name).toMatch(/\.zip$/);
  expect(JSON.parse(String(output(batch, choice, true).data)).helpers).toHaveLength(1);
  expect(output(batch, { ...choice, helpers: false }, false).name).toMatch(/\.json$/);
});

it('names the failed chat of three in the window and ZIP index', async () => {
  const batch = await sample();
  const unread = [{ title: 'Tune the parser', reason: 'This chat is too large to export here.' }];
  const partial = { docs: [...batch.docs, ...batch.docs], unread };
  read.mockResolvedValueOnce(partial);
  render(<ChatExport bulk chats={[chat, { ...chat, id: 'b' }, { ...chat, id: 'c' }]} />);
  await click('Export');
  expect(await screen.findByText(/Tune the parser · This chat is too large/)).toBeInTheDocument();
  const zip = output(partial, { helpers: true, format: 'md', bulk: true, hideKeys: true }, false);
  const contents = new TextDecoder().decode(zip.data as Uint8Array);
  expect(contents).toContain('index.md');
  expect(contents).toContain('Tune the parser');
});

it('closing the window gives the focus back to the button that opened it', async () => {
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await screen.findByRole('button', { name: 'Save file' });
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toHaveFocus());
});

it('Try again reads the same chat after a failed read', async () => {
  read.mockRejectedValueOnce(new Error('offline'));
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await click('Try again');
  expect(await screen.findByRole('button', { name: 'Save file' })).toBeEnabled();
  expect(read.mock.calls.map(([selection]) => selection)).toEqual([[chat], [chat]]);
});

it('says what to do when the answer cannot be read, and does not blame the connection', async () => {
  read.mockRejectedValueOnce(Object.assign(new Error('Invalid chat response'), { name: 'UnreadableAnswer' }));
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  expect(await screen.findByText(/Try again, or copy the details for support\./)).toBeInTheDocument();
  expect(screen.queryByText(/connection/)).toBeNull();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  await click('Details');
  expect(await screen.findByRole('button', { name: 'Copy details for support' })).toBeEnabled();
});

it('copy keeps every character of a long code example', async () => {
  const text = 'x'.repeat(200_001) + 'last token';
  const doc = await readExport(source, reads([{ kind: 'text', text }]));
  const result = output({ docs: [doc!], unread: [] }, { format: 'json', bulk: false, hideKeys: false, helpers: true }, true);
  expect(JSON.parse(String(result.data)).messages[0].text).toBe(text);
});

it('explains the size limit without offering Try again for one chat', async () => {
  read.mockResolvedValueOnce({ docs: [], unread: [{ title: chat.title, reason: 'This chat is too large to export here.' }] });
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  expect(await screen.findByText('This chat is too large to export here.')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Save file' })).toBeNull();
});

it.each([[1, 'Hidden, 1 place'], [2, 'Hidden, 2 places']] as const)('shows the warning and the count for %i hidden places', async (count, line) => {
  const doc = await readExport(source, reads([{ kind: 'text', text: 'PASSWORD=rainy-example\n'.repeat(count) }]));
  read.mockResolvedValueOnce({ docs: [doc!], unread: [] });
  render(<ChatExport chats={[chat]} />);
  await click('Export');
  await userEvent.click(await row(new RegExp('^Keys and passwords.*' + line)));
  expect(await screen.findByText(/Only what is recognized as a key or password is hidden\. Look through the file before you share it\./)).toBeInTheDocument();
});
