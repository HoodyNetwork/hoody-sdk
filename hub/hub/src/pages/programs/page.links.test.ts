// A stopped computer: the page says so in its own words and leaves the way on to the shared screen (shell/ComputerRequired,
// whose own tests cover what it offers when).
import { expect, it } from 'vitest';
import { act, renderPage, screen } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import page from './page';

it('programs on a stopped computer: its own words, and the shared screen’s way on', async () => {
  await renderPage(page);
  const cedar = fixtureWorld.computers.find((c) => c.name === 'cedar');
  if (cedar?.status !== 'stopped') throw new Error('no stopped cedar');
  act(() => {
    chooseComputer({ id: cedar.id, project_id: cedar.project_id, status: cedar.status });
  });
  expect(await screen.findByText('cedar is off')).toBeInTheDocument();
  expect(screen.getByText(/cedar is not running/)).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: /^(Start cedar|Open Computers)$/ })).toHaveLength(1);
});
