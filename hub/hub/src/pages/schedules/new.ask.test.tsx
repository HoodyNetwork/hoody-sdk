/* eslint-disable no-restricted-globals -- one test looks at what a reload of the tab would find; the page reaches storage only through core */
// Vitest: an AI task of the New schedule window. Create starts a NEW Agent conversation with the words, their time and the rule for it,
// on the AI chosen in the window. Sent: the window says what is left to do, never the form again. Not sent keeps the words. One that
// may have reached the agent is never sent again: its Check again opens the panel. The window never holds the person while a start waits
// for the panel; a start that then did not leave is told in a toast whose one way puts the words in the panel, not sent; a start's
// later word never reaches a window opened after it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { capture, chooseComputer, fixtureWorld } from '@core';
import { bump, setTarget } from '@core/ctx';
import { setAskForFixtures, useAskDock } from '@kit';
import formStrings from '@kit/forms/forms.strings.en.json';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';
import { EVERY_15, box, createIn, isOn, newWindow, pickWhen } from './testNew';

// Read outside act(): a hook rendered inside act() has not rendered yet (its result is still null).
const dock = () => renderHook(() => useAskDock()).result.current;

// The toasts the page shows (a start that did not leave after its window closed).
const toasts = vi.hoisted(() => [] as Array<{ title: string; body?: string; tone?: string; action?: { label: string; onAction: () => unknown } }>);
vi.mock('@kit', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  showToast: (c: (typeof toasts)[number]) => { toasts.push(c); return 'toast-1'; },
}));

beforeEach(() => { setAskForFixtures(true); toasts.length = 0; });
afterEach(() => {
  // No panel is drawn here to take a draft: close drops a start nobody took, and the rest is taken, so the next test starts clean.
  const d = dock();
  act(() => { d.close(); d.takeDraft(); });
  setAskForFixtures(false);
});

const TASK = 'Check the certificates';
/** The window with a task, its time set by hand, and Create pressed. */
async function sent() {
  const r = await renderPage(page, { path: '/schedules?edit=new' });
  const d = await newWindow();
  await pickWhen(d, EVERY_15);
  await userEvent.type(box(d, 'ai'), TASK);
  await userEvent.click(createIn(d));
  const held = dock().draft;
  /** The panel takes it, then says how it went. */
  const tell = async (o: 'sent' | 'notSent' | 'unknown') => {
    const taker = dock();
    act(() => { taker.takeDraft(held?.computer); });
    await act(async () => { held?.onStart?.(o); });
  };
  return { ...r, d, held, tell };
}

