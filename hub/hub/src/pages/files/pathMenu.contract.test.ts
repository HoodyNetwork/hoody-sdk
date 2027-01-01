// Vitest: the kit's menu of a path (kit/path) can't read a page's rules, so it carries its own copy of two of them. Here they are held
// to the pages' own: what Files can show (logic.ts blockedPath), and who can open a computer's addresses (Computers' access).
import { describe, expect, it } from 'vitest';
import { filesHref, filesShows, whoOf } from '@kit/path/links.pure';
import { access } from '../computers/logic';
import { DEEP_DIR, LONG_DIR, TOO_LONG_NAME } from './deep.fixtures';
import { blockedPath, startHref } from './logic';

const deep = (n: number) => '/' + Array.from({ length: n }, (_, i) => `d${i}`).join('/');

describe("the kit's copies of two page rules", () => {
  it.each([
    '/', '/srv/app', '/srv/my notes.txt', '/srv/a#b', '/srv/Größe.txt', '/srv/文書', '/srv/50% off', '/srv/a\\b', '/srv/a\u0007b', '/srv/a\ufffdb', '/srv/-rf', '/srv/~x',
    deep(8), deep(9), DEEP_DIR, LONG_DIR, `${LONG_DIR}/${TOO_LONG_NAME}`, '/health', '/grep/x', '/api/v1', '/srv/' + 'x'.repeat(255), '/srv/' + 'x'.repeat(300), '/srv/' + 'ä'.repeat(200), deep(4).replace(/d/g, 'd'.repeat(240)), '/' + Array.from({ length: 8 }, () => 'ä'.repeat(256)).join('/'),
  ])('Files shows %s exactly when the menu says so', (path) => {
    expect(filesShows(path)).toBe(blockedPath(path) === null);
  });

  it('who can open it, as Computers says it', () => {
    const word = { open: 'open', set: 'rules', unchecked: null, unknown: null } as const;
    for (const scope of [undefined, 'none', 'computer', 'project', 'both', 'unknown'] as const) {
      for (const has of [true, false, null] as const) {
        const row = { has_proxy_permissions: has, ...(scope ? { proxy_permissions_scope: scope } : {}) } as Parameters<typeof access>[0];
        expect([scope, has, whoOf(row)]).toEqual([scope, has, word[access(row).state]]);
      }
    }
  });

  it("the address the menu makes is one Files reads: folder, row, ask and line", () => {
    const q = Object.fromEntries(new URL(filesHref('atlas.00a1', '/srv/app', { select: 'a b#1.js', open: 'preview', line: 7 }), 'https://hub.invalid').searchParams);
    const to = new URL(startHref(q)!, 'https://hub.invalid').searchParams;
    expect([to.get('a'), to.get('ap'), to.get('asel'), to.get('aopen')]).toEqual(['atlas.00a1', '/srv/app', 'a b#1.js', 'preview:7']);
  });
});
