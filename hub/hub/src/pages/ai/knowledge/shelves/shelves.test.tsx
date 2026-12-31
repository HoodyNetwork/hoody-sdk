// The three shelves over each Knowledge screen: one tile per screen, the open one marked, and how much stands on it once read.
import { answers, bootFixtureCore, chooseComputer, containersRoute, fixtureWorld, queryClient, type FixtureRule } from '@core';
// eslint-disable-next-line no-restricted-imports -- a router harness for the view, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, type RouteComponent } from '@tanstack/react-router';
// eslint-disable-next-line no-restricted-imports -- a test harness for the view, not page code
import { QueryClientProvider } from '@tanstack/react-query';
import { reply } from '@core';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import pane from '../../parts/Pane.strings.en.json';
import { computerRealms } from '../../realmRules.testing';
import { memoryRules } from '../memory/fixtures';
import InstructionsView from '../instructions/InstructionsView';
import { instructionsRoutes } from '../instructions/routes';
import instructions from '../instructions/strings.en.json';
import SkillsView from '../skills/List';
import { skillRoutes } from '../skills/routes';

async function show(realm?: string, extra: FixtureRule[] = [], view: RouteComponent =InstructionsView) {
  bootFixtureCore({
    rules: [...extra, reply(instructionsRoutes.get, () => answers.ok({ text: 'Answer in English.', enabled: true, revision: 'r1' })), ...memoryRules()],
    ...(realm !== undefined ? { realm } : {}),
  });
  const router = createRouter({ routeTree: createRootRoute({ component: view }), history: createMemoryHistory({ initialEntries: ['/ai/knowledge/instructions'] }) });
  await act(async () => {
    render(<QueryClientProvider client={queryClient}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
}
afterEach(() => { cleanup(); queryClient.clear(); });

describe('the three shelves', () => {
  it('each leads to its screen, the open one is marked, and the drawings are silent', async () => {
    chooseComputer(fixtureWorld.computers[0]!);
    await show(fixtureWorld.realms[0]!.id);
    const nav = await screen.findByRole('list', { name: pane['knowledge.label'] });
    const tiles = within(nav).getAllByRole('link');
    expect(tiles.map((a) => a.getAttribute('href')?.replace(/^#/, ''))).toEqual(['/ai/knowledge/skills', '/ai/knowledge/instructions', '/ai/knowledge/memory']);
    expect(tiles.map((a) => a.getAttribute('aria-current'))).toEqual([null, 'page', null]);
    // The page draws its frame anew once it is read: the tile is looked up each time.
    await waitFor(() => expect(within(screen.getByRole('list', { name: pane['knowledge.label'] })).getAllByRole('link')[2]!.textContent).toMatch(/6 remembered$/), { timeout: 5000 });
    expect(within(screen.getByRole('list', { name: pane['knowledge.label'] })).queryAllByRole('img')).toHaveLength(0);
  });

  it('All realms, a computer in several realms: the shelves stand, and the page asks for one realm', async () => {
    const atlas = fixtureWorld.computers[0]!;
    chooseComputer(atlas);
    await show('all', [computerRealms(atlas.id, [fixtureWorld.realms[0]!.id, fixtureWorld.realms[1]!.id])]);
    await waitFor(() => expect(document.body.textContent).toContain(instructions['allRealms.title']));
    expect(screen.getByRole('list', { name: pane['knowledge.label'] })).toBeInTheDocument();
  });

  // The shelves read what the page reads and are mounted anew when the page changes its frame: a read that fails must settle.
  it('a computer list that fails under All realms is asked for a few times at most, not without end', async () => {
    chooseComputer(fixtureWorld.computers[0]!);
    let asked = 0;
    await show('all', [reply(containersRoute, () => { asked += 1; return answers.refused(500, 'internal_error'); })]);
    await waitFor(() => expect(document.body.textContent).toContain(instructions['allRealms.title']));
    await act(async () => { await new Promise((r) => { setTimeout(r, 400); }); });
    expect(asked).toBeLessThan(6);
    expect(document.body.textContent).toContain(instructions['allRealms.title']);
  });

  it('a list of skills that fails is asked for a few times at most on its own page', async () => {
    chooseComputer(fixtureWorld.computers[0]!);
    let asked = 0;
    await show(fixtureWorld.realms[0]!.id, [reply(skillRoutes.list, () => { asked += 1; return answers.refused(500, 'internal_error'); })], SkillsView);
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await act(async () => { await new Promise((r) => { setTimeout(r, 400); }); });
    expect(asked).toBeLessThan(6);
  });
});
