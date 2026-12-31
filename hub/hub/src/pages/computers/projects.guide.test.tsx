// Vitest: what a project is for is said to who has only the first one, under its computers. With more it is known, and left out.
import { describe, expect, it } from 'vitest';
import { fixtureWorld } from '@core';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import { plateOf } from './projects.testing';
import strings from './strings.en.json';

const HOME = fixtureWorld.projects[0]!;

describe('projects: the explanations', () => {
  it('stand under the computers of the only project', async () => {
    await renderPage(page, { path: '/computers/projects', state: 'projectOne' });
    const plate = await plateOf(HOME.name);
    const guide = await screen.findByRole('group', { name: strings['proj.guide'] }, { timeout: 8000 });
    expect(within(guide).getByText(strings['proj.shareBody'])).toBeInTheDocument();
    expect(plate.compareDocumentPosition(guide) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }, 40000);

  it('are left out where there is more than one project', async () => {
    await renderPage(page, { path: '/computers/projects' });
    await plateOf(HOME.name);
    expect(screen.queryByRole('group', { name: strings['proj.guide'] })).toBeNull();
  }, 40000);
});
