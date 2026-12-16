// A person's web load (no hub:dev --page, no ?preview=1) serves released pages only: a page with status 'hidden' or
// 'preview' is left out of the router, so the sidebar, the palette and Jump to (CommandPalette keeps deep entries of
// served pages only) never name it. hub:dev --page <id> and the whole-hub e2e ('*') serve it. Email is a preview page:
// served only with ?preview=1, so it can be tried in production while it stays hidden from everyone else.
import { describe, expect, it } from 'vitest';
import { discoverPages, visiblePages } from './pages';

const all = discoverPages().pages;
const unreleased = all.filter((p) => p.status !== 'ready').map((p) => p.id);
const ids = (o: Parameters<typeof visiblePages>[1]) => visiblePages(all, o).map((p) => p.id);

describe('unreleased pages', () => {
  it('Email is one of them, and its status is exactly preview until its release step', () => {
    expect(unreleased).toContain('mail');
    expect(all.find((p) => p.id === 'mail')?.status).toBe('preview');
  });

  it('a person\'s load serves none of them', () => {
    const served = ids({ preview: false, only: '', fixtures: false });
    expect(served).toEqual(all.filter((p) => p.status === 'ready').map((p) => p.id));
    for (const id of unreleased) expect(served).not.toContain(id);
  });

  it('?preview=1 adds preview pages only, never a hidden one', () => {
    const served = ids({ preview: true, only: '', fixtures: false });
    for (const p of all.filter((x) => x.status === 'hidden')) expect(served).not.toContain(p.id);
    for (const p of all.filter((x) => x.status === 'preview')) expect(served).toContain(p.id);
    // Named, so a change of Email's status away from 'preview' fails here and not only in the loops above.
    expect(served).toContain('mail');
  });

  it('a development load of one page, or the whole-hub e2e, serves it', () => {
    expect(ids({ preview: false, only: 'mail', fixtures: false })).toContain('mail');
    expect(ids({ preview: false, only: '*', fixtures: false })).toEqual(expect.arrayContaining(unreleased));
  });
});
