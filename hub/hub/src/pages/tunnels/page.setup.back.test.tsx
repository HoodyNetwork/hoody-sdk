// The Setup drawer's Keys button leaves the page: Back opens Setup again (the drawer is in the address) with what was
// chosen, so the command shown is still the one for the person's port. Closing Setup is what starts it afresh. Another
// computer chosen under the open drawer never takes over the first one's choices.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { answers, capture, chooseComputer, fixtureWorld, programRoutes, reply } from '@core';
import { interpolate } from '@kit';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { toStep } from './setup.testing';
import strings from './strings.en.json';

const titleOf = (name: string) => interpolate(strings['setup.title'], { name });
const title = titleOf('atlas');
const open = async () => {
  await userEvent.click(await screen.findByRole('button', { name: strings['setup.open'] }));
  return screen.findByRole('dialog', { name: title });
};
/** The port field, on its step. */
const port = async (dlg: HTMLElement) => {
  await toStep(dlg, 'laptop');
  return within(dlg).getByRole('textbox', { name: strings['setup.port'] });
};
const typePort = async (dlg: HTMLElement, value: string) => {
  const field = await port(dlg);
  await userEvent.clear(field);
  await userEvent.type(field, value);
  await toStep(dlg, 'run');
  expect(dlg.textContent).toMatch(new RegExp(`tunnel expose ${value}`));
};
/** The button under the drawer, by the word it shows: the drawer's own cross has the same name, but only as a label. */
const closeSetup = async (dlg: HTMLElement) => {
  await userEvent.click(within(dlg).getByText(strings['setup.close']));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
};

describe('tunnels setup: leaving for Keys and coming back', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('Back shows the port that was typed, its command and that it is connected; closing Setup forgets it', async () => {
    // Keys is offered once the laptop is there: nothing runs at first, then 5173 is on the web.
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { router } = await renderPage(page, { state: 'starts' });
    await userEvent.click(await screen.findByRole('button', { name: strings['way.expose.go'] }));
    let dlg = await screen.findByRole('dialog', { name: title });
    await typePort(dlg, '5173');
    await act(async () => { vi.advanceTimersByTime(4_000); });
    await userEvent.click(await within(dlg).findByRole('button', { name: strings['access.keys'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/keys'));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    act(() => router.history.back());
    dlg = await screen.findByRole('dialog', { name: title });
    expect(dlg.textContent).toMatch(/tunnel expose 5173/);
    expect(await within(dlg).findByText(strings['setup.connected'])).toBeInTheDocument();
    expect(await port(dlg)).toHaveValue('5173');

    await closeSetup(dlg);
    dlg = await open();
    expect(await port(dlg)).toHaveValue('3000');
  });
});

describe('tunnels setup: another computer chosen under the open drawer', () => {
  const program = { id: 140, name: 'hoody-tunnel', status: 'running', states_known: true, hoody_kit: true, lazy_load: true, autorestart: 'always', instances: [] };
  const rules = [reply(programRoutes.overview, () => answers.ok({ programs: [program], features: [] }))];

  it('each computer has its own choices, and closing Setup forgets them all', async () => {
    await renderPage(page, { rules });
    let dlg = await open();
    await typePort(dlg, '8443');
    const first = capture().target!.container;
    const other = fixtureWorld.computers.find((x) => x.id !== first.id && x.status === 'running');
    if (!other?.name) throw new Error('no second running computer with a name');

    await act(async () => {
      chooseComputer(other);
    });
    dlg = await screen.findByRole('dialog', { name: titleOf(other.name) });
    expect(await port(dlg)).toHaveValue('3000');

    await act(async () => {
      chooseComputer(first);
    });
    dlg = await screen.findByRole('dialog', { name: title });
    expect(await port(dlg)).toHaveValue('8443');

    // Closed on the other computer: the first one's choices go too.
    await act(async () => {
      chooseComputer(other);
    });
    dlg = await screen.findByRole('dialog', { name: titleOf(other.name) });
    await closeSetup(dlg);
    await act(async () => {
      chooseComputer(first);
    });
    dlg = await open();
    expect(await port(dlg)).toHaveValue('3000');
  });
});
