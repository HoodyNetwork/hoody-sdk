// Vitest: the Loops mount is keyed by the computer, so a computer switch closes the new-loop drawer: no chat pick or
// draft made on one computer is carried to the other's (its loop would be created with the old pick).
import { beforeAll, describe, expect, it } from 'vitest';
import { chooseComputer, fixtureWorld } from '@core';
import { act, renderPage, screen, waitFor } from '@app/testing';
import userEvent from '@testing-library/user-event';
import page from './page';
import loopStrings from './auto/loops/Edit.strings.en.json';

const SLOW = { timeout: 5000 };

beforeAll(async () => {
  await import('./tab');
}, 120_000);

describe('the Loops mount and a computer switch', () => {
  it('a switch closes the open new-loop drawer', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    const other = fixtureWorld.computers.find((c) => c.name !== 'atlas')!;
    await renderPage(page, { path: '/ai/auto/loops' });
    act(() => chooseComputer(atlas));
    await userEvent.click(await screen.findByRole('button', { name: loopStrings.new }, SLOW));
    await screen.findByRole('dialog', { name: loopStrings['new.title'] }, SLOW);
    await act(async () => {
      chooseComputer(other);
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: loopStrings['new.title'] })).toBeNull(), SLOW);
  });
});
