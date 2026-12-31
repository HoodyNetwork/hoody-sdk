import { describe, expect, it } from 'vitest';
import { botFilesCapOf, logOf, sayAnswerOf } from './data';
import { allowedFile, filePolicyOf, filePolicyPatch, fileRefOf, fileUsageOf, kindCap, manifestOf, messageFits, receiptMatches, type FilePolicy } from './files.logic';
import { imageSize, prepareFile } from './files.read';

const MiB = 1024 * 1024;
const policy: FilePolicy = {
  accept_owner: true, any_type_owner: false, allowed_kinds: ['image', 'text', 'markdown', 'csv', 'json'],
  max_file_bytes: 10 * MiB, max_files_per_message: 4, max_disk_bytes: 256 * MiB, retention_days: 7, vision_fallback: 'agent',
};
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=';
const still = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const bytesOf = (b: string) => Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
const prepare = (name: string, file: BlobPart, rules = policy) => prepareFile(new File([file], name), rules, 'Unnamed');

describe('Bot attachment types', () => {
  it.each([
    ['hello.txt', 'hello\n', 'text', 'text/plain'],
    ['notes.md', '# Notes', 'markdown', 'text/markdown'],
    ['run.py', '#!/usr/bin/env python3\nprint(1)\n', 'text', 'text/plain'],
    ['orders.csv', 'a,b\n1,"x,y"\n', 'csv', 'text/csv'],
    ['orders.json', '{"orders":42}', 'json', 'application/json'],
    ['misnamed.txt', bytesOf(still), 'image', 'image/gif'],
  ])('sends %s as a typed attachment', async (name, data, kind, media) => {
    const result = await prepare(name, data);
    expect(result).toMatchObject({ file: { kind, wire: { media_type: media, name, type: kind === 'image' ? 'image' : 'file' } } });
    if ('file' in result) {
      const original = typeof data === 'string' ? new TextEncoder().encode(data) : data;
      expect(bytesOf(result.file.wire.data)).toEqual(original);
      expect(result.file.manifest).toMatchObject({ name, size: original.length, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) });
    }
  });
  it.each([
    ['layout.svg', '<svg/>'],
    ['report.html', '<!doctype html>'],
    ['scan.txt', 'RIFF0000WEBPVP8 '],
    ['scan.bmp', 'BM0000'],
    ['report.pdf', '%PDF-1.7'],
    ['bytes.txt', new Uint8Array([0, 255])],
  ])('only keeps %s opaquely with the owner switch', async (name, content) => {
    // A picture that cannot be drawn here says so (files.drawn.test.ts).
    expect(await prepare(name, content)).toMatchObject({ reason: /svg|WEBP|BM/.test(String(content)) ? 'undrawn' : 'type', name });
    expect(await prepare(name, content,{ ...policy, any_type_owner: true })).toMatchObject({
      file: { kind: 'other', wire: { type: 'file', media_type: 'application/octet-stream' } },
    });
  });
  it('takes a PDF by its first bytes up to the Bot’s limit, even above the text limit', async () => {
    const rules = { ...policy, supported_kinds: ['pdf'], allowed_kinds: ['pdf'], max_file_bytes: MiB + 1 };
    const pdf = new Uint8Array(rules.max_file_bytes);
    pdf.set(new TextEncoder().encode('%PDF-1.7'));
    expect(await prepare('scan.bin', pdf, rules)).toMatchObject({ file: { kind: 'pdf', wire: { type: 'file', media_type: 'application/pdf' } } });
    expect(await prepare('scan.pdf', pdf, { ...rules, max_file_bytes: MiB })).toMatchObject({ reason: 'large' });
    expect(kindCap('pdf', { ...rules, max_file_bytes: 11 * MiB })).toBe(10 * MiB);
    expect(await prepare('notes.pdf', 'words', rules)).toMatchObject({ reason: 'kind' });
    expect(await prepare('notes.pdf', ' %PDF-1.7', rules)).toMatchObject({ reason: 'type' });
  });
  it('names the PDF switch when PDF is off, also with any type on and for a large one', async () => {
    const off = { ...policy, supported_kinds: ['pdf'] };
    const large = new Uint8Array(3 * MiB);
    large.set(new TextEncoder().encode('%PDF-1.7'));
    for (const any_type_owner of [false, true]) {
      expect(await prepare('scan.pdf', '%PDF-1.7', { ...off, any_type_owner })).toMatchObject({ reason: 'kind' });
      expect(await prepare('scan.pdf', large, { ...off, any_type_owner })).toMatchObject({ reason: 'kind' });
    }
  });
  it('sends an older agent a PDF only as an opaque file with any type on', async () => {
    expect(await prepare('scan.pdf', '%PDF-1.7', { ...policy, allowed_kinds: ['pdf'] })).toMatchObject({ reason: 'type' });
    expect(await prepare('scan.pdf', '%PDF-1.7', { ...policy, allowed_kinds: ['pdf'], any_type_owner: true })).toMatchObject({
      file: { kind: 'other', wire: { media_type: 'application/octet-stream' } },
    });
  });
  it('refuses bad structured files, animated GIF, and a known disabled type', async () => {
    expect(await prepare('notes.json', '{')).toMatchObject({ reason: 'invalid' });
    expect(await prepare('orders.csv', 'a,b\n1\n')).toMatchObject({ reason: 'invalid' });
    expect(await prepare('a.txt', 'words', { ...policy, allowed_kinds: [] })).toMatchObject({ reason: 'kind' });
    const frame = bytesOf(still);
    const animated = new Uint8Array(frame.length + frame.length - 19);
    animated.set(frame.slice(0, -1));
    animated.set(frame.slice(18), frame.length - 1);
    expect(await prepare('animation.gif', animated)).toMatchObject({ reason: 'image' });
  });
  it('uses the smaller of the type limit and the policy limit and counts the encoded body', async () => {
    // Over the text cap, the setting that lifts it is "Accept any file type from me", not the file size.
    expect(await prepare('big.txt', 'x'.repeat(MiB + 1))).toMatchObject({ reason: 'largeText' });
    expect(await prepare('tiny.txt', 'more', { ...policy, max_file_bytes: 3 })).toMatchObject({ reason: 'large' });
    expect(await prepare('huge.txt', 'x'.repeat(10 * MiB + 1), { ...policy, any_type_owner: true })).toMatchObject({ reason: 'largeFixed' });
    expect(await prepare('large.dat', new Uint8Array(6 * MiB), { ...policy, any_type_owner: true })).toMatchObject({ reason: 'body' });
    const file = { type: 'image', media_type: 'image/png', name: 'a.png', data: 'x'.repeat(4 * MiB) } as const;
    expect(messageFits('', [file])).toBe(true);
    expect(messageFits('', [file, file])).toBe(false);
    expect(messageFits('é'.repeat(4 * MiB), [])).toBe(false);
  });
  it('with any file type on, a text file over its kind cap goes out as another file, as the agent stores it', async () => {
    const csv = 'a,b\n'.repeat(MiB / 4 + 1);
    expect(await prepare('export.csv', csv, { ...policy, any_type_owner: true })).toMatchObject({
      file: { kind: 'other', wire: { type: 'file', media_type: 'application/octet-stream', name: 'export.csv' }, manifest: { size: csv.length } },
    });
    expect(await prepare('export.csv', 'a,b\n', { ...policy, any_type_owner: true })).toMatchObject({ file: { kind: 'csv', wire: { media_type: 'text/csv' } } });
  });
  it('a picture with a long side goes out unchanged where no smaller one can be made, within the byte cap', async () => {
    const wide = bytesOf(png);
    const view = new DataView(wide.buffer);
    view.setUint32(16, 3000);
    view.setUint32(20, 2000);
    // The IHDR chunk's CRC over its type and data (bytes 12 to 28).
    let crc = ~0;
    for (const b of wide.subarray(12, 29)) {
      crc ^= b;
      for (let k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
    view.setUint32(29, ~crc >>> 0);
    const got = await prepareFile(new File([wide], 'wide.png'), policy, 'Unnamed', async () => null);
    expect(got).toMatchObject({ file: { kind: 'image', resized: false, manifest: { size: wide.length } } });
    const big = new Uint8Array(4 * MiB + 1);
    big.set(wide);
    expect(await prepareFile(new File([big], 'big.png'), policy, 'Unnamed', async () => null)).toMatchObject({ reason: 'largeFixed' });
    expect(await prepareFile(new File([big], 'big.png'), { ...policy, max_file_bytes: 2 * MiB }, 'Unnamed', async () => null)).toMatchObject({ reason: 'largeFixed' });
    const mid = new Uint8Array(3 * MiB);
    mid.set(wide);
    expect(await prepareFile(new File([mid], 'mid.png'), { ...policy, max_file_bytes: 2 * MiB }, 'Unnamed', async () => null)).toMatchObject({ reason: 'large' });
  });
  it('the bytes decide the type, not the name: text named .pdf is text, HTML named .txt needs any file type', async () => {
    expect(await prepare('notes.pdf', 'plain notes')).toMatchObject({ file: { kind: 'text', wire: { media_type: 'text/plain' } } });
    expect(await prepare('notes.txt', '<title>Report</title><p>x</p>')).toMatchObject({ reason: 'type' });
    expect(await prepare('page.txt', '<div class="a">x</div>')).toMatchObject({ reason: 'type' });
  });
  it('every name it sends reads back from a held manifest, whitespace at a cut included', async () => {
    for (const name of [`${'a'.repeat(119)} .txt`, `${'é'.repeat(119)} \u3000.txt`, `${'名'.repeat(130)}.md`]) {
      const got = await prepare(name, 'words');
      expect('file' in got, name).toBe(true);
      if ('file' in got) expect(manifestOf([got.file.manifest]), name).not.toBeNull();
    }
  });
  it('re-encodes within the allowed image formats and measures the bytes that go out', async () => {
    const input = new Uint8Array(256);
    input.set(bytesOf(png));
    const small = bytesOf(png);
    const got = await prepareFile(new File([input], 'screenshot.png'), { ...policy, max_file_bytes: 128 }, 'Unnamed',
      async (_bytes, media, max) => {
        expect([media, max]).toEqual(['image/png', 128]);
        return new Blob([small], { type: 'image/png' });
      });
    expect(imageSize(small, 'image/png')).toEqual([1, 1]);
    expect(got).toMatchObject({ file: { resized: true, manifest: { size: small.length }, wire: { data: png } } });
  });
});

const picture = {
  id: 'bf_7KQ2M9T4XW1HB3ZD', ref: 'f3', name: 'chart.png', media_type: 'image/png', kind: 'image',
  size: 89, width: 160, height: 90, state: 'released',
};
const document = {
  id: 'bf_7KQ2M9T4XW1HB3ZE', ref: 'f4', name: 'orders.csv', media_type: 'text/csv', kind: 'csv', size: 22, state: 'bound',
};

describe('wire file evidence', () => {
  it.each([
    [200, picture], [200, document], [200, { ...picture, state: 'deleted', size: undefined, width: undefined, height: undefined }],
    [200, { ...document, state: 'expired', size: undefined }],
  ])('reads a %i file ref in state %j', (_status, wire) => {
    expect(fileRefOf(wire)).toMatchObject({ id: wire.id, ref: wire.ref, name: wire.name, state: wire.state, media: wire.media_type });
  });
  it.each([
    ['id', 'some-file'], ['ref', 'f01'], ['name', '../chart.png'], ['media_type', null], ['kind', ''], ['kind', 'other'],
    ['size', -1], ['width', 0], ['height', '90'], ['state', 'gone'],
  ])('marks the whole list unread when %s is malformed', (field, value) => {
    const row = { seq: 1, role: 'bot', text: '', files: [document, { ...picture, [field]: value }] };
    expect(logOf({ items: [row] }).rows[0]?.files).toBeNull();
  });
  it('rejects conflicting identities, image dimensions on documents, and files on runtime rows', () => {
    expect(fileRefOf({ ...document, width: 1, height: 1 })).toBeNull();
    expect(logOf({ items: [{ role: 'bot', files: [picture, { ...document, id: picture.id }] }] }).rows[0]?.files).toBeNull();
    expect(logOf({ items: [{ role: 'runtime', kind: 'report', files: [picture] }] }).rows[0]?.files).toBeNull();
  });
  it('requires both image dimensions when either is present, killing a missing-height-check mutation', () => {
    expect(fileRefOf({ ...picture, height: undefined })).toBeNull();
    expect(fileRefOf({ ...picture, width: undefined })).toBeNull();
  });
  it('parses a 202 receipt and a file-only Bot reply', () => {
    const reply = { message_id: 'msg-1', state: 'posted', turn_id: 'turn-1', files: [{ ...picture, state: 'bound' }] };
    expect(sayAnswerOf(reply)).toMatchObject({ files: [{ id: picture.id }] });
    expect(sayAnswerOf({ ...reply, files: { files: [picture] } })).toBeNull();
    expect(logOf({ items: [{ role: 'bot', text: '', files: [picture] }] }).rows[0]).toMatchObject({ kind: 'bot', text: '', files: [{ id: picture.id }] });
  });
  it('checks a by-key 200 receipt in order and discards payload fields from a held manifest', () => {
    const one = { name: picture.name, size: 89, sha256: 'a'.repeat(64) };
    const two = { name: document.name, size: 22, sha256: 'b'.repeat(64) };
    const proof = [{ id: picture.id, sha256: one.sha256 }, { id: document.id, sha256: two.sha256 }];
    const manifest = manifestOf([{ ...one, data: 'eA==' }, two]);
    expect(manifest).toEqual([one, two]);
    expect(receiptMatches(proof, [one, two])).toBe(true);
    expect(receiptMatches(proof.slice().reverse(), [one, two])).toBe(false);
    expect(receiptMatches([proof[0], { ...proof[1], id: picture.id }], [one, two])).toBe(false);
    expect(receiptMatches(undefined, [one, two])).toBe(false);
  });
});

describe('Bot file settings', () => {
  it('recognises only a readable listed capability', () => {
    const cap = { name: 'bot_files', supported: true, available: true };
    expect(botFilesCapOf({ capabilities: [cap] })).toBe(true);
    expect(botFilesCapOf({ capabilities: [] })).toBe(false);
    expect(botFilesCapOf({ capabilities: [{ ...cap, available: false }] })).toBe(false);
    expect(() => botFilesCapOf({ capabilities: [cap, { ...cap, available: false }] })).toThrow();
  });
  it('keeps hologram in place when another setting is saved but never sends a file as hologram', () => {
    const settings = { ...policy, allowed_kinds: ['csv', 'hologram', 'image'], supported_kinds: ['image', 'hologram', 'csv'] };
    expect(filePolicyOf(settings)).toEqual(settings);
    expect(filePolicyPatch({ ...settings, retention_days: 5 }, settings)).toEqual({ retention_days: 5 });
    // @ts-expect-error The Hub cannot choose a kind it does not know.
    expect(allowedFile('hologram', settings)).toBe(false);
  });
  it('never sends a PDF choice from a draft back to an older agent', () => {
    const draft = { ...policy, supported_kinds: ['pdf'], allowed_kinds: [...policy.allowed_kinds, 'pdf'] };
    expect(filePolicyPatch(draft, policy)).toBeUndefined();
    expect(filePolicyPatch({ ...draft, allowed_kinds: ['csv', 'pdf'] }, policy)).toEqual({ allowed_kinds: ['csv'] });
  });
  it('takes a saved PDF off with the next change once the computer is back on an older agent, and not before', () => {
    const saved = { ...policy, allowed_kinds: ['csv', 'pdf'] };
    expect(filePolicyPatch(saved, saved)).toBeUndefined();
    expect(filePolicyPatch({ ...saved, retention_days: 5 }, saved)).toEqual({ retention_days: 5, allowed_kinds: ['csv'] });
  });
  it('applies only changed fields, rejects malformed settings, and keeps missing usage unknown', () => {
    expect(filePolicyOf(policy)).toEqual(policy);
    for (const kinds of [[''], [42], ['x'.repeat(1024)], ['hologram', 'hologram']]) {
      expect(filePolicyOf({ ...policy, allowed_kinds: kinds })).toBeUndefined();
      expect(filePolicyOf({ ...policy, supported_kinds: kinds })).toEqual(policy);
    }
    expect(filePolicyOf({ ...policy, retention_days: 91 })).toBeUndefined();
    expect(filePolicyPatch({ ...policy, any_type_owner: true, allowed_kinds: [...policy.allowed_kinds].reverse() }, policy)).toEqual({ any_type_owner: true });
    expect(fileUsageOf(undefined)).toBeUndefined();
    expect(fileUsageOf({ day: '2026-02-30', files_today: 0, bytes_today: 0, disk_bytes: 0, disk_max_bytes: 10, vision_turns_today: 0 })).toBeUndefined();
    expect(fileUsageOf({ day: '2026-02-28', files_today: 0, bytes_today: 0, disk_bytes: 0, disk_max_bytes: 10, vision_turns_today: 0 })).toMatchObject({ filesToday: 0 });
  });
});
