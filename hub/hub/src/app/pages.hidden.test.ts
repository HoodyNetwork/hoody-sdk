// A person's web load (no hub:dev --page, no ?preview=1) serves released pages only: a page with status 'hidden' or
// 'preview' is left out of the router, so the sidebar, the palette and Jump to (CommandPalette keeps deep entries of
// served pages only) never name it. hub:dev --page <id> and the whole-hub e2e ('*') serve it. Email and Domains are
// released pages (status 'ready'): served to everyone, with or without ?preview=1. Which pages are unreleased changes
// over time (there may be none), so the rule is also proved on two stand-ins of a real manifest: one in preview, one
// hidden.
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { discoverPages, visiblePages } from './pages';

const all = discoverPages().pages;
const unreleased = all.filter((p) => p.status !== 'ready').map((p) => p.id);
const ids = (o: Parameters<typeof visiblePages>[1], pages: readonly PageManifest[] = all) => visiblePages(pages, o).map((p) => p.id);
// The Email manifest under another id and path, once in preview and once hidden.
const standIn = (id: string, status: PageManifest['status']): PageManifest => ({ ...all.find((p) => p.id === 'mail')!, id, path: `/${id}`, status });
const withStandIns = [...all, standIn('standin-preview', 'preview'), standIn('standin-hidden', 'hidden')];

describe('released pages', () => {
  it('Email and Domains are released: their status is exactly ready', () => {
    for (const id of ['mail', 'domains']) {
      expect(all.find((p) => p.id === id)?.status, id).toBe('ready');
      expect(unreleased, id).not.toContain(id);
    }
  });

  it('a person\'s load serves Email and Domains, with or without ?preview=1', () => {
    for (const preview of [false, true]) expect(ids({ preview, only: '', fixtures: false })).toEqual(expect.arrayContaining(['mail', 'domains']));
  });
});

describe('unreleased pages', () => {
  it('a person\'s load serves none of them', () => {
    const served = ids({ preview: false, only: '', fixtures: false });
    expect(served).toEqual(all.filter((p) => p.status === 'ready').map((p) => p.id));
    for (const id of unreleased) expect(served).not.toContain(id);
    // Named, so the rule holds even while no real page is in preview or hidden.
    const withThem = ids({ preview: false, only: '', fixtures: false }, withStandIns);
    expect(withThem).not.toContain('standin-preview');
    expect(withThem).not.toContain('standin-hidden');
  });

  it('?preview=1 adds preview pages only, never a hidden one', () => {
    const served = ids({ preview: true, only: '', fixtures: false });
    for (const p of all.filter((x) => x.status === 'hidden')) expect(served).not.toContain(p.id);
    for (const p of all.filter((x) => x.status === 'preview')) expect(served).toContain(p.id);
    // Named, so the rule holds even while no real page is in preview or hidden.
    const withThem = ids({ preview: true, only: '', fixtures: false }, withStandIns);
    expect(withThem).toContain('standin-preview');
    expect(withThem).not.toContain('standin-hidden');
  });

  it('a development load of one page, or the whole-hub e2e, serves it', () => {
    expect(ids({ preview: false, only: 'mail', fixtures: false })).toContain('mail');
    expect(ids({ preview: false, only: 'standin-hidden', fixtures: false }, withStandIns)).toContain('standin-hidden');
    expect(ids({ preview: false, only: '*', fixtures: false })).toEqual(expect.arrayContaining(unreleased));
    expect(ids({ preview: false, only: '*', fixtures: false }, withStandIns)).toEqual(expect.arrayContaining(['standin-preview', 'standin-hidden']));
  });
});
