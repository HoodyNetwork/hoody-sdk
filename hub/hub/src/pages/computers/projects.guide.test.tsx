// Vitest: the explanations over the projects list stand on a card (the kit's CutFrame): a look may draw a picture behind
// the page, and on that stand only the page's head and headings (kit/page.ts `wallpaper`).
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

describe('projects: the explanations', () => {
  it('stand on a card of their own, above the list', async () => {
    await renderPage(page, { path: '/computers/projects' });
    const guide = await screen.findByRole('group', { name: strings['proj.guide'] }, { timeout: 8000 });
    // The frame's inner box carries the ground, the same one as a project card's (projects.module.css .face).
    const ground = guide.closest('[class*="face"]') as HTMLElement | null;
    expect(ground?.parentElement?.className).toMatch(/frame/);
    expect(within(ground!).getByText(strings['proj.shareBody'])).toBeInTheDocument();
    const project = await screen.findByText(fixtureWorld.projects[0]!.name, { selector: 'strong' }, { timeout: 8000 });
    expect(ground!.contains(project)).toBe(false);
    expect(ground!.compareDocumentPosition(project) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
