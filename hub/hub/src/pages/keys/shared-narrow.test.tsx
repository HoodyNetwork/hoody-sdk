// Keys > Shared access on a phone: at 340 px the table switches to the two-line list with the row's ⋯ menu on line 1,
// recipient or Access link as primary, and Ends labelled on line 2. jsdom has no layout, so the table's measured
// width is given here.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, waitFor } from '@app/testing';
import { shares } from './fixtures';
import page from './page';
import strings from './strings.en.json';

let measured = 0;
const atWidth = (width: number) =>
  class {
    constructor(private cb: (e: { contentRect: { width: number } }[]) => void) {}
    observe() {
      measured += 1;
      this.cb([{ contentRect: { width } }]);
    }
    unobserve() {}
    disconnect() {}
  };

describe('keys: Shared access keeps row actions on a narrow screen', () => {
  afterEach(() => vi.unstubAllGlobals());
  beforeEach(() => {
    measured = 0;
  });
  // The first render has no width yet (all columns); what counts is the rows once the table has been measured.
  const menusOnceMeasured = async () => {
    await screen.findAllByRole('button', { name: /^More for the / }, { timeout: 10000 }).catch(() => []);
    await waitFor(() => expect(measured).toBeGreaterThan(0));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    return screen.queryAllByRole('button', { name: /^More for the / });
  };

  describe('at a phone width (about 340 px of table)', () => {
    beforeEach(() => vi.stubGlobal('ResizeObserver', atWidth(340)));
    it('every share row still offers its ⋯ menu', async () => {
      await renderPage(page, { state: 'shared', path: '/keys/shared' });
      expect(await menusOnceMeasured()).toHaveLength(shares.length);
    }, 30000);
  });

  describe('at a desktop width', () => {
    beforeEach(() => vi.stubGlobal('ResizeObserver', atWidth(1200)));
    it('the table keeps its Actions column', async () => {
      await renderPage(page, { state: 'shared', path: '/keys/shared' });
      expect(await menusOnceMeasured()).toHaveLength(shares.length);
      expect(screen.getByRole('columnheader', { name: new RegExp(strings['share.colAction']) })).toBeInTheDocument();
    }, 30000);
  });

  describe('at a middle width across all realms', () => {
    beforeEach(() => vi.stubGlobal('ResizeObserver', atWidth(700)));
    // Shared with, Ends and Actions stay visible at 700 px.
    it('Shared with, Ends and Actions stay', async () => {
      await renderPage(page, { state: 'shared', realm: 'all', path: '/keys/shared' });
      expect(await menusOnceMeasured()).toHaveLength(shares.length);
      expect(screen.getByRole('columnheader', { name: new RegExp(strings['share.colMade']) })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: new RegExp(strings['share.colEnds']) })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: new RegExp(strings['share.colAction']) })).toBeInTheDocument();
      expect(screen.queryByRole('columnheader', { name: new RegExp(strings['share.colCan']) })).toBeNull();
    }, 30000);
  });

  describe('at a phone width across all realms', () => {
    beforeEach(() => vi.stubGlobal('ResizeObserver', atWidth(340)));
    it('line 1 shows the share label beside the ⋯ menu, and line 2 includes the realm and labelled end date', async () => {
      await renderPage(page, { state: 'shared', realm: 'all', path: '/keys/shared' });
      const menus = await menusOnceMeasured();
      expect(menus).toHaveLength(shares.length);
      for (const menu of menus) {
        // The menu stands beside the two lines, in the same row.
        const row = menu.closest('[data-row-id]')!;
        expect(row.querySelector('.listLine1 .listPrimary')?.textContent).toBe(strings['share.linkRow']);
        const items = Array.from(row.querySelectorAll('.listMeta > .listItem'));
        expect(items.some((i) => i.textContent?.includes('Personal'))).toBe(true);
        const ends = items.find((i) => i.querySelector('.listLabel')?.textContent === strings['share.colEnds']);
        expect(ends).toBeDefined();
        const id = menu.closest('[data-row-id]')?.getAttribute('data-row-id');
        const share = shares.find((r) => String(r.id) === id);
        expect(share?.expires_at).toBeTruthy();
        expect(ends?.querySelector('time')?.getAttribute('datetime')).toBe(share?.expires_at);
      }
    }, 30000);

    it('a share made for someone names them as line 1 primary', async () => {
      await renderPage(page, { state: 'sharedNamed', realm: 'all', path: '/keys/shared' });
      await menusOnceMeasured();
      const primaries = Array.from(document.querySelectorAll('.listLine1 .listPrimary')).map((e) => e.textContent);
      expect(primaries).toContain('Alex');
    }, 30000);

    it('in one realm, line 2 labels the end date ("Ends" before the time)', async () => {
      await renderPage(page, { state: 'shared', path: '/keys/shared' });
      const menus = await menusOnceMeasured();
      expect(menus.length).toBeGreaterThan(0);
      for (const menu of menus) {
        const items = Array.from(menu.closest('[data-row-id]')?.querySelectorAll('.listMeta > .listItem') ?? []);
        const ends = items.find((i) => i.querySelector('.listLabel')?.textContent === strings['share.colEnds']);
        expect(ends).toBeDefined();
        const id = menu.closest('[data-row-id]')?.getAttribute('data-row-id');
        const share = shares.find((r) => String(r.id) === id);
        expect(share?.expires_at).toBeTruthy();
        expect(ends?.querySelector('time')?.getAttribute('datetime')).toBe(share?.expires_at);
      }
    }, 30000);
  });
});

// Row notes wrap cleanly inside the two-line list without pushing controls out of sight.
describe('keys: kit RowNote wraps cleanly', () => {
  it('RowNote wraps inside cells', () => {
    const read = (...p: string[]) => readFileSync(join(import.meta.dirname, ...p), 'utf8');
    const rule = (css: string, sel: string) => new RegExp(`(?:^|\\n)\\.${sel}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    expect(rule(read('..', '..', 'kit', 'data', 'Display.module.css'), 'rowNote')).toMatch(/white-space:\s*normal[^}]*overflow-wrap:\s*anywhere/);
  });
});
