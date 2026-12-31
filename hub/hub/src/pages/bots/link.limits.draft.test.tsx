// Vitest: Link settings keep what is typed. A refreshed read of the same link leaves the draft alone
// and moves each field the person did not touch; Save sends only what changed; another
// link resets it, and closing with an unsaved edit asks first.
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer, not page code
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, userEvent, waitFor } from '@app/testing';
import { CoreQueryProvider } from '@core';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BotLink, Change } from './data';
import { LimitsDrawer } from './parts/LinkDrawers';
import { followLimits, sameLimit, settleLimit } from './logic';
import strings from './strings.en.json';
import K from '@kit/strings.en.json';

const linkOf = (id: string, key_rpm = 60, o: { cors?: boolean; bot_rpm?: number } = {}) => ({ id, cors: o.cors ?? true, limits: { key_rpm, bot_rpm: o.bot_rpm ?? 120, key_concurrency: 4, bot_concurrency: 8 } }) as unknown as BotLink;
const sent = vi.fn(async (_v: unknown) => ({ outcome: 'done' }));
const change = <R, V>(run: (v: unknown) => Promise<unknown> = async () => ({ outcome: 'done' })) =>
  ({
    run,
    outcome: 'idle', data: undefined, code: undefined, details: undefined, idem: undefined, running: false,
    readBack: async () => true, dismiss: () => undefined, reset: () => undefined,
  }) as unknown as Change<R, V>;

function Host() {
  const [link, setLink] = useState<BotLink>(linkOf('bu_first'));
  return (
    <>
      <button type="button" onClick={() => setLink(linkOf('bu_first'))}>same read again</button>
      <button type="button" onClick={() => setLink(linkOf('bu_other', 30))}>another link</button>
      <button type="button" onClick={() => setLink(linkOf('bu_first', 60, { cors: false, bot_rpm: 90 }))}>changed elsewhere</button>
      <button type="button" onClick={() => setLink(linkOf('bu_first', 45))}>tightened to 45</button>
      <button type="button" onClick={() => setLink(linkOf('bu_first', 20))}>tightened to 20</button>
      <LimitsDrawer open onClose={() => undefined} link={link} patch={change(sent)} remove={change()} />
    </>
  );
}

async function show() {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Host /> }), history: createMemoryHistory({ initialEntries: ['/bots'] }) });
  await act(async () => {
    render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>);
    await router.load();
  });
  const field = (await screen.findByRole('textbox', { name: strings['linkSet.lim.key_rpm'] })) as HTMLInputElement;
  await waitFor(() => expect(field.value).toBe('60'));
  return field;
}
const press = (name: string) => act(async () => { screen.getByText(name, { ignore: false }).click(); });

afterEach(() => {
  cleanup();
  sent.mockClear();
});

describe('Link settings draft', () => {
  it('a refreshed read of the same link keeps what was typed; another link starts from its own values', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '45');
    await press('same read again');
    expect((screen.getByRole('textbox', { name: strings['linkSet.lim.key_rpm'] }) as HTMLInputElement).value).toBe('45');
    await press('another link');
    await waitFor(() => expect((screen.getByRole('textbox', { name: strings['linkSet.lim.key_rpm'] }) as HTMLInputElement).value).toBe('30'));
  });

  it('closing with an unsaved edit asks first', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '45');
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(K['drawer.discardAsk'])).toBeInTheDocument();
  });

  it('a refresh that changed other fields moves those, keeps the typed one, and Save sends no stale value back', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '45');
    // Another operator turned CORS off and lowered the Bot limit meanwhile.
    await press('changed elsewhere');
    expect((screen.getByRole('textbox', { name: strings['linkSet.lim.key_rpm'] }) as HTMLInputElement).value).toBe('45');
    await waitFor(() => expect((screen.getByRole('textbox', { name: strings['linkSet.lim.bot_rpm'] }) as HTMLInputElement).value).toBe('90'));
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    // CORS untouched: not sent (so never turned back on); the limits all four, the untouched ones as last read.
    expect(sent.mock.calls[0]![0]).toEqual({ limits: { key_rpm: 45, bot_rpm: 90, key_concurrency: 4, bot_concurrency: 8 } });
  });

  it('a Save with nothing changed sends nothing', async () => {
    await show();
    await userEvent.click(screen.getByRole('button', { name: strings['ui.save'] }));
    expect(sent).not.toHaveBeenCalled();
  });
});

