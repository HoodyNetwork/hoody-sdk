// Every page in the navigation (sidebar, palette, phone bottom bar) shows its Hoody brand icon or the kit's own page mark.
// The page manifests are read as text: the shell never imports a page module.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BOTTOM_TABS } from './BottomNav';

const PAGES = path.resolve(__dirname, '../pages');
// /apps has no nav entry (it only redirects to Programs > Apps), and /market none (it
// redirects to Plans & billing), so neither is listed.
const NAV_ICON: Record<string, string> = {
  // The first page is the overview of AI & Bots (its id is still 'home'): the Bots' own icon.
  home: 'hoody-bots',
  computers: 'hoody-virtual-server',
  bots: 'hoody-bots',
  board: 'hoody-canvas',
  ai: 'hoody-ai',
  keys: 'hoody-private-key',
  programs: 'hoody-services',
  vms: 'hoody-kit',
  schedules: 'hoody-cron',
  notes: 'hoody-notes',
  scripts: 'hoody-code',
  logs: 'hoody-logs',
  tunnels: 'hoody-network',
  api: 'hoody-api',
  account: 'hoody-account',
  // The Market moved into Plans & billing as its Bare metal view; billing took the market's icon
  // and nav slot, and /market only redirects (no nav entry).
  billing: 'hoody-marketplace',
  notifications: 'hoody-notifications',
  guide: 'hoody-docs',
  // The program's own official mark.
  files: 'page-files',
  // The brand set has none for these: the kit's own solid page marks on the same 16 grid, so the menu is one hand.
  feed: 'page-feed',
  mail: 'page-mail',
  domains: 'page-domains',
  vault: 'page-vault',
  referrals: 'page-referrals',
  support: 'page-support',
};
const navIcon = (id: string) => {
  const src = readFileSync(path.join(PAGES, id, 'page.ts'), 'utf8');
  return /nav:\s*\{[^}]*\bicon:\s*['"]([\w-]+)['"]/.exec(src)?.[1];
};

describe('navigation icons', () => {
  it.each(Object.entries(NAV_ICON))('the %s page shows %s', (id, icon) => {
    expect(navIcon(id)).toBe(icon);
  });

  it('no two pages in the navigation share an icon, except the overview of AI & Bots and the Bots', () => {
    const icons = readdirSync(PAGES).flatMap((id) => (existsSync(path.join(PAGES, id, 'page.ts')) ? [navIcon(id)] : [])).filter((icon) => icon !== undefined);
    expect(icons.length).toBeGreaterThan(Object.keys(NAV_ICON).length);
    expect(icons.filter((icon, i) => icons.indexOf(icon) !== i)).toEqual(['hoody-bots']);
  });

  it('the phone bottom bar uses the same icons as the pages it opens', () => {
    for (const tab of BOTTOM_TABS) expect(tab.icon).toBe(NAV_ICON[tab.id]);
  });
});