describe('New schedule: an AI task', () => {
  it('is sent as a new conversation with its time and rule, on the AI shown; the window then says what is left', async () => {
    const { router, d, held, tell } = await sent();
    expect(held).toMatchObject({ start: true, source: strings.title, model: 'hoody-ai/hoody-free', level: '' });
    expect(held?.text).toContain(TASK);
    expect(held?.text).toContain('Every 15 minutes');
    expect(held?.text).toContain('*/15 * * * *');
    // The window promises "Until I stop it"; the agent ends a timer more often than hourly after 30 days unless told so.
    expect(held?.text).toContain('It has no end');
    expect(within(d).getByRole('button', { name: strings['new.agentSending'] })).toBeInTheDocument();
    expect(box(d, 'ai')).toHaveAttribute('readonly');
    await tell('sent');
    const left = await screen.findByRole('dialog', { name: strings['nw.wait'] });
    expect(within(left).getByText(TASK)).toBeInTheDocument();
    // Nothing is set yet, so nothing is called created.
    expect(screen.queryByText(strings['nw.saved'])).toBeNull();
    expect(within(left).queryByRole('textbox')).toBeNull();
    await userEvent.click(within(left).getByRole('button', { name: strings['action.chat'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(dock().isOpen).toBe(true);
    // Nothing new is handed to the panel (a second start would be a new draft).
    expect(dock().draft).toBeUndefined();
    expect(router.state.location.pathname).toBe('/schedules');
  });

  it('its words are not found by a reload while they are on their way or may have arrived, and are again when they were not sent', async () => {
    const kept = () => Object.values({ ...sessionStorage }).some((row) => String(row).includes(TASK));
    const { tell } = await sent();
    expect(kept()).toBe(false);
    await tell('notSent');
    await waitFor(() => expect(kept()).toBe(true));
  });

  it('a repeat that lasts only while its chat is open is asked for as a loop, and nothing says that it waits to be allowed', async () => {
    await renderPage(page, { path: '/schedules?edit=new' });
    const d = await newWindow();
    await pickWhen(d, EVERY_15);
    await userEvent.click(await screen.findByRole('radio', { name: strings['nw.lasts.chat'] }));
    await userEvent.type(box(d, 'ai'), TASK);
    await userEvent.click(createIn(d));
    const held = dock().draft;
    expect(held?.text).toContain('as a loop');
    expect(held?.text).not.toContain('*/15');
    await act(async () => { held?.onStart?.('sent'); });
    expect(await screen.findByRole('dialog', { name: strings['nw.sent'] })).toBeInTheDocument();
    expect(screen.queryByText(strings['nw.s.allow'])).toBeNull();
  });

  it('a repeat in a chat that is already open is set up in the window for it, offered only where the repeat ends with its chat', async () => {
    const { router } = await renderPage(page, { path: '/schedules?edit=new' });
    const d = await newWindow();
    await pickWhen(d, EVERY_15);
    expect(within(d).queryByRole('button', { name: strings['nw.lasts.open'] })).toBeNull();
    await userEvent.click(await screen.findByRole('radio', { name: strings['nw.lasts.chat'] }));
    await userEvent.click(within(d).getByRole('button', { name: strings['nw.lasts.open'] }));
    // The time was chosen by hand: leaving asks first.
    const went: string[] = [];
    router.history.subscribe(() => { went.push(router.history.location.href); });
    await userEvent.click(await screen.findByRole('button', { name: formStrings['form.discard'] }));
    // This test's router draws only this page: where the press goes is what counts.
    await waitFor(() => expect(went.some((h) => h.startsWith('/ai/auto/loops?win=new-loop'))).toBe(true));
  });

  it('not sent keeps the words and says so; Create is offered again', async () => {
    const { d, tell } = await sent();
    await tell('notSent');
    const line = within(d).getByText(strings['new.agentNotSent']).closest('[data-outcome]');
    expect(line).toHaveAttribute('data-outcome', 'not_sent');
    expect(line).toHaveTextContent(formStrings['outcome.notSent']);
    expect(box(d, 'ai').value).toBe(TASK);
    expect(isOn(d)).toBe(true);
  });

  it('one that may have reached the agent is never sent again: Check again opens the panel', async () => {
    const { d, tell } = await sent();
    await tell('unknown');
    expect(within(d).getByText(strings['new.agentUnknown']).closest('[data-outcome]')).toHaveAttribute('data-outcome', 'pending');
    expect(within(d).queryByRole('button', { name: strings['ed.create'] })).toBeNull();
    expect(box(d, 'ai')).toHaveAttribute('readonly');
    // Enter in the form sends nothing either.
    act(() => { box(d, 'ai').form?.requestSubmit(); });
    expect(dock().draft).toBeUndefined();
    await userEvent.click(within(d).getAllByRole('button', { name: formStrings['outcome.check'] }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(dock().isOpen).toBe(true);
    expect(dock().draft).toBeUndefined();
  });

  it('a waiting start never holds the window: Cancel closes it at once; one that then does not leave says so, its words one press from the panel', async () => {
    const { d, held, tell } = await sent();
    await userEvent.click(within(d).getByRole('button', { name: formStrings['form.cancel'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
    expect(toasts).toEqual([]);
    await tell('notSent');
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({ body: strings['new.agentLateBody'], tone: 'error', action: { label: strings['new.agentLateGo'] } });
    // The title names the computer the start was for.
    expect(toasts[0]?.title.startsWith(strings['new.agentLate'].split('{{computer}}')[0]!)).toBe(true);
    expect(toasts[0]?.title).not.toMatch(/\{\{|on $/);
    // Another computer is shown by then: its one way shows the start's computer again and puts the words there, not sent.
    const other = fixtureWorld.computers.find((c) => c.id !== held?.computer);
    await act(async () => { chooseComputer(other!); });
    expect(capture().target?.container.id).toBe(other?.id);
    act(() => { void toasts[0]?.action?.onAction(); });
    expect(capture().target?.container.id).toBe(held?.computer);
    const now = dock();
    expect(now.isOpen).toBe(true);
    expect(now.draft).toMatchObject({ text: held?.text, computer: held?.computer });
    expect(now.draft?.start).toBeFalsy();
  });

  it('a start that the switch of realm itself ends, its window still open: the words stay in the toast', async () => {
    const { held } = await sent();
    const taker = dock();
    act(() => { taker.takeDraft(held?.computer); });
    await act(async () => { bump('switch'); held?.onStart?.('notSent'); });
    expect(toasts).toHaveLength(1);
    expect(toasts[0]?.action?.label).toBe(strings['new.agentLateGo']);
  });

  it('after a switch of realm the toast never shows the computer of the realm left again; the words go to the panel shown, not sent', async () => {
    const { d, held, tell } = await sent();
    await userEvent.click(within(d).getByRole('button', { name: formStrings['form.cancel'] }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await tell('notSent');
    expect(toasts).toHaveLength(1);
    // It checks the context by itself, so the toast keeps the button after a switch.
    expect(toasts[0]?.action).toMatchObject({ from: 'any' });
    const other = fixtureWorld.computers.find((c) => c.id !== held?.computer);
    // No computer is shown yet: the panel could not take the words, so the toast is there again.
    await act(async () => { bump('switch'); setTarget(null); });
    act(() => { void toasts[0]?.action?.onAction(); });
    expect(toasts).toHaveLength(2);
    expect(dock().draft).toBeUndefined();
    await act(async () => { chooseComputer(other!); });
    act(() => { void toasts[1]?.action?.onAction(); });
    expect(capture().target?.container.id).toBe(other?.id);
    const now = dock();
    expect(now.isOpen).toBe(true);
    expect(now.draft?.text).toBe(held?.text);
    expect(now.draft?.computer).toBeUndefined();
    expect(now.draft?.start).toBeFalsy();
  });

  it("a start's later word never reaches the window opened after it", async () => {
    const { d, held, tell } = await sent();
    await tell('unknown');
    await userEvent.click(within(d).getAllByRole('button', { name: formStrings['form.close'] }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.new'] })[0]!);
    const next = await newWindow();
    expect(box(next, 'ai').value).toBe('');
    await act(async () => { held?.onStart?.('sent'); });
    expect(await newWindow()).toBe(next);
    expect(toasts).toEqual([]);
  });
});
