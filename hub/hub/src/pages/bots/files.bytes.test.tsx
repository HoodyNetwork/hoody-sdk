// Vitest: the message body budget with files attached. The composer measures the files' part of the body once per set of
// files (megabytes of base64), and only the words on each keystroke; the sum is exactly the body's own size.
import { attach } from '@ask/io';
import { CoreQueryProvider, queryClient } from '@core';
import { boot, onFetch } from '@core/test/env';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerTargets, viewOf } from './data';
import { attachmentBytes, messageFits, messageFitsBytes, type FilePolicy, type InlineFile } from './files.logic';
import { Say } from './parts/Say';

vi.mock('./voice/TalkHost', () => ({ useTalkSlots: () => ({ notes: [] }) }));

const file = (data: string, name = 'notes.txt'): InlineFile => ({ type: 'file', media_type: 'text/plain', name, data });
const bodyBytes = (text: string, a: readonly InlineFile[]) => new TextEncoder().encode(JSON.stringify({ text, attachments: a })).length;
// Written by code point, so this file holds no raw separator (U+2028, U+2029) and no lone surrogate.
const chars = (...cps: number[]) => String.fromCharCode(...cps);

describe('messageFitsBytes is the body size', () => {
  const texts = ['', 'hello', 'é', '日本語', '😀 ok', `${chars(0xd800)} lone`, '"quoted" \\ back\nline', chars(0x1, 0x2028, 0x2029)];
  const sets: InlineFile[][] = [[], [file('aGk=')], [file('aGk='), file('QUJD', 'naïve "x".txt')]];
  it.each(texts.flatMap((t) => sets.map((a) => [t, a] as const)))('%j with %#', (text, a) => {
    const ab = attachmentBytes(a);
    expect(ab).toBe(new TextEncoder().encode(JSON.stringify(a)).length);
    // Move the files' bytes so the body is exactly at the budget, then one byte over.
    const room = attach.BODY_BYTES - bodyBytes(text, a);
    expect(messageFitsBytes(text, ab + room)).toBe(true);
    expect(messageFitsBytes(text, ab + room + 1)).toBe(false);
    expect(messageFits(text, a)).toBe(bodyBytes(text, a) <= attach.BODY_BYTES);
  });
});

describe('typing beside a large file', () => {
  const realm = 'aaaaaaaaaaaaaaaaaaaaaaa1';
  const key = `c1~${realm}~chief`;
  const policy: FilePolicy = {
    accept_owner: true, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'], any_type_owner: false,
    max_file_bytes: 10 * 1024 * 1024, max_files_per_message: 4, retention_days: 7, max_disk_bytes: 256 * 1024 * 1024, vision_fallback: 'agent',
  };
  let encoded = 0;
  const realEncode = TextEncoder.prototype.encode;
  beforeEach(() => {
    boot({ realm });
    queryClient.clear();
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    onFetch(() => ({ status: 404, body: { code: 'not_found' } }));
    encoded = 0;
    vi.spyOn(TextEncoder.prototype, 'encode').mockImplementation(function (this: TextEncoder, s?: string) {
      const out = realEncode.call(this, s);
      encoded += out.length;
      return out;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it('a keystroke measures the words, not the file again', async () => {
    const bot = viewOf({ id: 'chief', uid: 'bot-1', name: 'Chief', files: policy, turn_running: false, queued: 0, session_id: 'sess-chief' }, key);
    const { container } = render(<Say bot={bot} botKey={key} fileCap leadFiles="on" />, { wrapper: CoreQueryProvider });
    const picker = container.querySelector<HTMLInputElement>('input[type=file]')!;
    fireEvent.change(picker, { target: { files: [new File(['x'.repeat(512 * 1024)], 'big.txt')] } });
    expect(await screen.findByText('big.txt')).toBeInTheDocument();
    const box = screen.getByRole('textbox');
    encoded = 0;
    for (const t of ['h', 'he', 'hel']) fireEvent.change(box, { target: { value: t } });
    // Three keystrokes beside half a MiB of file: the file's base64 (about 700 KB) is not encoded again.
    expect(encoded).toBeLessThan(16 * 1024);
  });
});
