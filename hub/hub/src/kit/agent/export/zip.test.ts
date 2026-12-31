import { expect, it } from 'vitest';
import { exportFiles, readExport, writeExport, safeName, zipOf } from './index.js';
import { reads, source, writing } from './fixtures.testdata.js';

it('matches every byte of a stored Python zipfile archive', () => {
  // ZipInfo('猫.txt'), create_system = 0, external_attr = 32, default DOS epoch.
  const pattern = '504b0304140000080000000021002639f4cb090000000900000007000000e78cab2e747874313233343536373839' +
    '504b01021400140000080000000021002639f4cb0900000009000000070000000000000000002000000000000000e78cab2e747874' +
    '504b05060000000001000100350000002e0000000000';
  const bytes = zipOf([{ name: '猫.txt', data: '123456789' }]);
  expect(Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')).toBe(pattern);
});

it('finds both local files from the directory including an empty one with the same name', () => {
  const bytes = zipOf([{ name: 'a.md', data: '' }, { name: 'a.md', data: '猫' }]);
  const v = new DataView(bytes.buffer);
  const u16 = (at: number) => v.getUint16(at, true);
  const u32 = (at: number) => v.getUint32(at, true);
  const text = (at: number, length: number) => new TextDecoder().decode(bytes.subarray(at, at + length));
  const end = bytes.length - 22;
  expect(u32(end)).toBe(0x06054b50);
  expect(u16(end + 10)).toBe(2);
  let p = u32(end + 16);
  expect(p + u32(end + 12)).toBe(end);
  for (const [name, data] of [['a.md', ''], ['a (2).md', '猫']] as const) {
    expect(u32(p)).toBe(0x02014b50);
    const offset = u32(p + 42), len = u16(p + 28);
    expect(text(p + 46, len)).toBe(name);
    expect(u32(offset)).toBe(0x04034b50);
    expect(u16(offset + 6)).toBe(0x800);
    expect(u16(offset + 8)).toBe(0);
    expect(u32(offset + 14)).toBe(u32(p + 16));
    if (!data) expect(u32(p + 16)).toBe(0);
    expect(text(offset + 30, len)).toBe(name);
    expect(text(offset + 30 + len, u32(p + 24))).toBe(data);
    p += 46 + len;
  }
  expect(p).toBe(end);
});

it('gives two chats with one title separate folders and an index', async () => {
  const d = await readExport(source, reads());
  if (!d) throw new Error();
  const files = exportFiles([{ ...d, helpers: [d] }, d], 'md', writing);
  expect(files.map(f => f.name)).toEqual(['index.md', '2026-12-28 猫/2026-12-28 猫.md',
    '2026-12-28 猫/agents/2026-12-28 猫.md', '2026-12-28 猫 (2)/2026-12-28 猫.md']);
  expect(files[0]?.data).toContain('猫 (2)');
  expect(files[1]?.data).toContain('agents/2026-12-28 猫.md');
});

it('keeps Windows device names, separators and trailing dots out of paths', () => {
  expect(safeName('con.txt')).toBe('_con.txt');
  expect(safeName('.. /猫?... ')).toBe('猫');
  expect(safeName('🎨'.repeat(500))).toBe('🎨'.repeat(24));
});

it('names the unread chat with one saved chat and puts helper gaps before messages', async () => {
  const api = reads();
  api.tasks = async () => ({ items: [{ id: 'Ada' }] });
  const task = api.task;
  api.task = async (...args) => ({ ...await task(...args), trimmed: true });
  const d = await readExport(source, api);
  if (!d) throw new Error();
  const files = exportFiles([d], 'md', writing, [{ title: 'Lost', reason: 'offline' }]);
  expect(files[0]?.name).toBe('index.md');
  expect(files[0]?.data).toContain('Lost · offline');
  const top = String(files[1]?.data).split('> Hello')[0];
  expect(writeExport(d, 'md', writing).text.split('> Hello')[0]).toContain('Ada · The Agent removed');
  const json = exportFiles([d], 'json', writing);
  expect(JSON.parse(String(json[0]?.data)).helperMissing).toMatchObject([
    { name: json[1]?.name, missing: [{ code: 'trimmed', text: 'The Agent removed earlier task entries.' }] },
  ]);
  expect(top).toContain(files[2]!.name + ' · The Agent removed earlier task entries.');
});

it('keeps a character across an encoding boundary byte for byte', () => {
  const data = 'x'.repeat(65535) + '🎨';
  const bytes = zipOf([{ name: 'a.md', data }]);
  const expected = new TextEncoder().encode(data);
  expect(bytes.subarray(34, 34 + expected.length)).toEqual(expected);
});
