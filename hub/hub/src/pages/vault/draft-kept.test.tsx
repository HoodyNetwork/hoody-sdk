// A half-written entry is never lost without a question: an address of this same page without the drawer (the command
// palette's "Vault") asks "Discard changes?", as Close does, for New and for Replace. During a save the drawer stays, so a
// save that is refused keeps what was typed. Nothing typed and a realm switch ask nothing, as before. The web only: a
// terminal's open drawer keeps Ctrl+K from the palette.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { bump, setRealm } from '@core/ctx';
import { resetChanges } from '@core/changes';
import formWords from '@kit/forms/forms.strings.en.json';
import kitStrings from '@kit/strings.en.json';
import { REALM_A, REALM_B, requestLog, resetFixtureVaults } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const SLOW = { timeout: 20000 };
const NAME = 'half-written';
const VALUE = 'fixture-half-value';

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => vi.unstubAllGlobals());

type R = Awaited<ReturnType<typeof renderPage>>;
/** A step the page may hold with its question, so it is never waited for. */
const go = (r: R, href: string) =>
  act(async () => {
    void r.router.navigate({ href } as never);
    await new Promise((res) => setTimeout(res, 20));
  });
const search = (r: R) => r.router.state.location.search as Record<string, unknown>;
const name = () => screen.findByLabelText(strings['edit.name'], undefined, SLOW);
const value = () => screen.findByLabelText(strings['edit.value'], undefined, SLOW);
/** Hidden, the field holds one dot for each character: only its own Show proves that the value itself is still there. */
const valueKept = async () => {
  const field = await value();
  await userEvent.click(within(field.parentElement!).getByRole('button', { name: formWords['secretInput.show'] }));
  await waitFor(() => expect(field).toHaveValue(VALUE), SLOW);
};
const asks = () => screen.findByText(kitStrings['drawer.discardAsk'], undefined, SLOW);
const noAsk = () => expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
const press = async (label: string) => userEvent.click(await screen.findByRole('button', { name: label }, SLOW));
const closed = () => waitFor(() => expect(screen.queryByLabelText(strings['edit.value'])).toBeNull(), SLOW);
const puts = () => requestLog.filter((r) => r.method === 'PUT');

describe('an entry half written, and this page without the drawer', () => {
  it('New: asks; Keep editing keeps name and value, Discard closes it', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/vault?edit=new', realm: REALM_A });
    await userEvent.type(await name(), NAME);
    await userEvent.type(await value(), VALUE);
    await go(r, '/vault');
    await asks();
    expect(search(r)).toMatchObject({ edit: 'new' });
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(noAsk, SLOW);
    expect(await name()).toHaveValue(NAME);
    await valueKept();
    await go(r, '/vault');
    await asks();
    await press(kitStrings['drawer.discard']);
    await closed();
    expect(search(r)).not.toHaveProperty('edit');
    expect(puts()).toEqual([]);
  });

  it('Replace: asks, and the value stays', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/vault?edit=replace:github-token', realm: REALM_A });
    await userEvent.type(await value(), VALUE);
    await go(r, '/vault');
    await asks();
    expect(search(r)).toMatchObject({ edit: 'replace:github-token' });
    await press(kitStrings['drawer.keepEditing']);
    await waitFor(noAsk, SLOW);
    await valueKept();
  });

  it('while it is being saved: the drawer stays, and a save that was refused keeps name and value', { timeout: 60000 }, async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    let on = false;
    let reads = 0;
    // The save's own fresh read of the list waits, then fails; the page's list is in by then.
    const rule = reply(routes.list, async () => {
      reads++;
      await gate;
      return answers.refused(503, 'SERVICE_UNAVAILABLE');
    }, { when: () => on });
    const r = await renderPage(page, { path: '/vault?edit=new', realm: REALM_A, rules: [rule] });
    try {
      await userEvent.type(await name(), NAME);
      await userEvent.type(await value(), VALUE);
      on = true;
      await press(strings['edit.save']);
      await waitFor(() => expect(reads).toBeGreaterThan(0), SLOW);
      await go(r, '/vault');
      expect(search(r)).toMatchObject({ edit: 'new' });
      noAsk();
    } finally {
      release();
    }
    expect(await screen.findByText(strings['notSent.unread'], undefined, SLOW)).toBeInTheDocument();
    expect(await name()).toHaveValue(NAME);
    await valueKept();
    expect(puts()).toEqual([]);
  });
});

describe('what asks nothing, as before', () => {
  it('nothing typed: the drawer closes', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/vault?edit=new', realm: REALM_A });
    await value();
    await go(r, '/vault');
    await closed();
    noAsk();
  });

  it('a realm switch: the drawer closes', { timeout: 60000 }, async () => {
    const r = await renderPage(page, { path: '/vault?edit=new', realm: REALM_A });
    await userEvent.type(await name(), NAME);
    await userEvent.type(await value(), VALUE);
    act(() => {
      setRealm(REALM_B);
      bump('switch');
    });
    await closed();
    noAsk();
    await waitFor(() => expect(search(r)).not.toHaveProperty('edit'), SLOW);
  });
});
