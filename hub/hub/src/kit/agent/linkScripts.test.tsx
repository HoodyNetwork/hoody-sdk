// Vitest: a script never opens (runs) from a reply in one click. A Hub link to a script's Board view
// (`/auth/home#/board/open/<handle>/script/<route>`, which frames the script at once) opens the Scripts page, as a script's own
// address does; every route of one computer gets its own mark (the key holds the path); and a script or local address the reply
// leaves without a mark (streaming, no host, past MARKS_MAX) is its words and Copy (Copy only once the reply is finished), never a
// link.
import { fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readLink } from '@core';
import { setProxyDomain } from '../../core/hosts';
import { LinkHost, MARKS_MAX, hubScriptView, markOf, type HostComputer, type HostComputers, type LinkHostValue } from './linkHost';
import { Prose } from './Reply';

const PROXY = 'computers.cloud.test';
const HUB = 'https://hub.cloud.test';
const P = 'a'.repeat(24);
const C = 'b'.repeat(24);
const OTHER = 'c'.repeat(24);
/** The Scripts page of the chat's computer, as a mark opens it (core computerSel). */
const SCRIPTS = `/scripts?computer=atlas.${'b'.repeat(12)}`;
const on = (name: string, n: number | string = 1, c = C) => `https://${P}-${c}-${name}-${n}.sg1.${PROXY}`;
const env = () => ({ proxy: PROXY, origin: HUB });
const atlas: HostComputer = { id: C, project: P, name: 'atlas' };
const list = (status: string): HostComputers => ({ rows: [{ id: C, project_id: P, name: 'atlas', status, server_name: 'sg1' }], complete: true, failed: false });
const hostOf = (computers: HostComputers | null, more: Partial<LinkHostValue> = {}): LinkHostValue => ({ realm: 'global', lives: atlas, runs: atlas, computers, openHub: () => undefined, ...more });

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
// A reply reads its links against the page's own origin (md.ts linkEnv), so the reply test builds its Hub link from
// window.location.origin; markOf takes HUB through env().
beforeEach(() => setProxyDomain(PROXY));
afterEach(() => {
  unmount?.();
  unmount = null;
  setProxyDomain(null);
  vi.restoreAllMocks();
});

describe('a Hub link to a script view', () => {
  const m = (url: string) => markOf(readLink(url, env())!, hostOf(list('running')));
  it('opens the Scripts page, never the view that runs it', () => {
    for (const path of ['/board/open/atlas.ab12/script/deploy', '/board/open/atlas.ab12/script', '/board/open/atlas.ab12/script/sys/report']) {
      expect(m(`${HUB}/auth/home#${path}`), path).toMatchObject({ kind: 'hub', open: { k: 'hub', path: '/scripts' } });
    }
  });
  it('read as loosely as the router: case, encoding, an encoded slash', () => {
    for (const path of ['/Board/Open/atlas.ab12/SCRIPT/deploy', '/board/open/atlas.ab12/%73cript/deploy', '/board/%6Fpen/atlas.ab12/%2573cript', '/board/open/a%2Fb/script/x', '/board/open/atlas.ab12/script/'])
      expect(hubScriptView(path), path).toBe(true);
  });
  it('other Hub pages keep their path, a Board program view too', () => {
    expect(m(`${HUB}/auth/home#/board/open/atlas.ab12/terminal-1`)).toMatchObject({ open: { k: 'hub', path: '/board/open/atlas.ab12/terminal-1' } });
    expect(m(`${HUB}/auth/home#/board/open/script/terminal-1`)).toMatchObject({ open: { k: 'hub', path: '/board/open/script/terminal-1' } });
    expect(m(`${HUB}/auth/home#/scripts?sel=deploy`)).toMatchObject({ open: { k: 'hub', path: '/scripts?sel=deploy' } });
    expect(m(`${HUB}/auth/home#/board?b=x`)).toMatchObject({ open: { k: 'hub', path: '/board?b=x' } });
  });
  it('pressed in a reply, the host opens /scripts', () => {
    const openHub = vi.fn();
    const origin = window.location.origin;
    draw(`See ${origin}/auth/home#/board/open/atlas.ab12/script/deploy`, hostOf(list('running'), { openHub }));
    fireEvent.click(screen.getByRole('button', { name: 'Open This Hub · /scripts' }));
    expect(openHub).toHaveBeenCalledWith('/scripts');
  });
});

describe('script marks', () => {
  it('every route of one computer gets its own mark', () => {
    const openHub = vi.fn();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    draw(`Status ${on('exec')}/status then [logs](${on('exec')}/wipe)`, hostOf(list('running'), { openHub }));
    fireEvent.click(screen.getByRole('button', { name: 'Open the script atlas · /status' }));
    fireEvent.click(screen.getByRole('button', { name: 'logs (Open the script atlas · /wipe)' }));
    expect(openHub.mock.calls).toEqual([[SCRIPTS], [SCRIPTS]]);
    expect(open).not.toHaveBeenCalled();
  });
  it('the same route twice is still one mark', () => {
    const k = (url: string) => markOf(readLink(url, env())!, hostOf(list('running')))?.key;
    expect(k(`${on('exec')}/a`)).toBe(k(`${on('exec')}/a?x=1`));
    expect(k(`${on('exec')}/a`)).not.toBe(k(`${on('exec')}/b`));
  });
});

