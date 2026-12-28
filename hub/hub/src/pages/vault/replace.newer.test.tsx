// Replace value never overwrites a value it did not show, and never makes an encrypted entry readable by itself.
//   - The entry was written somewhere else since the drawer opened (or since an import's preview): nothing is sent, the page
//     says so, and only a second press replaces the newer value.
//   - Written in the moment between the list and the save: the API refuses the save (If-Match), told as refused, never as
//     "nothing was sent"; when the list cannot be read after it, as a failure, never as "changed".
//   - However such a save ends, the page reads its list again: it never goes on showing the old entry.
//   - Without a connection the save ends; it does not wait and go out by itself later.
//   - Without the page's list (loading, failed) nothing is known about the entry, so Save sends nothing.
//   - An entry marked encrypted opens with "Encrypt with a password" chosen, and that stays when it is plain elsewhere by now.
// eslint-disable-next-line no-restricted-imports -- a test harness for the page, not page code
import { onlineManager } from '@tanstack/react-query';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { bootFixtureCore } from '@core';
import { resetChanges } from '@core/changes';
import fixtures, { REALM_A, fixtureAdd, fixtureEntry, fixtureRemove, importScript, requestLog, resetFixtureVaults } from './fixtures';
import { currentEpoch, runImport, savePut, type Change, type ImportEnd } from './data';
import page from './page';
import strings from './strings.en.json';

const T1 = '2026-10-23T16:40:00.000Z';
const LATER = '2026-12-26T04:00:00.000Z';
const NAME = 'github-token';
const FAILED = { status: 503, body: { error: 'Service Unavailable' } };
const puts = () => requestLog.filter((r) => r.method === 'PUT');
const sentValues = () => puts().map((r) => (r.body as { value: string }).value);
const replace = (value: string, seen?: string) => savePut({ partition: REALM_A, key: NAME, mode: 'replace', value, password: '', epoch: currentEpoch(), ...(seen !== undefined ? { seen } : {}) });

beforeEach(() => {
  resetChanges();
  resetFixtureVaults();
  requestLog.length = 0;
  vi.stubGlobal('isSecureContext', true);
});
afterEach(() => {
  onlineManager.setOnline(true);
  cleanup();
  vi.unstubAllGlobals();
});

