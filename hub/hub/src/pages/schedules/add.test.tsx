// Vitest: adding a schedule is always possible, by hand or by asking
// the agent, and a source that was not read says why in plain words.
import { afterEach, describe, expect, it } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { chooseComputer, fixtureWorld } from '@core';
import { ASK_ENABLED, setAskForFixtures, useAskDock } from '@kit';
import page from './page';
import strings from './strings.en.json';
import { box, newWindow, pickKind } from './testNew';

afterEach(() => { setAskForFixtures(false); });

const newButtons = () => screen.queryAllByRole('button', { name: strings['action.new'] });
// Two different computers, so a link that names the wrong one (or always the first) fails.
const twoComputers = fixtureWorld.computers.slice(0, 2);
const computerIn = (router: { state: { location: { search: unknown } } }) => (router.state.location.search as Record<string, unknown>).computer;

describe('schedules: adding one', () => {
  it('has two different computers to choose from', () => {
    expect(twoComputers).toHaveLength(2);
    expect(twoComputers[0]!.id).not.toBe(twoComputers[1]!.id);
  });

  it('offers New schedule when nothing is listed and a source did not answer', async () => {
    await renderPage(page, { state: 'partial-empty' });
    await screen.findByText(strings['st.incomplete']);
    // Nothing found so far: the count line drops the number ("At least 0" read broken).
    expect(screen.getByText(/No schedules found so far on atlas/)).toBeTruthy();
    expect(screen.queryByText(/At least 0/)).toBeNull();
    expect(newButtons()).toHaveLength(1);
    await userEvent.click(newButtons()[0]!);
    expect(await newWindow()).toBeInTheDocument();
  });

  it('opens the window from the only New schedule action when the list is empty', async () => {
    await renderPage(page, { state: 'empty' });
    await screen.findByText('No schedules on atlas yet');
    expect(newButtons()).toHaveLength(1);
    await userEvent.click(newButtons()[0]!);
    expect(await newWindow()).toBeInTheDocument();
  });

  it.each([
    ['nothing is listed at all: it says so, whatever the filter', 'empty', 'status=attention', 'No schedules on atlas yet'],
    ['the filter hides every schedule', 'many', 'q=no-such-schedule', 'Nothing matches these filters'],
  ] as const)('keeps New schedule in the header under a filter: %s', async (_n, state, query, says) => {
    await renderPage(page, { state, path: `/schedules?${query}` });
    await screen.findByText(says);
    expect(newButtons()).toHaveLength(1);
    expect(newButtons()[0]!.closest('header')).not.toBeNull();
    await userEvent.click(newButtons()[0]!);
    expect(await newWindow()).toBeInTheDocument();
  });

  // The Ask-off fallback: only reachable in a build whose switch is off. ASK_ENABLED is on by default, and
  // setAskForFixtures(false) cannot turn it off, so this runs only if the switch goes off again.
  it.skipIf(ASK_ENABLED).each(twoComputers.map((c) => [c.name, c] as const))('with Ask off, the agent way opens the Bots of the selected computer (%s)', async (_n, c) => {
    const { router } = await renderPage(page, { path: '/schedules?edit=new' });
    await act(async () => { chooseComputer(c); });
    await userEvent.click(await screen.findByRole('button', { name: strings['action.bots'] }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/bots'));
    expect(computerIn(router)).toBe(c.id);
    expect(renderHook(() => useAskDock()).result.current.isOpen).toBe(false);
  });

  it.each(['private', 'error'] as const)('offers no New schedule on the %s screen, where no editor can open', async (state) => {
    await renderPage(page, { state });
    await screen.findByText(strings[state === 'private' ? 'st.title.private' : 'st.title.failed']);
    expect(newButtons()).toHaveLength(0);
  });

  // The window itself is new.window.test.tsx, its AI way new.ask.test.tsx; Ask off with the switch on is agentstep.askoff.test.tsx.
  it('with Ask on, New schedule starts with an AI task: it leaves neither the page nor opens the panel by itself', async () => {
    setAskForFixtures(true);
    const { router } = await renderPage(page, { path: '/schedules?edit=new' });
    expect(box(await newWindow(), 'ai')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/schedules');
    expect(renderHook(() => useAskDock()).result.current.isOpen).toBe(false);
  });
});

describe('schedules: sources that were not read', () => {
  it('says the agent is signed out, never that loops can\'t be read right now', async () => {
    await renderPage(page, { state: 'signed-out' });
    expect(await screen.findByText(strings['n.agentSignedOut'])).toBeInTheDocument();
    expect(screen.queryByText(strings['n.loopFailed'])).toBeNull();
  });

  // The sign-in is here (signin.test.tsx), through core, never a trip to Bots.
  it.each(twoComputers.map((c) => [c.name, c] as const))('offers the sign-in here on the selected computer (%s), never a link to Bots', async (_n, c) => {
    const { router } = await renderPage(page, { state: 'signed-out' });
    await act(async () => { chooseComputer(c); });
    await screen.findByTestId('agent-signin');
    expect(screen.queryByRole('button', { name: /from Bots/ })).toBeNull();
    expect(router.state.location.pathname).toBe('/schedules');
  });

  // A stopped Curl is never named here. Adding a web-request schedule starts Curl by itself, so a new web address is made in
  // the window like any other, and the page of a computer that may have no web-request schedule never blames Curl.
  it('makes a web address here while Curl is stopped, and names Curl nowhere', async () => {
    const { router } = await renderPage(page, { state: 'partial-empty' });
    await screen.findByText(strings['st.incomplete']);
    expect(screen.queryByText(strings['line.curl_stopped'])).toBeNull();
    expect(screen.queryByRole('button', { name: /Start it in Programs/ })).toBeNull();
    await userEvent.click(newButtons()[0]!);
    const d = await newWindow();
    await pickKind(d, 'web');
    expect(box(d, 'web')).toBeInTheDocument();
    expect(d.textContent).not.toMatch(/Curl/);
    expect(router.state.location.pathname).toBe('/schedules');
  });

  it('names Curl nowhere in the window while Curl runs either', async () => {
    await renderPage(page, { state: 'empty' });
    await screen.findByText('No schedules on atlas yet');
    await userEvent.click(newButtons()[0]!);
    const d = await newWindow();
    await pickKind(d, 'web');
    expect(d.textContent).not.toMatch(/Curl/);
  });
});
