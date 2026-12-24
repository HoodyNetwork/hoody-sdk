// Vitest: a Hub link to a script's Board view (`/auth/home#/board/open/<handle>/script…`, which frames the script as soon
// as it opens, so opening it runs the script) is never drawn as a link when the reply gives it no mark: while the reply
// streams, without a host, where Prose asks for no marks, a repeated link, past MARKS_MAX. Its words and Copy, as a
// script's own address (Copy only once the reply is finished). Other Hub pages stay links. One rule for the web and the terminal
// (unmarkedNeverOpens).
import { fireEvent, render, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLink } from '@core';
import { setProxyDomain } from '../../core/hosts';
import { LinkHost, MARKS_MAX, markOf, unmarkedNeverOpens, type HostComputer, type HostComputers, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const PROXY = 'computers.cloud.test';
const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const atlas: HostComputer = { id: C, project: P, name: 'atlas' };
const list: HostComputers = { rows: [{ id: C, project_id: P, name: 'atlas', status: 'running', server_name: 'sg1' }], complete: true, failed: false };
const hostOf = (more: Partial<LinkHostValue> = {}): LinkHostValue => ({ realm: 'global', lives: atlas, runs: atlas, computers: list, openHub: () => undefined, ...more });

let unmount: (() => void) | null = null;
const mount = (ui: ReactElement): HTMLElement => {
  const root = document.body.appendChild(document.createElement('div'));
  const r = render(ui, { baseElement: root });
  unmount = () => { r.unmount(); root.remove(); };
  return root;
};
const draw = (text: string, host: LinkHostValue | null, p: { caret?: boolean; marks?: boolean } = {}) => {
  const prose = <Prose text={text} caret={p.caret} marks={p.marks ?? true} />;
  return mount(host ? <LinkHost value={host}>{prose}</LinkHost> : prose);
};
beforeEach(() => setProxyDomain(PROXY));
afterEach(() => {
  unmount?.();
  unmount = null;
  setProxyDomain(null);
  vi.restoreAllMocks();
});

/** A reply reads its links against the page's own origin, so the Hub link is built from it. */
const hub = (path: string) => `${window.location.origin}/auth/home#${path}`;
const VIEWS = ['/board/open/atlas.ab12/script/deploy', '/Board/Open/atlas.ab12/%73cript', '/board/open/a%2Fb/script/x',
  // Dot segments the router resolves before it opens the page, plain and encoded.
  '/x/../board/open/atlas.ab12/script/deploy', '/board/./open/atlas.ab12/script', '/x/%2e%2e/board/open/atlas.ab12/script/deploy'];

/** Nothing in `root` is a link, and pressing every button but Copy opens nothing. */
const nothingOpens = (root: HTMLElement, openHub: ReturnType<typeof vi.fn>) => {
  expect(root.querySelector('a[href]')).toBeNull();
  expect(within(root).queryAllByRole('link')).toEqual([]);
  for (const b of within(root).queryAllByRole('button')) if (!/^Copy/.test(b.getAttribute('aria-label') ?? '')) fireEvent.click(b);
  for (const call of openHub.mock.calls) expect(String(call[0])).not.toMatch(/board/i);
};

describe('a Hub script view without a mark', () => {
  for (const path of VIEWS) {
    it(`${path}: words while streaming (Copy once the reply is finished), words and Copy without a host and where Prose asks for no marks`, () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      for (const [label, text] of [['bare', `See ${hub(path)} now`], ['labelled', `See [the deploy view](${hub(path)}).`]] as const) {
        for (const [h, p] of [[hostOf(), { caret: true }], [null, {}], [hostOf(), { marks: false }]] as const) {
          const openHub = vi.fn();
          const root = draw(text, h ? { ...h, openHub } : null, p);
          const copy = within(root).queryByRole('button', { name: /^Copy the address on / });
          if ('caret' in p) expect(copy, `${label} ${path}: no Copy while the reply streams`).toBeNull();
          else expect(copy, `${label} ${path}`).toBeTruthy();
          nothingOpens(root, openHub);
          unmount?.();
          unmount = null;
        }
      }
      expect(open).not.toHaveBeenCalled();
    });
  }

  it(`past ${MARKS_MAX} marks: the script view is words and Copy, never a link`, () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const openHub = vi.fn();
    const marks = Array.from({ length: MARKS_MAX }, (_, i) => `https://${P}-${C}-exec-1.sg1.${PROXY}/r${i}`).join(' ');
    const root = draw(`${marks} then ${hub('/board/open/atlas.ab12/script/deploy')}`, hostOf({ openHub }));
    expect(within(root).getAllByRole('button', { name: /^Copy the address on / })).toHaveLength(1);
    expect(root.querySelector('a[href]')).toBeNull();
    expect(open).not.toHaveBeenCalled();
  });

  it('another Hub page without a mark stays a link', () => {
    const root = draw(`See ${hub('/scripts?sel=deploy')} and ${hub('/board/open/atlas.ab12/terminal-1')}`, null);
    expect(root.querySelectorAll('a[href]').length).toBe(2);
  });
});

describe('an exec address shaped like one outside the proxy domain (a terminal Hub, another cluster)', () => {
  const shaped = `https://${P}-${C}-exec-1.sg1.other-cloud.test/wipe`;
  it('is never a link without its mark', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    for (const [h, p] of [[hostOf(), { caret: true }], [null, {}], [hostOf(), { marks: false }]] as const) {
      const root = draw(`Run ${shaped} now`, h, p);
      expect(root.querySelector('a[href]')).toBeNull();
      unmount?.();
      unmount = null;
    }
    expect(open).not.toHaveBeenCalled();
  });
  it('on a computer of yours its mark opens that computer\'s Scripts page, never the address', () => {
    const r = readLink(shaped, { proxy: PROXY, origin: 'https://hub.cloud.test' })!;
    expect(r.family).toBe('shaped');
    expect(markOf(r, hostOf())).toMatchObject({ kind: 'script', open: { k: 'hub', path: `/scripts?computer=atlas.${'b'.repeat(12)}` } });
  });
});

describe('unmarkedNeverOpens', () => {
  const env = { proxy: PROXY, origin: 'https://hub.cloud.test' };
  const read = (u: string) => readLink(u, env);
  it('a Hub script view, a script and a local address never open; other Hub pages and outside links do', () => {
    for (const path of VIEWS) {
      const u = `https://hub.cloud.test/auth/home#${path}`;
      expect(unmarkedNeverOpens(read(u), read(u)!.href), path).toBe(true);
    }
    const script = `https://${P}-${C}-exec-1.sg1.${PROXY}/wipe`;
    expect(unmarkedNeverOpens(read(script), script)).toBe(true);
    expect(unmarkedNeverOpens(read('http://localhost:8080/x'), 'http://localhost:8080/x')).toBe(true);
    for (const u of ['https://hub.cloud.test/auth/home#/scripts?sel=deploy', 'https://hub.cloud.test/auth/home#/board/open/atlas.ab12/terminal-1', 'https://example.com/docs']) {
      expect(unmarkedNeverOpens(read(u), read(u)!.href), u).toBe(false);
    }
    expect(unmarkedNeverOpens(undefined, 'https://example.com')).toBe(false);
  });
});