// Fields are compared by value, an edited field keeps the value its edit started from, and
// a read that changed that same field is a conflict the person settles before anything is sent.
describe('Link settings: a fresh change to a field being edited', () => {
  const keyRpm = () => screen.getByRole('textbox', { name: strings['linkSet.lim.key_rpm'] }) as HTMLInputElement;
  const save = () => screen.getByRole('button', { name: strings['ui.save'] });
  const conflictText = strings['linkSet.conflict'].replace('{{name}}', strings['linkSet.lim.key_rpm']).replace('{{value}}', '20');

  it('"060" is an untouched 60: a tightened limit replaces it, and Save sends nothing back', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '060');
    await press('tightened to 45');
    await waitFor(() => expect(keyRpm().value).toBe('45'));
    await userEvent.click(save());
    expect(sent).not.toHaveBeenCalled();
  });

  it('an edit of 60 to 45 that a read then shows as 20: Save is held and sends nothing until the person picks', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '45');
    await press('tightened to 20');
    expect(await screen.findByText(conflictText)).toBeInTheDocument();
    expect(keyRpm().value).toBe('45');
    expect(save()).toBeDisabled();
    await userEvent.click(save());
    expect(sent).not.toHaveBeenCalled();
    // The same read again changes nothing about the conflict.
    await press('tightened to 20');
    expect(screen.getByText(conflictText)).toBeInTheDocument();
    // Keep mine: now an edit of the 20 that was shown, sent as such.
    await userEvent.click(screen.getByRole('button', { name: strings['linkSet.conflictMine'] }));
    await waitFor(() => expect(screen.queryByText(conflictText)).not.toBeInTheDocument());
    expect(keyRpm().value).toBe('45');
    await userEvent.click(save());
    await waitFor(() => expect(sent).toHaveBeenCalledTimes(1));
    expect(sent.mock.calls[0]![0]).toEqual({ limits: { key_rpm: 45, bot_rpm: 120, key_concurrency: 4, bot_concurrency: 8 } });
  });

  it('picking the other value takes it into the field: nothing is left to send', async () => {
    const field = await show();
    await userEvent.clear(field);
    await userEvent.type(field, '45');
    await press('tightened to 20');
    await userEvent.click(await screen.findByRole('button', { name: strings['linkSet.conflictTheirs'].replace('{{value}}', '20') }));
    await waitFor(() => expect(keyRpm().value).toBe('20'));
    expect(screen.queryByText(conflictText)).not.toBeInTheDocument();
    await userEvent.click(save());
    expect(sent).not.toHaveBeenCalled();
  });

  it('the rule itself (logic.ts followLimits, settleLimit, sameLimit)', () => {
    const four = (key_rpm: string) => ({ key_rpm, bot_rpm: '120', key_concurrency: '4', bot_concurrency: '8' });
    expect(sameLimit('060', '60')).toBe(true);
    expect(sameLimit(' 60 ', '60')).toBe(true);
    expect(sameLimit('', '0')).toBe(false);
    expect(sameLimit('x', 'x')).toBe(true);
    expect(sameLimit('x', '60')).toBe(false);
    const d = { lim: four('45'), base: four('60'), theirs: {} };
    // The read still says the baseline: the edit stands, no conflict.
    expect(followLimits(d, four('60'))).toEqual(d);
    // The read says what was typed: done already, the field follows and is no edit any more.
    expect(followLimits(d, four('45'))).toEqual({ lim: four('45'), base: four('45'), theirs: {} });
    // A third value: a conflict, the baseline kept (the next read still knows the edit started from 60).
    const c = followLimits(d, four('20'));
    expect(c).toEqual({ lim: four('45'), base: four('60'), theirs: { key_rpm: '20' } });
    // The other side went back to the baseline: no conflict left.
    expect(followLimits(c, four('60'))).toEqual(d);
    expect(settleLimit(c, 'key_rpm', 'mine')).toEqual({ lim: four('45'), base: four('20'), theirs: {} });
    expect(settleLimit(c, 'key_rpm', 'theirs')).toEqual({ lim: four('20'), base: four('20'), theirs: {} });
    expect(settleLimit(d, 'key_rpm', 'theirs')).toBe(d);
  });
});
