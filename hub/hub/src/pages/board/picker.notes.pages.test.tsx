// Vitest: Add a program › Notes › Choose a page. A later page of the notebook's pages that fails (or answers without
// its list) keeps the pages already read and says so on the row that reads it again, at the same offset; a first
// answer without its list is the failed state with Try again, never "no pages".
import { answers, boardFixtureRoute, bootFixtureCore, CoreQueryProvider, fixtureWorld, reply } from '@core';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BoardComputer } from './computers';
import { PAGE_SIZE } from './notesPages';
import { Picker } from './parts/Picker';
import strings from './strings.en.json';

vi.mock('../apps/links', async (orig) => ({ ...(await orig<object>()), loadLauncher: () => new Promise<never>(() => {}) }));
afterEach(cleanup);

const S = strings as Record<string, string>;
const ID = (c: string) => c.repeat(24);
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
const pc = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
const page = (i: number) => ({ id: i.toString(36).padStart(24, '0'), type: 'page', name: 'P' + i });

function boot(nodes: (offset: number) => unknown, offsets: number[]) {
  bootFixtureCore({ rules: [
    reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/capabilities'), answers.ok({ hasNotebook: true })),
    reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/notebooks'), () => answers.ok({ notebooks: [{ id: ID('n'), name: 'Work', user: { id: ID('u'), role: 'owner' } }] })),
    reply(boardFixtureRoute('notes', 'GET', `/api/v1/notes/notebooks/${ID('n')}/nodes`), (req) => { const o = Number(req.query.offset); offsets.push(o); return nodes(o) as never; }),
  ] });
}
async function openNotebooks() {
  const user = userEvent.setup();
  render(
    <CoreQueryProvider>
      <Picker computers={[pc]} failed={false} complete onRetry={() => {}} recents={[]} known={[]} onBoard={[]} realmName="Personal" onComputers={null} onPick={() => {}} start={{ step: 'notes', computer: pc.id }} />
    </CoreQueryProvider>,
  );
  await user.click(await screen.findByRole('row', { name: new RegExp(S['picker.notes.page']!) }));
  return user;
}

async function openPages() {
  const user = await openNotebooks();
  await user.click(await screen.findByText('Work'));
  return user;
}

it.each([
  [answers.ok({ hasNotebook: false }), S['picker.noNotebooks']!, ['caps']],
  [answers.ok({ hasNotebook: true }), 'Work', ['caps', 'notebooks']],
  [answers.ok({}), 'Work', ['caps', 'notebooks']],
  [answers.refused(404, 'not_found'), 'Work', ['caps', 'notebooks']],
  [answers.refused(500, 'SERVER_ERROR'), S['picker.notebooksFailed']!, ['caps']],
] as const)('checks capabilities before listing notebooks (%#)', async (caps, expected, order) => {
  const calls: string[] = [];
  bootFixtureCore({ rules: [
    reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/capabilities'), () => { calls.push('caps'); return caps; }),
    reply(boardFixtureRoute('notes', 'GET', '/api/v1/notes/notebooks'), () => {
      calls.push('notebooks');
      return answers.ok({ notebooks: [{ id: ID('n'), name: 'Work', user: { id: ID('u') } }] });
    }),
  ] });
  await openNotebooks();
  expect(await screen.findByText(expected)).toBeInTheDocument();
  expect(calls).toEqual(order);
});

describe('Choose a page: failed reads', () => {
  it('a later page that answers without its list: the pages stay, the row says it failed, and it reads the same offset again', async () => {
    const offsets: number[] = [];
    let broken = true;
    boot((o) => (o > 0 && broken ? answers.ok({ total: 150 }) : answers.ok({ nodes: Array.from({ length: Math.min(PAGE_SIZE, 150 - o) }, (_, i) => page(o + i)), total: 150 })), offsets);
    const user = await openPages();
    await user.click(await screen.findByText(S['picker.morePages']!));
    const retry = await screen.findByText(S['picker.pagesFailed']!);
    expect(screen.getByText('P0')).toBeInTheDocument();
    expect(screen.getByText(S['picker.botsRetry']!)).toBeInTheDocument();
    broken = false;
    await user.click(retry);
    await waitFor(() => expect(screen.getByText('P149')).toBeInTheDocument());
    expect(offsets).toEqual([0, 100, 100]);
  });

  it('a first answer without its list: the failed state with Try again, never "no pages"', async () => {
    const offsets: number[] = [];
    boot(() => answers.ok({}), offsets);
    await openPages();
    expect(await screen.findByText(S['picker.pagesFailed']!)).toBeInTheDocument();
    expect(screen.queryByText(S['picker.noPages']!)).toBeNull();
  });

  it('a failed first read shows the failed state only: no "More pages" row beside it', async () => {
    const offsets: number[] = [];
    boot(() => ({ status: 502, body: {} }), offsets);
    await openPages();
    expect(await screen.findByText(S['picker.pagesFailed']!)).toBeInTheDocument();
    expect(screen.queryByText(S['picker.morePages']!)).toBeNull();
    expect(screen.queryByRole('row', { name: new RegExp(S['picker.morePages']!) })).toBeNull();
  });
});