describe('savePut, Replace', () => {
  const boot = () => bootFixtureCore({ rules: fixtures.states.import });

  it('the entry as it was seen: sent once', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-old', T1);
    expect((await replace('fixture-mine', T1)).outcome).toBe('done');
    expect(sentValues()).toEqual(['fixture-mine']);
  });

  it('written since it was seen: nothing is sent; the version it names replaces it on the next press', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-newer', LATER);
    const first = await replace('fixture-mine', T1);
    expect(first).toEqual<Change>({ outcome: 'not_sent', why: 'changed', now: LATER });
    expect(puts()).toEqual([]);
    expect((await replace('fixture-mine', LATER)).outcome).toBe('done');
    expect(sentValues()).toEqual(['fixture-mine']);
  });

  it('written between the list and the save: the API refuses it, and the newer value stays', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-old', T1);
    // The other device saves right before this PUT is judged.
    importScript.put = () => {
      importScript.put = null;
      fixtureAdd('import', REALM_A, NAME, 'fixture-newer', LATER);
      return undefined;
    };
    expect(await replace('fixture-mine', T1)).toEqual<Change>({ outcome: 'refused', why: 'changed', now: LATER });
    // The one PUT that left was refused; the entry is still the other device's.
    expect(sentValues()).toEqual(['fixture-mine']);
    expect((await replace('fixture-mine', LATER)).outcome).toBe('done');
  });

  it('refused, and the list cannot be read after it: a failure, never "changed"; the next press reads the list first', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-old', T1);
    importScript.put = () => {
      importScript.put = null;
      fixtureAdd('import', REALM_A, NAME, 'fixture-newer', LATER);
      importScript.list = () => FAILED;
      return undefined;
    };
    expect(await replace('fixture-mine', T1)).toMatchObject({ outcome: 'failed', problem: { kind: 'server' } });
    expect(sentValues()).toEqual(['fixture-mine']);
    importScript.list = null;
    expect(await replace('fixture-mine', T1)).toEqual<Change>({ outcome: 'not_sent', why: 'changed', now: LATER });
    expect(sentValues()).toEqual(['fixture-mine']);
  });

  it('deleted between the list and the save: the API refuses it, and it is told as gone', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-old', T1);
    importScript.put = () => {
      importScript.put = null;
      fixtureRemove('import', REALM_A, NAME);
      return undefined;
    };
    expect(await replace('fixture-mine', T1)).toEqual<Change>({ outcome: 'refused', why: 'gone' });
    expect(await replace('fixture-mine', T1)).toEqual<Change>({ outcome: 'not_sent', why: 'gone' });
    expect(sentValues()).toEqual(['fixture-mine']);
  });

  it('without a connection it ends as not read, and nothing goes out when the connection is back', async () => {
    boot();
    fixtureAdd('import', REALM_A, NAME, 'fixture-old', T1);
    importScript.list = () => ({ status: 503, body: { error: 'Service Unavailable' } });
    onlineManager.setOnline(false);
    expect(await replace('fixture-mine', T1)).toEqual<Change>({ outcome: 'not_sent', why: 'unread' });
    importScript.list = null;
    onlineManager.setOnline(true);
    await new Promise((r) => setTimeout(r, 100));
    expect(puts()).toEqual([]);
  });

  it('an import’s Overwrite: a row written since the preview is kept, the others go on', async () => {
    boot();
    fixtureAdd('import', REALM_A, 'one', 'fixture-newer', LATER);
    fixtureAdd('import', REALM_A, 'two', 'fixture-old', T1);
    const ends: ImportEnd[] = [];
    const early = await runImport(REALM_A, [{ key: 'one', mode: 'replace', seen: T1 }, { key: 'two', mode: 'replace', seen: T1 }], currentEpoch(), {
      value: (i) => `fixture-row-${i}`, password: () => '', stopped: () => false, onRow: (i, end) => { ends[i] = end; }, onWait: () => undefined,
    });
    expect(early).toBe(false);
    expect(ends[0]).toMatchObject({ outcome: 'not_sent', why: 'changed' });
    expect(ends[1]).toMatchObject({ outcome: 'done' });
    expect(sentValues()).toEqual(['fixture-row-1']);
  });
});

describe('the page after a Replace that was not saved', () => {
  /** The page's own reads after a change: only they read the counts. */
  const refreshes = () => requestLog.filter((r) => r.path === '/vault/stats').length;
  /** The page with its list and counts in; what it asked for until then is dropped from the log. */
  const open = async (state: 'import' | 'metaRich', path: string, shown: string) => {
    await renderPage(page, { state, path });
    await screen.findAllByText(shown);
    await waitFor(() => expect(refreshes()).toBeGreaterThan(0));
    requestLog.length = 0;
  };

  it('deleted elsewhere while the drawer is open: said, the page reads its list again, and another press sends nothing', async () => {
    await open('metaRich', '/vault?sel=plain.meta&edit=replace:plain.meta', 'plain.meta');
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(await within(dlg).findByLabelText(strings['edit.value']), 'fixture-mine');
    fixtureRemove('metaRich', REALM_A, 'plain.meta');
    const save = () => userEvent.click(within(dlg).getByRole('button', { name: strings['edit.save'] }));
    await save();
    expect(await within(dlg).findByText(strings['notSent.gone'])).toBeInTheDocument();
    expect(refreshes()).toBe(1);
    // The drawer stays, with what was typed: a second press is told the same, not asked for a value.
    await save();
    await waitFor(() => expect(refreshes()).toBe(2));
    expect(within(dlg).queryByText(strings['value.required'])).toBeNull();
    expect(puts()).toEqual([]);
  }, 60_000);

  /** What another device does to the entry, before the import's row; `late`: right before the row's PUT is judged. */
  const late =(act: () => void) => () => {
    importScript.put = () => {
      importScript.put = null;
      act();
      return undefined;
    };
  };
  const written = () => fixtureAdd('import', REALM_A, 'one', 'fixture-newer', LATER);
  const deleted = () => fixtureRemove('import', REALM_A, 'one');
  const unread = () => {
    written();
    importScript.list = () => {
      importScript.list = null;
      return FAILED;
    };
  };
  it.each([
    ['written since the preview', written, { outcome: 'not_sent', why: 'changed' }],
    ['deleted since the preview', deleted, { outcome: 'not_sent', why: 'gone' }],
    ['written right before the save', late(written), { outcome: 'refused', why: 'changed' }],
    ['deleted right before the save', late(deleted), { outcome: 'refused', why: 'gone' }],
    ['written right before the save, and the list not read after it', late(unread), { outcome: 'failed' }],
  ])('an import that saved nothing, its entry %s: the page reads its list again, once', async (_when, elsewhere, end) => {
    fixtureAdd('import', REALM_A, 'one', 'fixture-old', T1);
    await open('import', '/vault', 'one');
    elsewhere();
    const ends: ImportEnd[] = [];
    await runImport(REALM_A, [{ key: 'one', mode: 'replace', seen: T1 }], currentEpoch(), {
      value: () => 'fixture-mine', password: () => '', stopped: () => false, onRow: (i, e) => { ends[i] = e; }, onWait: () => undefined,
    });
    expect(ends).toHaveLength(1);
    expect(ends[0]).toMatchObject(end);
    await waitFor(() => expect(refreshes()).toBe(1));
  }, 60_000);
});

