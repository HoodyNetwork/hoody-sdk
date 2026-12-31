// Vitest: Plans & billing is the one commerce entry of the menu. The machines, what an opened one says and the failed and
// empty states are in lineup/rent-list.test.tsx, a suspended account in suspension.test.tsx, the orders in
// parts/orders/orders.window.test.tsx.
import { describe, expect, it } from 'vitest';
import page from '../page';

const manifests = import.meta.glob<{ default: { path: string; nav?: unknown } }>('../../*/page.ts', { eager: true });

describe('one commerce entry', () => {
  it('Plans & billing is the only manifest with a nav entry for /billing or /market', () => {
    const navs = Object.values(manifests).filter((m) => (m.default.path === '/billing' || m.default.path === '/market') && m.default.nav);
    expect(navs.map((m) => m.default.path)).toEqual(['/billing']);
    expect(page.nav).toMatchObject({ group: 'account', order: 10, icon: 'hoody-marketplace' });
  });
});
