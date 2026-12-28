// Files given to a Bot's message box while others are still being read wait their turn: none is dropped, in the order they
// were given, and what was refused of either is said. (A terminal reads files by their paths, which can take a while.)
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch } from '@core/test/env';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, viewOf } from './data';
import type { FilePolicy } from './files.logic';
import { Say } from './parts/Say';
import strings from './strings.en.json';

vi.mock('./voice/TalkHost', () => ({
  useTalkSlots: () => ({ notes: [] }),
}));

const key = 'c1~aaaaaaaaaaaaaaaaaaaaaaa1~chief';
const policy: FilePolicy = {
  accept_owner: true, allowed_kinds: ['text'], any_type_owner: false,
  max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 3, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
};
const mount = () => {
  onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
  const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief' }, key);
  return render(<Say bot={bot} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider }).container;
};
const text = (name: string) => new File(['hi'], name);
/** A file whose bytes come only when told: it is still being read until then. */
function slow(name: string): { file: File; come: () => void } {
  const file = text(name);
  let come!: () => void;
  const wait = new Promise<void>((r) => { come = r; });
  const bytes = file.arrayBuffer.bind(file);
  file.arrayBuffer = async () => { await wait; return bytes(); };
  return { file, come };
}
const pick = (box: HTMLElement, files: File[]) => fireEvent.change(box.querySelector<HTMLInputElement>('input[type=file]')!, { target: { files } });

beforeEach(() => {
  boot({ realm: 'aaaaaaaaaaaaaaaaaaaaaaa1' });
  queryClient.clear();
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
});

describe('files given while others are read', () => {
  it('both are attached, in the order they were given', async () => {
    const box = mount();
    const a = slow('first.txt');
    const b = slow('second.txt');
    pick(box, [a.file]);
    pick(box, [b.file]);
    await act(async () => b.come());
    expect(screen.queryByText('second.txt')).toBeNull();
    await act(async () => a.come());
    const first = await screen.findByText('first.txt');
    const second = await screen.findByText('second.txt');
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the room in the message counts what the first one took, and both refusals are said', async () => {
    const box = mount();
    const a = slow('one.txt');
    pick(box, [a.file, new File(['{"a":1}'], 'data.json')]);
    pick(box, [text('two.txt'), text('three.txt'), text('four.txt')]);
    await act(async () => a.come());
    expect(await screen.findByText('three.txt')).toBeInTheDocument();
    expect(screen.getByText('one.txt')).toBeInTheDocument();
    expect(screen.getByText('two.txt')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText(strings['files.refuse.count'].replace('{{name}}', 'four.txt'))).toBeInTheDocument());
    expect(screen.getByText(strings['files.refuse.kind'].replace('{{name}}', 'data.json'))).toBeInTheDocument();
  });
});
