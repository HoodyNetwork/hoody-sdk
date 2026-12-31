// API sits right after Keys; Help holds Guide and Support. The page
// manifests are read as text: the shell never imports a page module.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PageManifest } from '@kit/page';
import { ALL_TOOLS, AREAS, TOUR } from './areas';
import { classicEntries, NAV_PLACE } from './nav';

const placed = (group: string) =>
  Object.entries(NAV_PLACE)
    .filter(([, p]) => p.group === group)
    .sort(([a, x], [b, y]) => x.order - y.order || a.localeCompare(b))
    .map(([id]) => id);

describe('nav order', () => {
  it('API is right after Keys', () => {
    const account = placed('account');
    expect(account.indexOf('api')).toBe(account.indexOf('keys') + 1);
  });

  it('Help is Guide, the first steps and Support, and the list of all pages; in the menu with one column the foot has Billing above them', () => {
    const help = AREAS.flatMap((area) => area.groups.filter((g) => g.title === 'help').map((g) => [area.id, g.ids]));
    expect(help).toEqual([['account', ['guide', TOUR, 'support', ALL_TOOLS]]]);
    expect(placed('help')).toEqual(['billing', 'guide', 'support']);
  });

  it("the API page's own manifest says the same place", () => {
    const text = readFileSync(path.resolve(__dirname, '../pages/api/page.ts'), 'utf8');
    expect(text).toMatch(/nav: \{ group: 'account', order: 35,/);
    // The order of the menus that keep the manifests' numbers. The page's own numbers here are others, so the table decides.
    const api = { id: 'api', nav: { group: 'main', order: 0 } } as unknown as PageManifest;
    expect(classicEntries([api])).toEqual([{ page: api, group: 'account', order: 35 }]);
    // The Hub's own menu counts its rows itself: the same group, the third row.
    expect(NAV_PLACE.api).toEqual({ group: 'account', order: 30 });
  });
});
