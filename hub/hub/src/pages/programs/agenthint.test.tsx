// "Use with your agent": the programs header offers it on the list, the Apps tab, with no computer shown
// and on a stopped or paused computer.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import page from './page';
import strings from './strings.en.json';

const HINT = 'Use with your agent';

describe('programs: agent hint', () => {
  it('the running list and the Apps tab offer it', async () => {
    const r = await renderPage(page);
    await screen.findByText(/\d+ programs on/);
    expect(screen.getByRole('button', { name: HINT })).toBeInTheDocument();
    r.unmount();
    await renderPage(page, { path: '/programs?tab=apps' });
    expect(await screen.findByRole('button', { name: HINT }, { timeout: 8000 })).toBeInTheDocument();
  });

  it('no computer shown keeps it', async () => {
    await renderPage(page, { computer: false });
    await screen.findByText(strings['st.title.noComputer']);
    expect(screen.getByRole('button', { name: HINT })).toBeInTheDocument();
  });

  it.each([['stopped', 'cedar', strings['st.title.stopped']], ['paused', 'fjord', 'fjord is paused']])('a %s computer keeps it', async (status, name, title) => {
    await renderPage(page);
    const c = fixtureWorld.computers.find((x) => x.name === name);
    if (c?.status !== status) throw new Error(`no ${status} ${name}`);
    act(() => {
      chooseComputer({ id: c.id, project_id: c.project_id, status: c.status });
    });
    await screen.findByText(title);
    expect(screen.getByRole('button', { name: HINT })).toBeInTheDocument();
  });
});
