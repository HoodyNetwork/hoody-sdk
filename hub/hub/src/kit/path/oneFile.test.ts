// What the Hub reads from the lists behind a link to one file, and when a lost answer counts as proved.
import { describe, expect, it } from 'vitest';
import { LASTS, filesCan, makeBody, makeProves, oneFileList, oneFileOf, openLinks, takeProves } from './oneFile.pure';

const C = 'c'.repeat(24);
const T = Date.parse('2026-12-30T12:00:00.000Z');
const at = (ms: number) => new Date(T + ms).toISOString();
const row = (more: object = {}) => ({ id: 'a1', computer_id: C, program: 'file-link', file_path: '/srv/report.pdf', url: 'https://quiet-otter.sg-1.example.test', expires_at: at(LASTS.day), enabled: true, ...more });
const list = (rows: readonly object[], more: object = { file_links: true }) => ({ data: { aliases: rows, count: rows.length, ...more } });

describe('the list', () => {
  it('offers such links only where the server says so', () => {
    expect(oneFileList(list([]), C)?.can).toBe(true);
    expect(oneFileList(list([], {}), C)?.can).toBe(false);
    expect(oneFileList(list([], { file_links: false }), C)?.can).toBe(false);
  });
  it('a list that is not the whole one, or another computer\'s, is no answer', () => {
    expect(oneFileList({ data: { aliases: [row()], count: 2, file_links: true } }, C)).toBeNull();
    expect(oneFileList(list([row({ computer_id: 'd'.repeat(24) })]), C)).toBeNull();
  });
  it('keeps the links to one file and the id of every alias', () => {
    const got = oneFileList(list([row(), { id: 'b2', computer_id: C, program: 'http', url: 'https://x.example.test' }]), C)!;
    expect(got.links.map((l) => l.path)).toEqual(['/srv/report.pdf']);
    expect(got.ids).toEqual(['a1', 'b2']);
  });
  it('an address with anything after the host is not handed out', () => {
    expect(oneFileOf(row({ url: 'https://quiet-otter.example.test/?token=x' }))?.url).toBe('');
    expect(oneFileOf(row({ url: 'https://name@quiet-otter.example.test' }))?.url).toBe('');
  });
  it('shows only links that still open, the longest first', () => {
    const got = oneFileList(list([row(), row({ id: 'a2', expires_at: at(LASTS.week) }), row({ id: 'a3', expires_at: at(-1) }), row({ id: 'a4', enabled: false }), row({ id: 'a5', file_path: '/srv/other.pdf' })]), C);
    expect(openLinks(got, T, '/srv/report.pdf').map((l) => l.id)).toEqual(['a2', 'a1']);
    expect(openLinks(got, T)).toHaveLength(3);
  });
});

it('Files can only where it names the feature', () => {
  expect(filesCan({ features: ['put_chmod', 'file_link'] })).toBe(true);
  expect(filesCan({ features: ['put_chmod'] })).toBe(false);
  expect(filesCan({ version: '1.0.0' })).toBe(false);
});

it('the longest choice stays under the seven days of the API', () => {
  expect(LASTS.week).toBeLessThan(7 * 24 * 60 * 60 * 1000);
  expect(makeBody({ computer: C, path: '/srv/a b.pdf', file: 'id', until: at(0) })).toEqual({ computer_id: C, program: 'file-link', file_path: '/srv/a b.pdf', file_id: 'id', expires_at: at(0) });
});

describe('a lost answer', () => {
  const made = { computer: C, path: '/srv/report.pdf', until: at(LASTS.day) };
  it('a link with this path and this very end proves the make', () => {
    expect(makeProves(made, [[oneFileList(list([row()]), C)]], T)).toBe('applied');
    expect(makeProves(made, [[oneFileList(list([row({ expires_at: at(LASTS.day + 1) })]), C)]], T)).toBeUndefined();
    expect(makeProves(made, [[oneFileList(list([]), C)]], T + LASTS.week)).toBe('not_applied');
    expect(makeProves(made, [[null]], T + LASTS.week)).toBeUndefined();
  });
  it('a take-back is proved only by a whole list without the link', () => {
    expect(takeProves({ alias: 'a1', computer: C }, [[oneFileList(list([]), C)]])).toBe('applied');
    expect(takeProves({ alias: 'a1', computer: C }, [[oneFileList(list([row()]), C)]])).toBeUndefined();
    expect(takeProves({ alias: 'a1', computer: C }, [[]])).toBeUndefined();
  });
});
