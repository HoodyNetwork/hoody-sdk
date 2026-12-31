// The sidebar (Sidebar.tsx): the web's areas with their pages scroll; the foot (Plans, Rent servers) and the web Hub's address
// are pinned under them at the bottom of the column. The address is the host's web origin (servedHubUrl), one line, a terminal hyperlink (OSC 8) whose target is the
// WHOLE address; with no web origin there is no address row.
import { afterAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';
import { webHubShown } from './Sidebar';

setDefaultTimeout(60_000);

const ORIGIN = 'https://h.cloud.test';
const HUB = ORIGIN + '/auth/home';

let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

async function close(): Promise<void> {
  await t?.dispose(); t = null;
  await boot?.dispose('term-quit'); boot = null;
  session?.end(); session = null;
}
afterAll(close);

async function open(size: { width: number; height: number }, webOrigin?: string): Promise<string[]> {
  await close();
  const pages: readonly PageManifest[] = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession(webOrigin ? { webOrigin } : {});
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'notes', fx: null });
  await boot.start(session, () => {});
  t = await drawTest(createTermApp({ pages, queryClient, path: '/notes', onQuit: () => {} }).element, size);
  const end = performance.now() + 8000;
  let f = await t.settle();
  for (; (!f.includes('HOODY') || f.includes('Loading…')) && performance.now() < end; f = await t.settle()) await new Promise((r) => setTimeout(r, 30));
  // The sidebar's cells: rows under the top bar and above the status line, the 23 cells left of the rule.
  return f.split('\n').slice(1, size.height - 1).map((l) => l.slice(0, 23).trimEnd());
}

/** Every OSC 8 link target the renderer holds (OpenTUI keeps a text's link on its span nodes, `_link`). */
function linksOf(node: unknown, out: string[] = []): string[] {
  const spans = (x: unknown): void => {
    const s = x as { _link?: { url?: unknown }; _children?: unknown[] } | null;
    if (!s || typeof s !== 'object') return;
    if (typeof s._link?.url === 'string') out.push(s._link.url);
    for (const c of s._children ?? []) spans(c);
  };
  const n = node as { rootTextNode?: unknown; getChildren?: () => unknown[] };
  try { spans(n.rootTextNode); } catch { /* not a text */ }
  for (const k of n.getChildren?.() ?? []) linksOf(k, out);
  return out;
}

// Support's row, with its count of tickets with unread replies when it has one (its navCount, shown as on the web).
const SUPPORT = /^   Support(\s+\d+)?$/;
const PLANS = /^ Plans$/;
const RENT = /^ \+ Rent servers$/;
const lastFilled = (rows: string[]): number => { let i = rows.length - 1; while (i >= 0 && rows[i] === '') i--; return i; };
const rowOf = (rows: string[], re: RegExp): number => rows.findIndex((r) => re.test(r));

test('the shown address: without the scheme when it fits 23 cells, else the host; the target always the whole URL', () => {
  expect(webHubShown('https://h.cloud.test/auth/home')).toEqual({ text: 'h.cloud.test/auth/home', href: 'https://h.cloud.test/auth/home' });
  expect(webHubShown('https://hub.example.test/auth/home')).toEqual({ text: 'hub.example.test', href: 'https://hub.example.test/auth/home' });
  expect(webHubShown('')).toBeNull();
  expect(webHubShown('javascript:alert(1)')).toBeNull();
});

test('120x40: the areas of the web with their pages, the foot at the bottom, the address on the last row, linked to the whole URL', async () => {
  const rows = await open({ width: 120, height: 40 }, ORIGIN);
  const said = rows.join('\n');
  const last = lastFilled(rows);
  expect(rows[last], said).toBe('h.cloud.test/auth/home');
  expect(last, said).toBe(rows.length - 1);
  expect(rowOf(rows, RENT), said).toBe(last - 2);
  expect(rowOf(rows, PLANS), said).toBe(last - 3);
  // The web's words and order (shell/areas.ts); a page of an area stands below its line, set in.
  const at = [/^ AI & Bots$/, /^   Bots(\s+\d+\+?)?$/, /^ Computers$/, /^   Servers$/, /^   VMs$/, /^ Apps$/, /^ Browsers$/, /^ Files$/, /^▌Notes$/, /^ Email(\s+\d+\+?)?$/, /^ Web addresses$/, /^   Tunnels$/, /^ Board$/, /^ Account & help$/, /^   Billing$/, SUPPORT].map((re) => rowOf(rows, re));
  expect(at.every((n) => n >= 0), said + '\n' + at.join(' ')).toBe(true);
  expect(at, said).toEqual([...at].sort((a, b) => a - b));
  // Free rows go above the foot (pinned down), not under the address.
  expect(rowOf(rows, PLANS) - rowOf(rows, SUPPORT), said).toBeGreaterThan(1);
  expect(linksOf(t!.renderer.root)).toContain(HUB);
});

test('100x24: the areas scroll, the foot stays in view at the bottom', async () => {
  const rows = await open({ width: 100, height: 24 }, ORIGIN);
  expect(rows[rows.length - 1], rows.join('\n')).toBe('h.cloud.test/auth/home');
  expect(rowOf(rows, PLANS), rows.join('\n')).toBe(rows.length - 4);
  expect(rowOf(rows, RENT), rows.join('\n')).toBe(rows.length - 3);
  expect(rows[0], rows.join('\n')).toMatch(/^.AI & Bots/);
});

test('no web origin: no address row; the foot ends the column', async () => {
  const rows = await open({ width: 120, height: 40 });
  const last = lastFilled(rows);
  expect(rows[last], rows.join('\n')).toMatch(RENT);
  expect(last).toBe(rows.length - 1);
  expect(linksOf(t!.renderer.root).filter((u) => u.endsWith('/auth/home'))).toEqual([]);
});
