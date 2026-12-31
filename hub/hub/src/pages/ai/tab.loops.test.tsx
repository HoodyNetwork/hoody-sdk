// Vitest: the Loops mount is keyed by the computer, so a computer switch starts the new-loop window afresh: no chat pick or
// draft made on one computer is carried to the other's (its loop would be created with the old pick).
import { beforeAll, describe, expect, it } from 'vitest';
import { chooseComputer, fixtureWorld } from '@core';
import { act, renderPage, screen, waitFor } from '@app/testing';
import userEvent from '@testing-library/user-event';
import page from './page';
import loopStrings from './auto/loops/Edit.strings.en.json';
import calm from './calm.strings.en.json';

const SLOW = { timeout: 5000 };

beforeAll(async () => {
  await import('./tab');
}, 120_000);

describe('the Loops mount and a computer switch', () => {
  it('a switch takes nothing written in the new-loop window along', async () => {
    const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
    const other = fixtureWorld.computers.find((c) => c.name !== 'atlas')!;
    // The window names the computer as the top bar's list has it.
    const shell = { realms: [], realmId: 'r1', computers: [atlas, other].map((c) => ({ id: c.id, name: c.name, running: true })) };
    await renderPage(page, { path: '/ai/auto/loops', shell });
    act(() => chooseComputer(atlas));
    await userEvent.click(await screen.findByRole('button', { name: loopStrings.new }, SLOW));
    await screen.findByRole('dialog', { name: loopStrings['new.title'] }, SLOW);
    const form = () => screen.queryByRole('dialog', { name: loopStrings['new.title'] });
    const about = (name: string) => loopStrings['new.subtitle'].replace('{{computer}}', name);
    await userEvent.type(await screen.findByRole('textbox', { name: calm['loop.what'] }, SLOW), 'Check the deploy');
    expect(form()).toHaveTextContent(about('atlas'));
    await act(async () => {
      chooseComputer(other);
    });
    // The window stands in the address, so it may stay: then it is the other computer's own, with nothing written in it.
    await waitFor(() => expect(form()?.textContent ?? '').not.toContain(about('atlas')), SLOW);
    if (form()) expect(form()).toHaveTextContent(about(other.name));
    for (const box of screen.queryAllByRole('textbox')) expect(box).not.toHaveValue('Check the deploy');
  });
});
