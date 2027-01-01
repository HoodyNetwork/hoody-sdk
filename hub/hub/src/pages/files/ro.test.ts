// The read-only actions' pure rules (ro.ts) and requests (ro.routes.ts).
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { around, FIND_CAP, TEXT_ASK, TEXT_LINES, fileLink, findQuery, foundOf, imageDataUrl, previewKind, textHitsOf, textOf, textPreview } from './ro';
import * as roRoutes from './ro.routes';
import { previewProblem } from './ro.data';

const W = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const C = { id: W.id, project_id: W.project_id, server_name: W.server?.name ?? W.server_name ?? '' };

describe('fileLink', () => {
  it('builds plain links to the computer\'s own files program, without a token', () => {
    const d = fileLink(C, '/home/ada/notes.txt', 'download');
    expect(d).toMatch(/^https:\/\/[^?#]+\/api\/v1\/files\/home\/ada\/notes\.txt\?download=1$/);
    expect(d).not.toMatch(/token|key=|auth/i);
    expect(fileLink(C, '/home/ada/notes.txt', 'view')).toMatch(/\/home\/ada\/notes\.txt\?view$/);
    expect(fileLink(C, '/home/ada/notes.txt', 'edit')).toMatch(/\/home\/ada\/notes\.txt\?edit$/);
    // download=1 as well: a file that replaced the folder since the listing is saved, never served inline.
    expect(fileLink(C, '/srv/app', 'zip')).toMatch(/\/api\/v1\/files\/srv\/app\?zip&download=1$/);
  });
  it('view: a file a browser draws itself opens as the file, never on the program\'s text page', () => {
    for (const n of ['shot.png', 'Scan.PDF', 'a.jpeg', 'a.webp', 'clip.mp4', 'talk.mp3']) expect(fileLink(C, `/home/ada/${n}`, 'view')).toMatch(new RegExp(`^https://[^?#]+/home/ada/${n}$`));
    expect(fileLink(C, '/home/ada/My Übersicht #1?.png', 'view')).toMatch(/\/home\/ada\/My%20%C3%9Cbersicht%20%231%3F\.png$/);
    // Text (an SVG is text), what no browser draws, and a name that is all ending stay on the program's page.
    for (const n of ['logo.svg', 'page.html', 'site.zip', 'a.heic', 'png', '.png', 'a.png.txt']) expect(fileLink(C, `/home/ada/${n}`, 'view')).toMatch(/\?view$/);
    expect(fileLink(C, '/home/ada/shot.png', 'edit')).toMatch(/\/shot\.png\?edit$/);
    expect(fileLink(C, '/api/v1/shot.png', 'view')).toBe('');
  });
  it('encodes each part, so a name cannot add a query or a path', () => {
    expect(fileLink(C, '/home/a b/x?y#z&q=1', 'download')).toMatch(/\/api\/v1\/files\/home\/a%20b\/x%3Fy%23z%26q%3D1\?download=1$/);
  });
  it('sends % and \\ encoded, so 100%25.txt is never 100%.txt and a\\b never a/b', () => {
    expect(fileLink(C, '/home/100%25.txt', 'download')).toMatch(/\/home\/100%2525\.txt\?download=1$/);
    expect(fileLink(C, '/home/50% off/a%2Fb.txt', 'view')).toMatch(/\/home\/50%25%20off\/a%252Fb\.txt\?view$/);
    expect(fileLink(C, '/home/a\\b', 'view')).toMatch(/\/home\/a%5Cb\?view$/);
  });
  it('refuses what core cannot send and the program\'s own first parts, but no depth limit', () => {
    expect(fileLink(C, '/\\a', 'view')).toBe('');
    expect(fileLink(C, '/home/bell\u0007.txt', 'view')).toBe('');
    expect(fileLink(C, '/__hoody' + '-files__/openapi.json', 'view')).toBe('');
    expect(fileLink(C, '/hoody-files-assets_v1.2.3/index.js', 'edit')).toBe('');
    expect(fileLink(C, '/srv/a/b/c/d/e/f/g/h/i.txt', 'download')).not.toBe('');
  });
  it('gives no link where the program would read something else, or the name is not exact', () => {
    expect(fileLink(C, '/', 'zip')).toBe('');
    expect(fileLink(C, '/', 'download')).toBe('');
    expect(fileLink(C, '/stat/x', 'zip')).toBe('');
    expect(fileLink(C, '/stat/x', 'download')).toBe('');
    expect(fileLink(C, '/stat/x', 'view')).not.toBe('');
    expect(fileLink(C, '/api/v1/files', 'view')).toBe('');
    expect(fileLink(C, '/api/v1/files', 'download')).not.toBe('');
    expect(fileLink(C, '/home/caf�', 'download')).toBe('');
    expect(fileLink({ ...C, server_name: '' }, '/home/ada/notes.txt', 'download')).toBe('');
  });
});

describe('previews', () => {
  it('picks images by name and everything else as text', () => {
    expect(previewKind('photo-001.JPG')).toBe('image');
    expect(previewKind('a.webp')).toBe('image');
    expect(previewKind('logo.svg')).toBe('text');
    expect(previewKind('.png')).toBe('text');
    expect(previewKind('README.md')).toBe('text');
  });
  it('shows only PNG, JPEG, GIF and WebP bytes as a data: image', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    expect(imageDataUrl(png)).toMatch(/^data:image\/png;base64,/);
    expect(imageDataUrl(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toMatch(/^data:image\/jpeg;base64,/);
    expect(imageDataUrl(new Uint8Array([...'GIF89a'].map((c) => c.charCodeAt(0))))).toMatch(/^data:image\/gif;/);
    expect(imageDataUrl(new Uint8Array([...'RIFF\0\0\0\0WEBPVP8 '].map((c) => c.charCodeAt(0))))).toMatch(/^data:image\/webp;/);
    expect(imageDataUrl(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
    expect(imageDataUrl(new TextEncoder().encode('{"error":"x"}'))).toBeNull();
    expect(imageDataUrl(new Uint8Array([...'RIFF\0\0\0\0WAVE'].map((c) => c.charCodeAt(0))))).toBeNull();
  });
  it('round-trips a large image through base64', () => {
    const big = new Uint8Array(100_000).map((_, i) => i % 251);
    big.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const url = imageDataUrl(big)!;
    expect(atob(url.split(',')[1]!).length).toBe(big.length);
  });
  it('writes control characters escaped, keeps tabs and line ends, and refuses NUL as not text', () => {
    expect(textOf(new TextEncoder().encode('a\tb\r\nc\u001b[31md\u0007'))).toBe('a\tb\nc\\x1B[31md\\x07');
    expect(textOf(new Uint8Array([0x61, 0x00, 0x62]))).toBeNull();
    expect(textOf(new TextEncoder().encode('\u0085x'))).toBe('\\x85x');
    expect(textOf(new TextEncoder().encode('a\u202eb\u200bc\ufeff\u061c'))).toBe('a\\u202Eb\\u200Bc\\uFEFF\\u061C');
    // A leading BOM is written out too, not dropped by the decoder.
    expect(textOf(new TextEncoder().encode('\ufeffhello'))).toBe('\\uFEFFhello');
  });
  it('reads a failed preview as one plain state', () => {
    expect(previewProblem({ kind: 'too_large', status: 200 }, false).kind).toBe('big');
    expect(previewProblem({ kind: 'refused', status: 404 }, true).kind).toBe('gone');
    expect(previewProblem({ kind: 'private', status: 403 }, true).kind).toBe('off');
    // A 403 on text is no "thumbnails off": the cause is not named.
    expect(previewProblem({ kind: 'private', status: 403 }, false).kind).toBe('failed');
    expect(previewProblem({ kind: 'unavailable', status: 502 }, true).kind).toBe('failed');
  });
});

describe('find', () => {
  it('sends what the program accepts, trimmed', () => {
    expect(findQuery('  notes ')).toBe('notes');
    expect(findQuery('')).toBeNull();
    expect(findQuery(' / ')).toBeNull();
    expect(findQuery('\\')).toBeNull();
    expect(findQuery('a'.repeat(512))).toBe('a'.repeat(512));
    expect(findQuery('a'.repeat(513))).toBeNull();
    // U+023E is 2 bytes and lowercases to 3: 256 of them pass raw (512) but not lowercased (768).
    expect(findQuery('Ⱦ'.repeat(256))).toBeNull();
  });
  it('reads matches below the folder with their full paths', () => {
    const got = foundOf({ path: '/home', count: 2, entries: [
      { name: '/home/ada/notes.txt', is_dir: false, size: 12, modified: 10 },
      { name: '/home/ada/projects', is_dir: true, size: 0, modified: null },
    ] }, '/home')!;
    expect(got.capped).toBe(false);
    expect(got.items).toEqual([
      { path: '/home/ada/notes.txt', name: 'ada/notes.txt', dir: false, size: 12, modified: 10_000, lossy: false },
      { path: '/home/ada/projects', name: 'ada/projects', dir: true, size: null, modified: null, lossy: false },
    ]);
  });
  it('makes the whole answer unreadable for one bad or out-of-folder entry, never a shorter list', () => {
    const at = (entries: unknown[]) => ({ path: '/home', entries });
    expect(foundOf(at([{ name: '/home/a', is_dir: 'no', size: 1 }]), '/home')).toBeNull();
    expect(foundOf(at([{ name: '/etc/passwd', is_dir: false, size: 1 }]), '/home')).toBeNull();
    expect(foundOf(at([{ name: '/homeless/x', is_dir: false, size: 1 }]), '/home')).toBeNull();
    expect(foundOf(at([{ name: '/home', is_dir: true, size: 0 }]), '/home')).toBeNull();
    // A path that leaves the folder by `..`, a `.` part, or a relative name is no answer to this search.
    expect(foundOf(at([{ name: '/home/../etc/passwd', is_dir: false, size: 1 }]), '/home')).toBeNull();
    expect(foundOf(at([{ name: '/home/./a', is_dir: false, size: 1 }]), '/home')).toBeNull();
    expect(foundOf(at([{ name: 'home/a', is_dir: false, size: 1 }]), '/home')).toBeNull();
    // Another folder's answer, even an empty one, and an answer naming no folder.
    expect(foundOf({ path: '/elsewhere', entries: [] }, '/home')).toBeNull();
    expect(foundOf({ entries: [] }, '/home')).toBeNull();
    expect(foundOf({ path: '/home/', entries: [] }, '/home')).toEqual({ items: [], capped: false });
    expect(foundOf({ path: '/home' }, '/home')).toBeNull();
    expect(foundOf(null, '/home')).toBeNull();
  });
  it('puts the real name of a searched folder with a \\ back in front', () => {
    const got = foundOf({ path: '/srv/a\\b', entries: [{ name: '/srv/a/b/note.txt', is_dir: false, size: 1 }] }, '/srv/a\\b')!;
    expect(got.items.map((f) => [f.path, f.name, f.twin])).toEqual([['/srv/a\\b/note.txt', 'note.txt', undefined]]);
    // A program that answers with the real path.
    const real = foundOf({ path: '/srv/a\\b', entries: [{ name: '/srv/a\\b/c\\d.txt', is_dir: false, size: 1 }] }, '/srv/a\\b')!;
    expect(real.items.map((f) => [f.path, f.name])).toEqual([['/srv/a\\b/c\\d.txt', 'c\\d.txt']]);
    // The top folder, and a match outside.
    expect(foundOf({ path: '/', entries: [{ name: '/a/b', is_dir: false, size: 1 }] }, '/')!.items[0]).toMatchObject({ path: '/a/b', name: 'a/b' });
    expect(foundOf({ path: '/srv/a\\b', entries: [{ name: '/srv/a/c', is_dir: false, size: 1 }] }, '/srv/a\\b')).toBeNull();
  });
  it('marks two matches of one path: one of them has a \\ in its name', () => {
    const file = (name: string, size: number) => ({ name, is_dir: false, size });
    const got = foundOf({ path: '/srv', entries: [file('/srv/c/d.txt', 1), file('/srv/e.txt', 2), file('/srv/c/d.txt', 3)] }, '/srv')!;
    expect(got.items.map((f) => f.twin === true)).toEqual([true, false, true]);
  });
  it('says when the program stopped at its limit, and marks inexact names', () => {
    const entries = Array.from({ length: FIND_CAP }, (_, i) => ({ name: `/srv/f${i}`, is_dir: false, size: 1 }));
    expect(foundOf({ path: '/srv', entries }, '/srv')!.capped).toBe(true);
    expect(foundOf({ path: '/srv', entries: [{ name: '/srv/caf�', is_dir: false, size: 1 }] }, '/srv')!.items[0]!.lossy).toBe(true);
  });
});

// The files program's openapi.json: getFile on /api/v1/files/{path} documents ?thumbnail (+size), ?lines and ?q.
describe('read-only routes', () => {
  type R = { method: string; path: string; query: readonly string[]; maxBytes?: number };
  const all = (Object.values(roRoutes) as unknown[]).filter((v): v is R => typeof v === 'object' && v !== null && 'path' in v);
  it('declares only documented reads of getFile and grepFiles, each for an item at any depth', () => {
    expect(all.length).toBe(4);
    for (const r of all) {
      expect(r.method).toBe('GET');
      expect(r.path).toMatch(/^\/api\/v1\/files(\/grep)?\/\*parts$/);
      expect(r.path.includes('/files/grep/') ? [['pattern', 'fixed_string', 'ignore_case', 'max_count', 'max_matches']] : [['thumbnail', 'size'], ['lines'], ['q']]).toContainEqual([...r.query]);
    }
  });
  it('bounds a search answer', () => {
    for (const r of [roRoutes.findRoute, roRoutes.textRoute]) expect(r.maxBytes).toBe(roRoutes.FIND_BYTES);
  });
});

describe('textPreview', () => {
  const file = (n: number) => Array.from({ length: n }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
  it('asks one line past what it shows', () => {
    expect(TEXT_ASK).toBe(`1-${TEXT_LINES + 1}`);
  });
  it('a file of exactly TEXT_LINES lines is whole: no "rest" footer', () => {
    expect(textPreview(file(TEXT_LINES))).toMatchObject({ lines: TEXT_LINES, more: false });
  });
  it('a file with one line more shows TEXT_LINES lines and says there is more', () => {
    const p = textPreview(file(TEXT_LINES + 1));
    expect(p).toMatchObject({ lines: TEXT_LINES, more: true });
    expect(p.text.split('\n').at(-1)).toBe(`line ${TEXT_LINES}`);
  });
  it('an empty file has no lines', () => {
    expect(textPreview('')).toEqual({ text: '', lines: 0, more: false });
  });
});

describe('a search inside files (textHitsOf, around)', () => {
  const answer = (over: object = {}) => ({ path: '/srv', truncated: false, matches: [{ path: '/srv/app/a.txt', line_number: 3, column_byte: 0, line: 'port 8080' }], ...over });
  it('reads each line with its file below the folder', () => {
    expect(textHitsOf(answer(), '/srv')).toMatchObject({ cut: false, items: [{ path: '/srv/app/a.txt', name: 'app/a.txt', line: 3, text: 'port 8080' }] });
  });
  it('an answer about another folder, or a file outside this one, is no answer', () => {
    expect(textHitsOf(answer({ path: '/home' }), '/srv')).toBeNull();
    expect(textHitsOf(answer({ matches: [{ path: '/srv2/a.txt', line_number: 1, column_byte: 0, line: 'x' }] }), '/srv')).toBeNull();
  });
  it('a search that ran out of time says so also with nothing found', () => {
    expect(textHitsOf(answer({ matches: [], truncated: true }), '/srv')).toEqual({ items: [], cut: true });
  });
  it('a long line shows the part around the text', () => {
    const shown = around(`${'a'.repeat(300)} Needle ${'b'.repeat(300)}`, 'needle');
    expect(shown).toContain('Needle');
    expect(shown.length).toBeLessThan(100);
    expect(around('  short needle', 'needle')).toBe('short needle');
  });
});
