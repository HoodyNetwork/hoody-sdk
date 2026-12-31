import { CoreQueryProvider, heldChanges, queryClient } from '@core';
import { reloadChangesForTests } from '@core/changes';
import { boot, calls, onFetch } from '@core/test/env';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { logOf, registerTargets, saveSettingsSend, SAY_LOCK, useFileDelete, useSay, viewOf } from './data';
import { FileCards } from './parts/FileCards';
import { FilesSettings, FileUsageFacts } from './parts/FilesSettings';
import { Say } from './parts/Say';
import { filePolicyOf, filePolicyPatch, type FileManifest, type FilePolicy, type InlineFile } from './files.logic';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const key = `c1~${realm}~chief`;
const fileId = 'bf_7KQ2M9T4XW1HB3ZD';
const secondId = 'bf_7KQ2M9T4XW1HB3ZE';
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const textFile = { type: 'file', media_type: 'text/plain', name: 'notes.txt', data: 'aGk=' } as const;
const secondFile = { type: 'file', media_type: 'text/csv', name: 'orders.csv', data: 'YQpi' } as const;
const wire = [textFile, secondFile] satisfies InlineFile[];
const manifest = [{ name: textFile.name, size: 2, sha256: 'a'.repeat(64) }, { name: secondFile.name, size: 3, sha256: 'b'.repeat(64) }] satisfies FileManifest[];
const logFile = { id: fileId, ref: 'f3', name: textFile.name, media_type: 'text/plain', kind: 'text', size: 2, state: 'bound' };

beforeEach(() => {
  boot({ realm });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('sending Bot files', () => {
  it('sends a file-only draft and stores the ordered manifest when the answer is cut', async () => {
    const byKey = { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1' };
    const proof = [{ id: fileId, sha256: manifest[0]!.sha256 }, { id: secondId, sha256: manifest[1]!.sha256 }];
    let ordered = false;
    onFetch((c) => {
      if (c.method === 'POST') return { status: 0, network: true };
      return { status: 200, body: { ...byKey, files: ordered ? proof : proof.slice().reverse() } };
    });
    const hook = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.send('', wire, manifest)).outcome).toBe('pending'); });
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ attachments: wire }]);
    expect(heldChanges(SAY_LOCK).map((h) => h.identity)).toEqual([{ botKey: key, manifest }]);
    hook.unmount();
    reloadChangesForTests();
    const again = renderHook(() => useSay(key), { wrapper: CoreQueryProvider });
    await act(async () => { expect(await again.result.current.check()).toEqual({ t: 'unknown' }); });
    expect(again.result.current.held).toBe(true);
    ordered = true;
    await act(async () => { expect(await again.result.current.check()).toMatchObject({ t: 'found' }); });
    expect(again.result.current.held).toBe(false);
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    expect(calls.filter((c) => c.method === 'GET')).toHaveLength(2);
  });

  it('sends a PDF from chat with any file type off', async () => {
    const pdf = { ...logFile, name: 'scan.pdf', kind: 'pdf', media_type: 'application/pdf', size: 8 };
    onFetch(() => ({ status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [pdf] } }));
    const files = { ...policy, supported_kinds: ['pdf'], allowed_kinds: ['pdf'] };
    const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files, turn_running: false, queued: 0 }, key);
    const { container } = render(<Say bot={bot} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
    fireEvent.change(container.querySelector('input[type=file]')!, { target: { files: [new File(['%PDF-1.7'], pdf.name)] } });
    await screen.findByText(pdf.name);
    await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    await waitFor(() => expect(screen.queryByText(pdf.name)).toBeNull());
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { attachments: [{ type: 'file', media_type: pdf.media_type, name: pdf.name, data: btoa('%PDF-1.7') }] },
    ]);
  });

  it('adds a file in Say, shows a named refusal, and sends without text once the person goes on without the refused one', async () => {
    onFetch(() => ({ status: 202, body: { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [logFile] } }));
    const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: policy, turn_running: false, queued: 0 }, key);
    const { container } = render(<Say bot={bot} botKey={key} fileCap />, { wrapper: CoreQueryProvider });
    const picker = container.querySelector<HTMLInputElement>('input[type=file]')!;
    fireEvent.change(picker, { target: { files: [new File(['hi'], 'notes.txt'), new File(['%PDF-1.7'], 'scan.pdf')] } });
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(screen.getByText(strings['files.refuse.type'].replace('{{name}}', 'scan.pdf'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    expect(calls.filter((c) => c.method === 'POST')).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Go on without scan.pdf' }));
    await userEvent.click(screen.getByRole('button', { name: strings['say.send'] }));
    // Taken: the box is empty again, and says nothing more (the conversation shows the message).
    await waitFor(() => expect(screen.queryByText('notes.txt')).toBeNull());
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([{ attachments: [textFile] }]);
  });
});

