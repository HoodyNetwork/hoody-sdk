// public/auth/hub-first.js: the frame of the first look (firstLook.css) and the first page's files. The script runs as
// the browser runs it: evaluated here over a head like the one the build writes.
import rescueSource from '../../../public/auth/hub-chunk-rescue.js?raw';
import firstSource from '../../../public/auth/hub-first.js?raw';
import indexHtml from '../../index.html?raw';
import { plansAddress } from '@kit/plansAddress';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import shellSource from './AppShell.tsx?raw';
import { NOTICE_ROOM_KEY } from './notices';

const root = document.documentElement;
const run = () => { new Function(firstSource as string)(); };
afterEach(() => {
  window.location.hash = '';
  localStorage.clear();
  root.removeAttribute('data-hub-first');
  root.style.removeProperty('--first-room');
  // Every run waits for the program's file: let the ones of this test see it, with no page map, so none is left.
  document.head.querySelectorAll('link,#hub-page-chunks').forEach((e) => e.remove());
  const big = document.createElement('link');
  big.rel = 'modulepreload';
  big.href = '/auth/hub/assets/boot-00000000.js';
  document.head.appendChild(big);
  big.dispatchEvent(new Event('load'));
  big.remove();
});

describe('the first look', () => {
  it('stands in the page as plain parts without a word, a picture or a name, before the app', () => {
    const html = indexHtml as string;
    const look = /<div id="root">(.*?)<\/div><\/div>/.exec(html)?.[1] ?? '';
    expect(look.replace(/<\/?i>/g, '')).toBe('<div data-first-look aria-hidden="true">');
    const at = html.indexOf('<script src="/auth/hub-first.js"></script>');
    expect(at).toBeGreaterThan(html.indexOf('/auth/hub-boot-gate.js'));
    expect(at).toBeLessThan(html.indexOf('type="module"'));
  });

  it('names the frame of the first look: the strip alone where the shell draws no list or with a folded menu, else the open menu', () => {
    let width = 1280;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: width >= Number(/^\(min-width: (\d+)px\)$/.exec(q)?.[1]) }));
    const frame = (hash: string, storage?: Record<string, string>) => {
      localStorage.clear();
      for (const [k, v] of Object.entries(storage ?? {})) localStorage.setItem(k, v);
      window.location.hash = hash;
      run();
      return root.getAttribute('data-hub-first');
    };
    try {
      // The first page: its list only from the width the shell gives it one (AppShell.tsx OVERVIEW_BESIDE).
      const from = Number(/const OVERVIEW_BESIDE = '\(min-width: (\d+)px\)'/.exec(shellSource as string)?.[1]);
      for (const hash of ['', '#/overview', '#/overview?setup=1', '#/home', '#/bots']) {
        width = from - 1;
        expect(frame(hash), hash).toBe('home');
        width = from;
        expect(frame(hash), hash).toBe('area');
      }
      expect(frame('#/overview', { 'hub.v3.shell': '{"collapsed":true}' })).toBe('home');
      for (const hash of ['#/plans', '#/plans?free=1', '#/board', '#/notifications']) expect(frame(hash), hash).toBe('home');
      // The old addresses of the plans go where the router sends them (kit/plansAddress.ts), the rest of Billing stays.
      for (const hash of ['#/billing?view=plans', '#/billing?view=plans#plans', '#/billing?get=1', '#/billing?plan=pro&term=year', '#/billing', '#/billing?view=invoices&plan=pro', '#/billing?sheet=x&plan=pro']) {
        expect(frame(hash), hash).toBe(plansAddress(hash.slice(1)) ? 'home' : 'area');
      }
      expect(frame('#/bots?view=all')).toBe('area');
    } finally {
      vi.unstubAllGlobals();
    }
    expect(frame('#/computers')).toBe('area');
    expect(frame('#/computers', { 'hub.v3.shell': '{"collapsed":true}' })).toBe('home');
    expect(frame('#/computers', { 'hub.v3.shell': 'not json' })).toBe('area');
  });
});