describe('a script or local address without a mark', () => {
  /** Every link and every button that could open something, pressed: nothing opens. */
  const pressAll = (root: HTMLElement) => {
    expect(within(root).queryAllByRole('link')).toEqual([]);
    expect(root.querySelector('a[href]')).toBeNull();
    for (const b of within(root).queryAllByRole('button')) if (!/^Copy/.test(b.getAttribute('aria-label') ?? '')) fireEvent.click(b);
  };
  const cases: [string, string][] = [
    ['bare script', `Run ${on('exec')}/wipe now`],
    ['labelled script', `Read [the report](${on('exec')}/wipe).`],
    ['bare local', 'Up at http://localhost:8080/x now'],
    ['labelled local', 'See [my app](http://127.0.0.1:8080/x).'],
  ];
  for (const [name, text] of cases) {
    it(`${name}: words while streaming (Copy once the reply is finished), words and Copy without a host and where Prose asks for no marks`, () => {
      const open = vi.spyOn(window, 'open').mockReturnValue(null);
      for (const [host, p] of [[hostOf(list('running')), { caret: true }], [null, {}], [hostOf(list('running')), { marks: false }]] as const) {
        const root = draw(text, host, p);
        expect(root.textContent, name).not.toContain(C);
        const copy = within(root).queryByRole('button', { name: /^Copy the address on / });
        if ('caret' in p) expect(copy, `${name}: no Copy while the reply streams`).toBeNull();
        else expect(copy, name).toBeTruthy();
        pressAll(root);
        unmount?.();
        unmount = null;
      }
      expect(open).not.toHaveBeenCalled();
    });
  }
  it('Copy gives the whole address', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: write }, configurable: true });
    const root = draw(`Run ${on('exec')}/wipe now`, null);
    fireEvent.click(within(root).getByRole('button', { name: /^Copy the address on / }));
    await vi.waitFor(() => expect(write).toHaveBeenCalled());
    expect(String(write.mock.calls[0]![0])).toBe(`${on('exec')}/wipe`);
  });
  it(`past ${MARKS_MAX} marks a script is words and Copy, never a link`, () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    const many = Array.from({ length: MARKS_MAX + 1 }, (_, i) => `${on('exec')}/r${i}`).join(' ');
    const root = draw(many, hostOf(list('running')));
    expect(within(root).getAllByRole('button', { name: /^Open the script atlas/ })).toHaveLength(MARKS_MAX);
    expect(within(root).getAllByRole('button', { name: /^Copy the address on / })).toHaveLength(1);
    expect(root.querySelector('a[href]')).toBeNull();
    expect(root.textContent).not.toContain(C);
    expect(open).not.toHaveBeenCalled();
  });
  it('a port link without a mark stays a link (only scripts and local addresses change)', () => {
    const root = draw('See https://example.com/docs', null);
    expect(within(root).getByRole('link')).toBeTruthy();
  });
});

describe('a script on a computer not proven yours', () => {
  const hosts: [string, LinkHostValue][] = [
    ['another computer', hostOf(list('running'))],
    ['a failed list', hostOf({ rows: [], complete: false, failed: true })],
    ['a list still loading', hostOf({ rows: null, complete: false, failed: false })],
    ['no list', hostOf(null)],
  ];
  const otherExec = `${on('exec', 1, OTHER)}/wipe`;
  it('opens the Scripts page only, with no way to its address', () => {
    for (const [name, h] of hosts) {
      expect(markOf(readLink(otherExec, env())!, h), name).toMatchObject({ kind: 'other', open: { k: 'hub', path: '/scripts' }, runTab: null });
    }
    // A host shaped like a computer's exec host outside the proxy domain is a script too.
    expect(markOf(readLink(`https://${P}-${OTHER}-exec-1.elsewhere.example/wipe`, env())!, hostOf(list('running')))).toMatchObject({ kind: 'other', open: { k: 'hub', path: '/scripts' }, runTab: null });
    // The chat's own computer no longer in this realm is not proven yours either: Scripts page (which says that computer is not
    // there, never the top bar's scripts in its place), no run.
    expect(markOf(readLink(`${on('exec')}/wipe`, env())!, hostOf({ rows: [], complete: true, failed: false }))).toMatchObject({ kind: 'script', open: { k: 'hub', path: SCRIPTS }, runTab: null });
    // Your own running computer keeps Run it in a new tab; another computer's other links still open in a tab.
    expect(markOf(readLink(`${on('exec')}/wipe`, env())!, hostOf(list('running')))).toMatchObject({ kind: 'script', runTab: `${on('exec')}/wipe` });
    expect(markOf(readLink(on('terminal', 1, OTHER), env())!, hostOf(list('running')))).toMatchObject({ kind: 'other', open: { k: 'tab' } });
  });
  it('pressed in a reply: Open goes to /scripts, ⋯ has Copy only, nothing opens a tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    for (const [name, h] of hosts) {
      const openHub = vi.fn();
      const root = draw(`Run ${otherExec} now`, { ...h, openHub });
      expect(root.textContent, name).not.toContain(OTHER);
      fireEvent.click(within(root).getByRole('button', { name: /^Open the script Another computer/ }));
      expect(openHub, name).toHaveBeenCalledWith('/scripts');
      fireEvent.click(within(root).getByRole('button', { name: /^More for Another computer/ }));
      expect(screen.queryByRole('menuitem', { name: 'Run it in a new tab' }), name).toBeNull();
      expect(screen.getByRole('menuitem', { name: 'Copy address' })).toBeTruthy();
      unmount?.();
      unmount = null;
    }
    expect(open).not.toHaveBeenCalled();
  });
});