describe('the Replace drawer', () => {
  it('a value saved elsewhere while it is open: said, with what was typed kept; a second press replaces it', async () => {
    await renderPage(page, { state: 'metaRich', path: '/vault?sel=plain.meta&edit=replace:plain.meta' });
    const dlg = await screen.findByRole('dialog');
    const value = await within(dlg).findByLabelText(strings['edit.value']);
    await userEvent.type(value, 'fixture-mine');
    fixtureAdd('metaRich', REALM_A, 'plain.meta', 'fixture-newer', LATER);
    const save = () => userEvent.click(within(dlg).getByRole('button', { name: strings['edit.save'] }));
    await save();
    expect(await within(dlg).findByText(strings['notSent.changed'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    // What was typed is still there (dotted out): the second press sends it.
    await save();
    await waitFor(() => expect(sentValues()).toEqual(['fixture-mine']));
  }, 60_000);

  it('an entry marked encrypted opens with the password fields; Save without one sends nothing', async () => {
    await renderPage(page, { state: 'metaRich', path: '/vault?sel=enc.meta&edit=replace:enc.meta' });
    const dlg = await screen.findByRole('dialog');
    await waitFor(() => expect(within(dlg).getByRole('radio', { name: new RegExp(strings['edit.encrypt']) })).toBeChecked());
    await userEvent.type(within(dlg).getByLabelText(strings['edit.value']), 'fixture-mine');
    await userEvent.click(within(dlg).getByRole('button', { name: strings['edit.save'] }));
    expect(await within(dlg).findByText(strings['password.required'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    // Plain stays the person's choice.
    await userEvent.click(within(dlg).getByRole('radio', { name: new RegExp(strings['edit.plain']) }));
    await userEvent.click(within(dlg).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(sentValues()).toEqual(['fixture-mine']));
  }, 60_000);

  const press = (dlg: HTMLElement) => userEvent.click(within(dlg).getByRole('button', { name: strings['edit.save'] }));
  const encryptBox = (dlg: HTMLElement) => within(dlg).getByRole('radio', { name: new RegExp(strings['edit.encrypt']) });
  const failed = { status: 503, body: { error: 'Service Unavailable' } };

  it('Save while the page has no list: nothing is sent; once the list is in, an encrypted entry asks for a password', async () => {
    importScript.list = () => failed;
    await renderPage(page, { state: 'import', path: '/vault?edit=replace:db-password' });
    const dlg = await screen.findByRole('dialog');
    await userEvent.type(await within(dlg).findByLabelText(strings['edit.value']), 'fixture-mine');
    await press(dlg);
    expect(await within(dlg).findByText(strings['notSent.unread'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    // The list answers again: a press reads it, and the box follows the entry.
    importScript.list = null;
    await press(dlg);
    await waitFor(() => expect(encryptBox(dlg)).toBeChecked(), { timeout: 20_000 });
    expect(puts()).toEqual([]);
    await press(dlg);
    expect(await within(dlg).findByText(strings['password.required'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    await userEvent.click(within(dlg).getByRole('radio', { name: new RegExp(strings['edit.plain']) }));
    await press(dlg);
    await waitFor(() => expect(sentValues()).toEqual(['fixture-mine']));
  }, 60_000);

  it('an entry the page’s list does not have, made elsewhere meanwhile: said first, replaced by the second press', async () => {
    await renderPage(page, { state: 'metaRich', path: '/vault?edit=replace:made.elsewhere' });
    const dlg = await screen.findByRole('dialog');
    // The list is in: it shows another entry.
    await screen.findAllByText('plain.meta');
    await userEvent.type(await within(dlg).findByLabelText(strings['edit.value']), 'fixture-mine');
    fixtureAdd('metaRich', REALM_A, 'made.elsewhere', 'fixture-newer', LATER);
    await press(dlg);
    expect(await within(dlg).findByText(strings['notSent.changed'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    await press(dlg);
    await waitFor(() => expect(sentValues()).toEqual(['fixture-mine']));
  }, 60_000);

  it('encrypted elsewhere meanwhile, and the page’s list cannot be read again: no press sends it readable by itself', async () => {
    await renderPage(page, { state: 'import', path: '/vault?sel=deploy.notes&edit=replace:deploy.notes' });
    const dlg = await screen.findByRole('dialog');
    // The list is in: the box for its metadata is ready.
    await waitFor(() => expect(within(dlg).getByRole('checkbox', { name: new RegExp(strings['edit.changeMeta']) })).toBeEnabled());
    await userEvent.type(within(dlg).getByLabelText(strings['edit.value']), 'fixture-mine');
    fixtureAdd('import', REALM_A, 'deploy.notes', 'fixture-newer', LATER);
    fixtureEntry('import', REALM_A, 'deploy.notes', { encrypted: true });
    // The save's own read answers, the page's read after it does not.
    let reads = 0;
    importScript.list = () => (reads++ === 0 ? undefined : failed);
    await press(dlg);
    expect(await within(dlg).findByText(strings['notSent.changed'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(puts()).toEqual([]);
    importScript.list = null;
    await press(dlg);
    await waitFor(() => expect(encryptBox(dlg)).toBeChecked(), { timeout: 20_000 });
    await press(dlg);
    expect(await within(dlg).findByText(strings['password.required'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
  }, 60_000);

  it('made plain elsewhere meanwhile: encryption stays chosen, and no press sends the value readable by itself', async () => {
    await renderPage(page, { state: 'metaRich', path: '/vault?sel=enc.meta&edit=replace:enc.meta' });
    const dlg = await screen.findByRole('dialog');
    await waitFor(() => expect(encryptBox(dlg)).toBeChecked());
    await userEvent.type(within(dlg).getByLabelText(strings['edit.value']), 'fixture-mine');
    await userEvent.type(within(dlg).getByLabelText(strings['edit.password']), 'pw-1');
    await userEvent.type(within(dlg).getByLabelText(strings['edit.repeat']), 'pw-1');
    fixtureAdd('metaRich', REALM_A, 'enc.meta', 'fixture-newer', LATER);
    await press(dlg);
    // Said once the page's list is read again: from here on it shows a plain entry.
    expect(await within(dlg).findByText(strings['notSent.changed'], undefined, { timeout: 20_000 })).toBeInTheDocument();
    expect(encryptBox(dlg)).toBeChecked();
    await press(dlg);
    expect(await within(dlg).findByText(strings['password.required'])).toBeInTheDocument();
    expect(puts()).toEqual([]);
    // Plain stays the person's choice.
    await userEvent.click(within(dlg).getByRole('radio', { name: new RegExp(strings['edit.plain']) }));
    await press(dlg);
    await waitFor(() => expect(sentValues()).toEqual(['fixture-mine']));
  }, 60_000);

  it('any other entry opens as plain, as before', async () => {
    await renderPage(page, { state: 'metaRich', path: '/vault?sel=plain.meta&edit=replace:plain.meta' });
    const dlg = await screen.findByRole('dialog');
    expect(await within(dlg).findByRole('radio', { name: new RegExp(strings['edit.plain']) })).toBeChecked();
  }, 60_000);
});