describe('file cards and settings', () => {
  it.each([
    ['hologram', 'model/hologram', 'Other file'],
    ['text', 'text/future', 'Other file'],
    ['pdf', 'application/pdf', 'PDF'],
  ])('shows a %s file by name and size alongside the picture in its message', (kind, media_type, label) => {
    const picture = { ...logFile, id: secondId, ref: 'f4', kind: 'image', media_type: 'image/png', name: 'chart.png' };
    const files = [{ ...logFile, name: 'report', kind, media_type, size: 2048 }, picture];
    const row = logOf({ items: [{ role: 'bot', seq: 1, text: '', files }] }).rows[0]!;
    render(<FileCards files={row.files ?? null} />);
    expect(screen.getByText('report')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(label))).toHaveTextContent(/2/);
    expect(screen.getByText('chart.png')).toBeInTheDocument();
    expect(screen.getByText(/Picture/)).toBeInTheDocument();
  });

  it.each([policy, { ...policy, supported_kinds: ['text'] }])('shows PDF off and locked with the reason on an older agent', async (files) => {
    const change = vi.fn();
    const view = render(<FilesSettings policy={files} disabled={false} onChange={change} />);
    const pdf = screen.getByRole('switch', { name: 'PDF' });
    expect(pdf).toBeDisabled();
    expect(pdf).not.toBeChecked();
    expect(screen.getByText(strings['files.pdfOld'])).toBeInTheDocument();
    await userEvent.click(pdf);
    expect(change).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('switch', { name: 'JSON' }));
    expect(filePolicyPatch(change.mock.calls[0]![0], files)).toEqual({ allowed_kinds: ['image', 'text', 'markdown', 'csv'] });
    const draft = { ...files, supported_kinds: ['pdf'], allowed_kinds: ['pdf'] };
    view.rerender(<FilesSettings policy={draft} saved={files} disabled={false} onChange={change} />);
    expect(screen.getByRole('switch', { name: 'PDF' })).not.toBeChecked();
    expect(screen.getByRole('switch', { name: 'PDF' })).toBeDisabled();
  });

  it.each([
    ['CSV', { allowed_kinds: ['image', 'text', 'markdown', 'json'] }],
    [strings['files.any'], { any_type_owner: true, allowed_kinds: policy.allowed_kinds }],
  ])('takes a saved PDF out with a change of %s once the computer is back on an agent that does not know it', async (name, expected) => {
    const saved = filePolicyOf({ ...policy, allowed_kinds: [...policy.allowed_kinds, 'pdf'] })!;
    const change = vi.fn();
    render(<FilesSettings policy={saved} disabled={false} onChange={change} />);
    expect(screen.getByRole('switch', { name: 'PDF' })).toBeDisabled();
    expect(screen.getByRole('switch', { name: 'PDF' })).not.toBeChecked();
    expect(screen.getByText(strings['files.pdfOld'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name }));
    const draft: FilePolicy = change.mock.calls[0]![0];
    onFetch(() => ({ status: 200, body: { id: 'chief', uid: 'bot-1', revision: 8, files: { ...policy, ...expected } } }));
    await saveSettingsSend({ botKey: key, uid: 'bot-1', revision: 7, patch: { files: filePolicyPatch(draft, saved) } });
    expect(calls.at(-1)?.body).toEqual({ files: expected });
  });

  it('leaves kinds it does not know out of the page, keeps the rest usable and sends them back on every save', async () => {
    const allowed = ['csv', 'hologram', 'image'];
    let base: FilePolicy = filePolicyOf({ ...policy, allowed_kinds: allowed, supported_kinds: ['image', 'pdf', 'csv', 'hologram', 'panorama'] })!;
    const change = vi.fn();
    const form = () => <FilesSettings policy={base} disabled={false} onChange={change} />;
    const view = render(form());
    const toggle = async (name: string, expected: Partial<FilePolicy>) => {
      await userEvent.click(screen.getByRole('switch', { name }));
      const draft: FilePolicy = change.mock.calls.at(-1)![0];
      onFetch(() => ({ status: 200, body: { id: 'chief', uid: 'bot-1', revision: 8, files: draft } }));
      await saveSettingsSend({ botKey: key, uid: 'bot-1', revision: 7, patch: { files: filePolicyPatch(draft, base) } });
      expect(calls.at(-1)?.body).toEqual({ files: expected });
      base = draft;
      view.rerender(form());
    };
    expect(screen.queryByText(/hologram|panorama/)).toBeNull();
    expect(screen.getByRole('switch', { name: 'CSV' })).toBeChecked();
    expect(screen.getByRole('switch', { name: 'JSON' })).not.toBeChecked();
    expect(screen.getByText(strings['files.pdfHelp'])).toBeInTheDocument();
    await toggle(strings['files.any'], { any_type_owner: true });
    await toggle('PDF', { allowed_kinds: [...allowed, 'pdf'] });
    expect(screen.getByRole('switch', { name: 'PDF' })).toBeChecked();
    await toggle('PDF', { allowed_kinds: allowed });
    expect(screen.getByRole('switch', { name: 'PDF' })).not.toBeChecked();
    await toggle('CSV', { allowed_kinds: ['hologram', 'image'] });
    await toggle('JSON', { allowed_kinds: ['hologram', 'image', 'json'] });
  });

  it('renders kind, name and state for expired and deleted rows', () => {
    render(<FileCards files={[
      { id: fileId, ref: 'f3', name: 'notes.txt', kind: 'text', media: 'text/plain', state: 'expired' },
      { id: secondId, ref: 'f4', name: 'orders.csv', kind: 'csv', media: 'text/csv', state: 'deleted' },
    ]} />);
    expect(screen.getByText('notes.txt')).toBeInTheDocument();
    expect(screen.getByText(/File expired/)).toBeInTheDocument();
    expect(screen.getByText(/File deleted/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a file of any other type from a helper is a plain download: name and size, nothing read before the press', async () => {
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    const { container } = render(<FileCards bot={{ key, uid: 'bot-1', editable: true }} files={[
      { id: fileId, ref: 'f3', name: 'page.html', kind: 'other', media: 'application/octet-stream', size: 2048, state: 'released' },
    ]} />, { wrapper: CoreQueryProvider });
    expect(screen.getByText('page.html')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(strings['files.kind.other']))).toHaveTextContent(/2/);
    expect(container.querySelector('img, iframe, object, embed')).toBeNull();
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: strings['files.download'].replace('{{name}}', 'page.html') }));
    expect(calls.map((c) => new URL(c.url).pathname).filter((p) => p.endsWith(`/files/${fileId}/content`))).toHaveLength(1);
  });

  it('"Download all" counts the person\'s own files, not the picture drawn from one of them', async () => {
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    const seen = { id: fileId, ref: 'f3', name: 'cat.webp.jpg', kind: 'image', media: 'image/jpeg', size: 3, state: 'bound' } as const;
    const whole = { id: secondId, ref: 'f4', name: 'cat.webp', kind: 'other', media: 'application/octet-stream', size: 3, state: 'bound' } as const;
    const third = { id: 'bf_7KQ2M9T4XW1HB3ZF', ref: 'f5', name: 'notes.txt', kind: 'text', media: 'text/plain', size: 3, state: 'bound' } as const;
    const bot = { key, uid: 'bot-1', editable: true };
    const view = render(<FileCards bot={bot} files={[seen, whole]} />, { wrapper: CoreQueryProvider });
    expect(screen.queryByRole('button', { name: strings['files.downloadAll'] })).toBeNull();
    view.rerender(<FileCards bot={bot} files={[seen, whole, third]} />);
    const all = screen.getByRole('button', { name: strings['files.downloadAll'] });
    const read = () => calls.map((c) => new URL(c.url).pathname).filter((p) => p.endsWith('/content')).map((p) => p.split('/').at(-2));
    const before = read().length;
    await userEvent.click(all);
    await waitFor(() => expect(read().slice(before)).toEqual([whole.id, third.id]));
  });

  it('keeps a lost delete held through a 404, then accepts the exact tombstone', async () => {
    let found = false;
    onFetch((c) => {
      if (c.method === 'DELETE') return { status: 0, network: true };
      return found ? { status: 200, body: { file: { ...logFile, state: 'deleted', size: undefined } } }
        : { status: 404, body: { code: 'file_not_found' } };
    });
    const hook = renderHook(() => useFileDelete({ botKey: key, uid: 'bot-1', id: fileId, ref: 'f3' }), { wrapper: CoreQueryProvider });
    await act(async () => { expect((await hook.result.current.remove()).outcome).toBe('pending'); });
    expect(hook.result.current.hold).toBeTruthy();
    await act(async () => { expect(await hook.result.current.check()).toBe(false); });
    found = true;
    await act(async () => { expect(await hook.result.current.check()).toBe(true); });
    expect(hook.result.current.hold).toBeUndefined();
    const deletes = calls.filter((c) => c.method === 'DELETE');
    expect(deletes).toHaveLength(1);
    expect(new URL(deletes[0]!.url).searchParams.get('expect_uid')).toBe('bot-1');
  });

  it('effects a fenced partial PATCH and requires the returned settings as evidence', async () => {
    let persisted = true;
    onFetch(() => ({ status: 200, body: { id: 'chief', uid: 'bot-1', revision: 8, files: { ...policy, any_type_owner: persisted } } }));
    const vars = { botKey: key, uid: 'bot-1', revision: 7, patch: { files: { any_type_owner: true } } };
    expect(await saveSettingsSend(vars)).toMatchObject({ files: { any_type_owner: true }, revision: 8 });
    expect(calls[0]?.body).toEqual(vars.patch);
    const query = new URL(calls[0]!.url).searchParams;
    expect([query.get('expect_uid'), query.get('expect_revision')]).toEqual(['bot-1', '7']);
    persisted = false;
    await expect(saveSettingsSend(vars)).rejects.toMatchObject({ kind: 'pending' });
  });

  it('shows the any-type warning and emits the owner setting from its switch', async () => {
    const change = vi.fn();
    render(<><FilesSettings policy={policy} disabled={false} onChange={change} />
      <FileUsageFacts usage={{ day: '2026-10-23', filesToday: 3, bytesToday: 500, diskBytes: 500, diskMaxBytes: 1024, visionTurnsToday: 1 }} /></>);
    expect(screen.getByText(strings['files.anyWarning'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('switch', { name: strings['files.any'] }));
    expect(change).toHaveBeenCalledWith({ ...policy, any_type_owner: true });
    expect(screen.getByText(strings['files.usageFiles'])).toBeInTheDocument();
  });
});
