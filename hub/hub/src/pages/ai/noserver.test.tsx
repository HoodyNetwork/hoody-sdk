// The AI tabs of an account with no computer at all, waiting for a free server (an invite code would help). Agents drew
// loading bars without end here: with no computer its list read is switched off and never answers. Connections told a
// person with no computer to pick one. Each tab says once what is missing, under its own title, with one way to a server.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { answers, buyerFixtures, setupFixtures } from '@core';
import availability from '@kit/states/strings.en.json';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import page from './page';
import strings from './strings.en.json';
import agents from './agents/strings.en.json';
import loops from './auto/loops/List.strings.en.json';
import todos from './auto/todos/List.strings.en.json';
import todosPitch from './auto/todos/pitch.strings.en.json';
import workflows from './auto/workflows/strings.en.json';
import accounts from './settings/connections/strings.en.json';
import mcp from './settings/connections/Mcp.strings.en.json';

const SLOW = { timeout: 20000 };
beforeAll(async () => {
  await Promise.all([import('./view'), import('./tab'), import('./agents/AgentsView'), import('./auto/todos/List'), import('./auto/loops/List'), import('./auto/workflows/List')]);
}, 120_000);

describe('AI tabs of an account with no computer', () => {
  it.each([
    ['/ai/agents', agents.title],
    ['/ai/auto/loops', loops.title],
    ['/ai/auto/workflows', workflows['wf.title']],
    ['/ai/connections', strings['connections.title']],
  ])('%s: the way to a server, and nothing that loads without end', async (path, title) => {
    await renderPage(page, {
      path, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] }, rules: buyerFixtures('eligible'),
    });
    const get = await screen.findAllByRole('link', { name: availability['availability.get'] }, SLOW);
    expect(get).toHaveLength(1);
    expect(get[0]!.getAttribute('href')).toContain('billing?view=plans');
    expect(screen.getAllByText(availability['availability.title'])).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: title }).length).toBeGreaterThan(0);
    await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull(), SLOW);
    // Nobody is told to pick a computer that does not exist.
    expect(screen.queryByText(accounts.noComputer)).toBeNull();
    expect(screen.queryByText(mcp.noComputer)).toBeNull();
  }, 60_000);

  it('/ai/auto/todos: what To-dos does with an example, and one way to the plans', async () => {
    await renderPage(page, {
      path: '/ai/auto/todos', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] }, rules: buyerFixtures('eligible'),
    });
    const plans = await screen.findAllByRole('link', { name: pitch.plans }, SLOW);
    expect(plans.map((a) => a.getAttribute('href'))).toEqual(['#/plans']);
    expect(screen.getAllByRole('heading', { name: todosPitch.title })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { name: todos.title }).length).toBeGreaterThan(0);
    // The page's own line that a computer is missing does not stand beside it.
    expect(screen.queryByText(availability['availability.title'])).toBeNull();
    await waitFor(() => expect(document.querySelector('[data-skeleton]')).toBeNull(), SLOW);
  }, 60_000);

  it.each([
    ['must do the short check', setupFixtures('checkRequired', { full: true }), pitch.check],
    ['can claim its free server', setupFixtures('held', { full: true, claim: true }), pitch.claim],
    ['lost its server at the end of the term', setupFixtures('expired', { full: true }), availability['availability.servers']],
  ])('/ai/auto/todos of an account that %s: the same page, with its own next step beside the plans', async (_, setup, next) => {
    await renderPage(page, {
      path: '/ai/auto/todos', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] }, rules: [...setup, ...buyerFixtures('eligible')],
    });
    expect(await screen.findAllByRole('heading', { name: todosPitch.title }, SLOW)).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: next })).toHaveLength(1);
    expect(screen.getAllByRole('link', { name: pitch.plans })).toHaveLength(1);
    // The check and the claim stand on top of the plans; a server that ended is said.
    if (next === availability['availability.servers']) expect(screen.getByText(pitch.ended)).toBeInTheDocument();
    else expect(screen.getByRole('link', { name: next })).toHaveAttribute('href', '#/plans?setup=1');
    // The old block, which sent the person to another page to read on, is gone.
    expect(screen.queryByText(availability['availability.home'])).toBeNull();
  }, 60_000);

  it('/ai/auto/todos while the account\'s state is still read: neither the offer nor the line that a computer is missing', async () => {
    await renderPage(page, {
      path: '/ai/auto/todos', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] },
      rules: buyerFixtures('eligible').map((rule) => ({ ...rule, answer: answers.lost(60_000) })),
    });
    await screen.findAllByRole('heading', { name: todos.title }, SLOW);
    await waitFor(() => expect(document.querySelector('[data-skeleton]')).not.toBeNull(), SLOW);
    expect(screen.queryByRole('link', { name: pitch.plans })).toBeNull();
    expect(screen.queryByText(availability['availability.title'])).toBeNull();
  }, 60_000);

  it('/ai/auto/todos of an account whose reserved server is on its way: no plans are offered as if it had none', async () => {
    await renderPage(page, {
      path: '/ai/auto/todos', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] }, rules: [...setupFixtures('paidReserved', { full: true }), ...buyerFixtures('eligible')],
    });
    await screen.findByText(availability['availability.paidReserved'], undefined, SLOW);
    expect(screen.queryByRole('link', { name: pitch.plans })).toBeNull();
  }, 60_000);

  it.each([
    ['still read', { computersRead: 'loading' as const }, true],
    ['not read', { computersRead: 'unknown' as const }, true],
    ['there, none chosen yet', { computers: [{ id: 'c1', name: 'alpha' }] }, true],
    ['read, and none', {}, false],
  ])('a link to New TODO with no computer chosen, the list of computers %s: it waits for one that may come', async (_, list, waits) => {
    const { router } = await renderPage(page, {
      path: '/ai/auto/todos?new=1', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [], ...list }, rules: buyerFixtures('eligible'),
    });
    await screen.findAllByRole('heading', { name: todos.title }, SLOW);
    const asks = () => router.history.location.href.includes('new=');
    if (!waits) { await waitFor(() => expect(asks()).toBe(false), SLOW); return; }
    // Long enough for the page to have taken the link away.
    await new Promise((r) => { setTimeout(r, 500); });
    expect(asks()).toBe(true);
  }, 60_000);
});
