// "Use with your agent": the programs header offers it on the list, with no computer shown
// and on a stopped or paused computer.
import { describe, expect, it } from 'vitest';
import { act, renderPage, screen } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import page from './page';
import strings from './strings.en.json';

const HINT = 'Use with your agent';

describe('programs: agent hint', () => {
  it('the list offers it', async () => {
    await renderPage(page);
    await screen.findByRole('searchbox', { name: 'Search' }, { timeout: 8000 });
    expect(screen.getByRole('button', { name: HINT })).toBeInTheDocument();
  });

  it('no computer shown keeps it', async () => {
    await renderPage(page, { computer: false });
    await screen.findByText(strings['st.title.noComputer']);
    expect(screen.getByRole('button', { name: HINT })).toBeInTheDocument();
  });

  it.each([['stopped', 'cedar', 'cedar is off'], ['paused', 'fjord', 'fjord is paused']])('a %s computer keeps it', async (status, name, title) => {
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
