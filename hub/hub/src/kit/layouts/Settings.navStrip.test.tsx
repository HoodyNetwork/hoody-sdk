// SettingsPage nav="strip": a settings page beside another page's own rail lists its sections in the sticky strip at
// every width (the phone's strip), not a third column of navigation. The default stays the rail. jsdom has no layout:
// the class choice is checked here, and the strip's rules are pinned to the phone strip's, declaration by declaration.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { SettingsPage, type SettingsSection } from './Layouts';
import s from './Layouts.module.css';

afterEach(cleanup);

const sections: SettingsSection[] = [
  { id: 'name', title: 'Name', content: <p>n</p> },
  { id: 'reply', title: 'Auto-reply', content: <p>r</p> },
];

async function open(nav?: 'rail' | 'strip') {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <div id="hub-main"><SettingsPage header={{ title: 'Mailbox' }} sections={sections} nav={nav} /></div> }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  return screen.getByRole('navigation', { name: /sections/i }).parentElement!;
}

const css = readFileSync(join(import.meta.dirname, 'Layouts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const decls = (body: string) => body.split(';').map((d) => d.trim()).filter(Boolean).sort();
const top = (sel: string) => new RegExp(`(?:^|\\n)${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(css)?.[1] ?? '';
const phone = /@container content \(width < 840px\)\s*\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
const inPhone = (sel: string) => new RegExp(`\\n\\s*${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`).exec(phone)?.[1] ?? '';

describe('SettingsPage nav', () => {
  it('the default is the rail', async () => {
    const grid = await open();
    expect(grid.className).toContain(s.withRail);
    expect(grid.className).not.toContain(s.navStrip);
  });

  it('nav="strip" draws the strip grid, without the rail column', async () => {
    const grid = await open('strip');
    expect(grid.className).toContain(s.navStrip);
    expect(grid.className).not.toContain(s.withRail);
  });

  it("the strip's look is the phone strip's, and it takes the whole row", () => {
    const strip = decls(top('.navStrip .settingsNav'));
    expect(strip).toContain('grid-column: 1 / -1');
    expect(strip.filter((d) => d !== 'grid-column: 1 / -1')).toEqual(decls(inPhone('.settingsNav')));
    expect(decls(top('.navStrip .settingsNavList'))).toEqual(decls(inPhone('.settingsNavList')));
    expect(decls(top('.navStrip .settingsNavList::-webkit-scrollbar'))).toEqual(decls(inPhone('.settingsNavList::-webkit-scrollbar')));
  });

  it('the strip spans the whole page width; everything under it keeps the form width', () => {
    expect(decls(top('.navStrip:not(.withSummary)'))).toContain('grid-template-columns: minmax(0, 1fr)');
    expect(decls(top('.navStrip:not(.withSummary) > :not(.settingsNav)'))).toContain('max-inline-size: var(--form-max)');
  });
});