describe('a program file that cannot be loaded', () => {
  it('brings the message with Reload over the frame, not under it', async () => {
    const style = document.createElement('style');
    style.textContent = readFileSync(join(import.meta.dirname, 'firstLook.css'), 'utf8');
    document.head.appendChild(style);
    document.body.innerHTML = /<div id="root">.*?<\/div><\/div>/.exec(indexHtml as string)?.[0] ?? '';
    const chunks = root.getAttribute('data-hub-chunks');
    root.removeAttribute('data-hub-chunks');
    vi.stubGlobal('fetch', vi.fn(async () => ({ status: 404 })));
    try {
      new Function(rescueSource as string)();
      const lost = document.createElement('script');
      lost.type = 'text/plain'; // only its address matters: nothing is loaded here
      lost.src = '/auth/hub/assets/boot-00000000.js';
      document.body.appendChild(lost);
      lost.dispatchEvent(new Event('error'));
      await vi.waitFor(() => expect(document.getElementById('hub-chunk-rescue')).not.toBeNull());
      const message = document.getElementById('hub-chunk-rescue') as HTMLElement;
      const frame = document.querySelector('[data-first-look]') as HTMLElement;
      expect(message.querySelector('button')?.textContent).toBe('Reload');
      // Both are fixed over the window without a z-index, so the later one in the page is on top: the message.
      for (const el of [frame, message]) {
        expect(getComputedStyle(el).position).toBe('fixed');
        expect(getComputedStyle(el).zIndex).not.toMatch(/\d/);
      }
      expect(frame.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    } finally {
      vi.unstubAllGlobals();
      if (chunks !== null) root.setAttribute('data-hub-chunks', chunks);
      document.body.innerHTML = '';
      style.remove();
    }
  });
});

describe('the room of the notice row', () => {
  const room = (kept: string | null) => {
    root.style.removeProperty('--first-room');
    localStorage.clear();
    if (kept !== null) localStorage.setItem(NOTICE_ROOM_KEY, kept);
    run();
    return root.style.getPropertyValue('--first-room');
  };
  it('is left as high as the row stood last at this width, and not at another width, without a row or for anything else kept', () => {
    const w = window.innerWidth;
    expect(room(JSON.stringify({ w, h: 50 }))).toBe('50px');
    expect(room(null)).toBe('');
    expect(room(JSON.stringify({ w: w + 1, h: 88 }))).toBe('');
    for (const h of [0, -5, 4000, '50', null]) expect(room(JSON.stringify({ w, h })), String(h)).toBe('');
    expect(room('not json')).toBe('');
  });
  it('moves the whole picture down, and the welcome asks for none', () => {
    const css = readFileSync(join(import.meta.dirname, 'firstLook.css'), 'utf8');
    expect(css).toMatch(/\[data-first-look\] \{[^}]*inset: var\(--first-room\) var\(--hub-side\) 0;/);
    run();
    expect(root.style.getPropertyValue('--first-room')).toBe('');
  });
});

describe('the files of the first page', () => {
  const BASE = '/auth/hub/assets/';
  const put = (tag: string, attrs: Record<string, string>, text = '') => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    el.textContent = text;
    el.setAttribute('data-test', '');
    document.head.appendChild(el);
    return el;
  };
  const names = () => [...document.head.querySelectorAll('link[rel]:not([data-test])')].map((l) => l.getAttribute('href')?.replace(BASE, ''));
  const files = ['pages-AAAAAAA1.css', ...Array.from({ length: 12 }, (_, i) => `view${i}-BBBBBBB1.js`), 'files-CCCCCCC1.js'];
  /** The head as the build writes it; answers the program's large file. */
  function head(base = BASE) {
    run();
    put('script', { type: 'application/json', id: 'hub-page-chunks' }, JSON.stringify({ base, files, pages: { home: files.slice(0, -1).map((_, i) => i), files: [files.length - 1] } }));
    return put('link', { rel: 'modulepreload', href: `${BASE}boot-DDDDDDD1.js` });
  }

  it('are fetched once the program has arrived, ten at a time and each once', () => {
    const big = head();
    expect(names()).toEqual([]);
    big.dispatchEvent(new Event('load'));
    expect(names()).toEqual(files.slice(0, 10));
    const links = [...document.head.querySelectorAll('link[rel]:not([data-test])')];
    expect(links[0]).toMatchObject({ rel: 'preload', as: 'style' });
    expect(links[1]?.getAttribute('rel')).toBe('modulepreload');
    for (const l of links) l.dispatchEvent(new Event('load'));
    expect(names()).toEqual(files.slice(0, -1));
    big.dispatchEvent(new Event('load'));
    expect(names()).toHaveLength(files.length - 1);
  });

  it('are those of the page the address names, and none for an address without a page or from another place', () => {
    // The overview is the first page, whose files stand under its id.
    window.location.hash = '#/overview?setup=1';
    head().dispatchEvent(new Event('load'));
    expect(names()).toEqual(files.slice(0, 10));
    document.head.querySelectorAll('link,#hub-page-chunks').forEach((e) => e.remove());
    window.location.hash = '#/files/x';
    head().dispatchEvent(new Event('load'));
    expect(names()).toEqual(['files-CCCCCCC1.js']);
    document.head.querySelectorAll('link,#hub-page-chunks').forEach((e) => e.remove());
    window.location.hash = '#/nothing';
    head().dispatchEvent(new Event('load'));
    expect(names()).toEqual([]);
    document.head.querySelectorAll('link,#hub-page-chunks').forEach((e) => e.remove());
    window.location.hash = '';
    head('https://x.test/').dispatchEvent(new Event('load'));
    expect(names()).toEqual([]);
  });
});
