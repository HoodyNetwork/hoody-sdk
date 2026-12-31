// Vitest: by project, a project's name and its "..." stand together in front of its computers, once.
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import { menuButtonOf, plateOf } from './projects.testing';

const HOME = fixtureWorld.projects[0]!;

describe('projects: the head of a project', () => {
  it("holds the project's name and its menu, in front of its computers", async () => {
    await renderPage(page, { path: '/computers/projects' });
    const head = await plateOf(HOME.name);
    const name = within(head).getByRole('heading', { name: HOME.name });
    const menu = menuButtonOf(head, HOME.name);
    expect(name.compareDocumentPosition(menu) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getAllByRole('button', { name: menu.getAttribute('aria-label')! })).toHaveLength(1);
  }, 40000);
});
