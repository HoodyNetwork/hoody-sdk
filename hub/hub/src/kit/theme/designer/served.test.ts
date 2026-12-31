import { afterEach, describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { blockIds, CURRENT } from '../v3/catalogue';
import { buildFull } from '../v3/documents';
import { conform } from '../v3/read';
import { inputOf } from './ServedSync';
import { MOVED } from '../../../shell/navDoc';
import { destinationOf, readServedInput, resetServedInput, servedFor, servedNow, setServedInput, UNKNOWN_INPUT, widgetPageOf, type ServedInput } from './served';

// The Hub's own page manifests, found as app/pages.ts finds them (the demo page is a dev fixture).
const found = import.meta.glob<{ default: PageManifest }>(['../../../pages/*/page.ts', '!../../../pages/demo/page.ts'], { eager: true });
const MANIFESTS = new Map(Object.values(found).map((m) => [m.default.id, m.default]));
const ALL_PAGES = [...CURRENT.pageIds];
const without = (...ids: string[]): ServedInput => ({ pages: ALL_PAGES.filter((p) => !ids.includes(p)), hiddenCommands: {} });
const codes = (notes: { code: string }[]): string[] => [...new Set(notes.map((n) => n.code))].sort();

afterEach(() => resetServedInput());

describe('mapping coverage: every catalogue id has its Hub place', () => {
  it('every catalogue page is a Hub page manifest', () => {
    for (const p of CURRENT.pageIds) expect(MANIFESTS.has(p), p).toBe(true);
  });
  it('every destination maps: a left-menu entry to a page with `nav`, a command to that page’s manifest command', () => {
    let navs = 0;
    let commands = 0;
    for (const id of CURRENT.destinationIds) {
      // A place that became a page of its own is found there (shell/navDoc.ts).
      const at = destinationOf(MOVED[id] ?? id, { ...CURRENT, pageIds: [...CURRENT.pageIds, 'plans'] });
      expect(at, id).not.toBeNull();
      const m = MANIFESTS.get(at!.page);
      expect(m, id).toBeDefined();
      if (at!.command === null) {
        navs++;
        expect(m!.nav, id).toBeDefined();
      } else {
        commands++;
        expect((m!.commands ?? []).map((c) => c.id), id).toContain(at!.command);
      }
    }
    expect([navs, commands]).toEqual([25, 44]);
  });
  it('every block’s page is a catalogue page; every Home widget block names a page that contributes that widget', () => {
    let widgets = 0;
    for (const id of blockIds(CURRENT)) {
      const page = id.slice(0, id.indexOf('.'));
      expect(CURRENT.pageIds, id).toContain(page);
      const from = widgetPageOf(id);
      if (id.startsWith('home.w-')) {
        widgets++;
        expect(from, id).not.toBeNull();
        const widget = id.slice(`home.w-${from}-`.length);
        expect((MANIFESTS.get(from!)!.widgets ?? []).map((w) => w.id), id).toContain(widget);
      } else expect(from, id).toBeNull();
    }
    expect(widgets).toBe(5);
  });
  it('an id naming no catalogue page has no place', () => {
    for (const id of ['nowhere', 'nowhere.open', '.x', 'mail.']) expect(destinationOf(id)).toBeNull();
    expect(widgetPageOf('home.w-nowhere-x')).toBeNull();
  });
});

describe('servedFor', () => {
  it('unknown input: everything served (conform notes are notes; a false note is the worse error)', () => {
    const s = servedFor(UNKNOWN_INPUT);
    expect(s.pages.size).toBe(CURRENT.pageIds.length);
    expect(s.destinations.size).toBe(CURRENT.destinationIds.length);
    expect(s.blocks).toEqual(blockIds(CURRENT));
  });
  it('a load serving every page, with no reader hiding anything: everything served', () => {
    expect(servedFor({ pages: ALL_PAGES, hiddenCommands: {} })).toEqual(servedFor(UNKNOWN_INPUT));
  });
  it('a page this load does not serve takes its menu entry, its commands and the Home widget it contributes', () => {
    const s = servedFor(without('mail'));
    expect(s.pages.has('mail')).toBe(false);
    expect(s.destinations.has('mail')).toBe(false);
    expect([...s.destinations].filter((d) => d.startsWith('mail.'))).toEqual([]);
    expect(s.blocks.has('home.w-mail-mail')).toBe(false);
    expect(s.blocks.has('home.w-bots-bots')).toBe(true);
    expect(s.destinations.has('bots')).toBe(true);
  });
  it('a block on an unserved page is unserved', () => {
    const s = servedFor(without('programs'));
    const programs = [...blockIds(CURRENT)].filter((b) => b.startsWith('programs.'));
    expect(programs.length).toBeGreaterThan(0);
    for (const b of programs) expect(s.blocks.has(b), b).toBe(false);
    expect(s.blocks.has('home.header')).toBe(true);
  });
  it('Email not offered to the account (its reader leaves every command but Open): the commands go, the page stays', () => {
    const s = servedFor({ pages: ALL_PAGES, hiddenCommands: { mail: ['compose', 'newMailbox', 'addresses', 'throwaway', 'domains', 'forwarding', 'usage', 'senders', 'hooks'] } });
    expect(s.pages.has('mail')).toBe(true);
    expect(s.destinations.has('mail')).toBe(true);
    expect([...s.destinations].filter((d) => d.startsWith('mail.'))).toEqual([]);
  });
  it('a realm-limited key: Email forwarding and webhooks go, the rest of Email stays', () => {
    const s = servedFor({ pages: ALL_PAGES, hiddenCommands: { mail: ['forwarding', 'hooks'] } });
    expect(s.destinations.has('mail.forwarding')).toBe(false);
    expect(s.destinations.has('mail.hooks')).toBe(false);
    expect(s.destinations.has('mail.compose')).toBe(true);
  });
  it('a suspended account: password and two-step go, sessions stays', () => {
    const s = servedFor({ pages: ALL_PAGES, hiddenCommands: { account: ['password', 'twofa'] } });
    expect(['account.password', 'account.twofa', 'account.sessions'].map((d) => s.destinations.has(d))).toEqual([false, false, true]);
  });
  it('a reader that has not answered (null) hides nothing', () => {
    expect(servedFor({ pages: ALL_PAGES, hiddenCommands: { mail: null, account: null } })).toEqual(servedFor(UNKNOWN_INPUT));
  });
  it('a hidden command on a page the load does not serve changes nothing more', () => {
    const a = servedFor(without('mail'));
    const b = servedFor({ ...without('mail'), hiddenCommands: { mail: ['compose'] } });
    expect(b).toEqual(a);
  });
});

describe('fed into v3’s conform on FULL', () => {
  it('a full account: no notes', () => {
    expect(conform(buildFull(), servedFor(UNKNOWN_INPUT))).toEqual([]);
    expect(conform(buildFull(), servedFor({ pages: ALL_PAGES, hiddenCommands: {} }))).toEqual([]);
  });
  it('a limited account: unserved entries, pages and blocks are noted', () => {
    const limited = servedFor({ ...without('mail', 'programs', 'computers'), hiddenCommands: {} });
    const notes = conform(buildFull(), limited);
    expect(codes(notes)).toEqual(expect.arrayContaining(['unserved-entry', 'unserved-page', 'unserved-block']));
    expect(notes.some((n) => n.code === 'unserved-page' && n.path === '/layout/pages/programs')).toBe(true);
    expect(notes.some((n) => n.code === 'unserved-page' && n.path === '/layout/pages/computers')).toBe(true);
  });
});

describe('the store and the shell sync’s input', () => {
  it('unknown until the sync writes; reset goes back to unknown', () => {
    expect(readServedInput()).toEqual(UNKNOWN_INPUT);
    const input = without('mail');
    setServedInput(input);
    expect(readServedInput()).toEqual(input);
    expect(servedNow().pages.has('mail')).toBe(false);
    resetServedInput();
    expect(servedNow().pages.has('mail')).toBe(true);
  });
  it('inputOf: page ids from the manifests (null: not known), each reader’s commands (null or none: nothing)', () => {
    expect(inputOf(null, {})).toEqual(UNKNOWN_INPUT);
    expect(inputOf([{ id: 'home' }, { id: 'mail' }], { mail: { hide: ['/domains'], commands: ['domains'] }, account: null, files: { hide: [] } })).toEqual({
      pages: ['home', 'mail'],
      hiddenCommands: { mail: ['domains'], account: null, files: null },
    });
  });
});
