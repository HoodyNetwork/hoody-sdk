// A realm with no computer, whose account has computers in other realms, offers "Add one from another
// realm" beside Create. The picker lists the account's computers this realm does not hold; Next opens the existing
// Realms drawer for the pick with this realm ticked and its own realms kept, and only Save sends: one realm change,
// held (never shown as failed) when its answer is lost. All realms has nothing to import.
import { beforeEach, describe, expect, it } from 'vitest';
import { accountContainersRoute, answers, fixtureWorld, reply, type FixtureAnswer, type FixtureRule } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import * as C from '@core/changes';
import { interpolate } from '@kit';
import { computers as fixtureComputers, importLanded, realmSends } from './fixtures';
import { importableRows } from './parts/Drawers';
import page from './page';
import strings from './strings.en.json';
import kitOverlay from '@kit/overlays/strings.en.json';

const LAB = fixtureWorld.realm('Lab').id;
const PERSONAL = fixtureWorld.realm('Personal').id;
const ACME = fixtureWorld.realm('Acme client').id;
const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas');
if (!atlas) throw new Error('fixture computer atlas');

/** Next is off: natively while a read is on its way, or kept focusable with why (the kit's reason button) while nothing is picked. */
const expectOff = (b: HTMLElement) => expect(b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true').toBe(true);
/** While the list loads, failed or is empty the body says so: Next is plainly off (native), with no "pick first" anywhere. */
const expectPlainOff = (d: HTMLElement) => {
  const next = within(d).getByRole('button', { name: strings['importd.next'] });
  expect(next).toBeDisabled();
  expect(next).not.toHaveAccessibleDescription(strings['importd.pickFirst']);
  expect(d.textContent).not.toContain(strings['importd.pickFirst']);
};

/** The every-realm list, answered with its rows until a test sets `later`. The page behind the picker reads it too, so the
 *  number of reads says nothing about the picker's own. */
const rowsOfEvery = { data: { computers: fixtureComputers, pagination: { totalPages: 1 } } };
let later: FixtureAnswer | null = null;
beforeEach(() => { later = null; });
const everyRealm = reply(accountContainersRoute, () => later ?? answers.ok(rowsOfEvery), { when: (r) => String(r.query.limit) === '100' });

const openPicker = async (state = 'emptyElsewhere', rules: FixtureRule[] = []) => {
  await renderPage(page, { path: '/computers', state, realm: LAB, rules });
  await userEvent.click(await screen.findByRole('button', { name: strings['zero.empty.import'] }, { timeout: 8000 }));
  return screen.findByRole('dialog', { name: strings['importd.title'] });
};

describe('importableRows: only a known set of realms that lacks this one', () => {
  const row = (realm_ids: unknown) => ({ ...fixtureComputers[0]!, realm_ids }) as (typeof fixtureComputers)[number];
  it('offers no realm and other realms; never this realm, and never a missing, null or malformed set', () => {
    const none = row([]), other = row([PERSONAL]), here = row([LAB, PERSONAL]);
    expect(importableRows([none, other, here, row(undefined), row(null), row('x'), row([PERSONAL, 5])], LAB)).toEqual([none, other]);
  });
});

describe('computers: an empty realm takes a computer from another realm', () => {
  beforeEach(() => { realmSends.length = 0; importLanded.shown = true; delete importLanded.read; });

  it('offers it beside Create; the picker lists only computers outside this realm, with their realms', async () => {
    const d = await openPicker();
    expect(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 })).toHaveTextContent(interpolate(strings['importd.in'], { realms: 'Personal' }));
    const inLab = fixtureWorld.computers.filter((c) => c.realm_ids.includes(LAB)).map((c) => c.name);
    expect(inLab.length).toBeGreaterThan(0);
    for (const name of inLab) expect(within(d).queryByRole('radio', { name: new RegExp(`^${name}\\b`) })).toBeNull();
    // fjord is in no realm (the fixture). A realm host lists only its own computers (the API: an empty realm_ids on
    // a computer is "in no realm"), so fjord is not here and is offered, saying so.
    expect(within(d).getByRole('radio', { name: /^fjord\b/ })).toHaveTextContent(strings['importd.inNone']);
    expectOff(within(d).getByRole('button', { name: strings['importd.next'] }));
    expect(realmSends).toEqual([]);
  }, 40000);

  it('Next opens the Realms drawer with this realm ticked; only Save sends, once, keeping its other realms', async () => {
    const d = await openPicker();
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    expect(within(r).getByRole('checkbox', { name: /Lab/ })).toBeChecked();
    expect(within(r).getByRole('checkbox', { name: /Personal/ })).toBeChecked();
    expect(realmSends).toEqual([]);
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    expect(realmSends[0]!.id).toBe(atlas.id);
    expect([...((realmSends[0]!.body as { realm_ids: string[] }).realm_ids)].sort()).toEqual([LAB, PERSONAL].sort());
  }, 40000);

  it('Next says why it is off until a computer is picked, then names the pick beside it', async () => {
    const d = await openPicker();
    await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 });
    const next = within(d).getByRole('button', { name: strings['importd.next'] });
    expect(next).toHaveAccessibleDescription(strings['importd.pickFirst']);
    expect(d.querySelector('[data-drawer-reason]')).toHaveTextContent(strings['importd.pickFirst']);
    await userEvent.click(within(d).getByRole('radio', { name: /atlas/ }));
    expect(d.querySelector('[data-drawer-reason]')).toHaveTextContent(interpolate(strings['importd.picked'], { name: 'atlas' }));
    expect(next).toBeEnabled();
    expect(next).not.toHaveAttribute('aria-disabled', 'true');
  }, 40000);

  it('a press on the off Next (its reason button: click, then Enter from the keyboard) does nothing: no realms step, nothing sent', async () => {
    const d = await openPicker();
    await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 });
    const next = within(d).getByRole('button', { name: strings['importd.next'] });
    // Loaded with nothing picked: the kit's reason button (focusable), so Enter really reaches it.
    expect(next).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(next);
    next.focus();
    expect(next).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) })).toBeNull();
    expect(screen.getByRole('dialog', { name: strings['importd.title'] })).toBe(d);
    for (const r of within(d).getAllByRole('radio')) expect(r).not.toBeChecked();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('the realms step has a Back to the list, with the same computer still picked; nothing is sent', async () => {
    const d = await openPicker();
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    // Nothing was changed on this step: Back goes at once, with no ask.
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const again = await screen.findByRole('dialog', { name: strings['importd.title'] });
    await waitFor(() => expect(within(again).getByRole('radio', { name: /atlas/ })).toBeChecked(), { timeout: 8000 });
    const next = within(again).getByRole('button', { name: strings['importd.next'] });
    expect(next).toBeEnabled();
    expect(next).not.toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(next);
    expect(await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) })).toBeInTheDocument();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('Back over a changed tick asks first: Keep editing stays with the change, Discard goes back to the list; nothing is sent', async () => {
    const d = await openPicker();
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    expect(within(r).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked();
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    let ask = await screen.findByRole('alertdialog', { name: strings['importd.backAsk'] });
    expect(ask).toHaveTextContent(interpolate(strings['importd.backAskBody'], { name: 'atlas' }));
    expect(screen.queryByRole('dialog', { name: strings['importd.title'] })).toBeNull();
    await userEvent.click(within(ask).getByRole('button', { name: strings['importd.backKeep'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    const still = screen.getByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    expect(within(still).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked();
    expect(within(still).getByRole('checkbox', { name: /Lab/ })).toBeChecked();
    await userEvent.click(within(still).getByRole('button', { name: strings['importd.back'] }));
    ask = await screen.findByRole('alertdialog', { name: strings['importd.backAsk'] });
    await userEvent.click(within(ask).getByRole('button', { name: strings['importd.backDiscard'] }));
    const again = await screen.findByRole('dialog', { name: strings['importd.title'] });
    await waitFor(() => expect(within(again).getByRole('radio', { name: /atlas/ })).toBeChecked(), { timeout: 8000 });
    // The step opens again from the computer's realms: the dropped untick is gone.
    await userEvent.click(within(again).getByRole('button', { name: strings['importd.next'] }));
    const r2 = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    expect(within(r2).getByRole('checkbox', { name: /Personal/ })).toBeChecked();
    expect(realmSends).toEqual([]);
  }, 40000);

  const toRealms = async (state = 'emptyElsewhere') => {
    const d = await openPicker(state);
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const title = interpolate(strings['realmsd.title'], { name: 'atlas' });
    return { r: await screen.findByRole('dialog', { name: title }), title };
  };

  it('closing the import step right after Next asks nothing: the import realm was ticked for the person, not by them', async () => {
    const { title } = await toRealms();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull());
    expect(screen.queryByText(kitOverlay.discardAsk)).toBeNull();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('closing the import step asks over a changed tick, as Back does, even one that leaves the stored realms', async () => {
    // Unticking the import realm leaves exactly the computer's stored realms: still a change of this step, so Esc asks.
    const { r, title } = await toRealms();
    await userEvent.click(within(r).getByRole('checkbox', { name: /Lab/ }));
    await userEvent.keyboard('{Escape}');
    expect(await within(r).findByText(kitOverlay.discardAsk)).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: title })).toBe(r);
    await userEvent.click(within(r).getByRole('button', { name: kitOverlay.keepEditing }));
    // Every realm unticked: the close still asks, and Save still cannot send an empty set.
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    const save = within(r).getByRole('button', { name: strings['realmsd.save'] });
    expect(save.hasAttribute('disabled') || save.getAttribute('aria-disabled') === 'true').toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(await within(r).findByText(kitOverlay.discardAsk)).toBeInTheDocument();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('while a changed save is held, Back goes back at once (the change was sent) and no question shows, then or later', async () => {
    const { r } = await toRealms('emptyElsewhereLost');
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    await within(r).findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 });
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    expect(await screen.findByRole('dialog', { name: strings['importd.title'] }, { timeout: 8000 })).toBeInTheDocument();
    await new Promise((res) => setTimeout(res, 200));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('Back while the read after a hold is still out goes at once, and no question shows when that read answers', async () => {
    const { r, title } = await toRealms('emptyElsewhereLost');
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    // The hold ends elsewhere, unproved; the drawer's read is slow (and would find atlas moved: no proof).
    importLanded.read = { slow: [PERSONAL], ms: 1500 };
    await act(async () => { C.resetChanges(); });
    const now = screen.getByRole('dialog', { name: title });
    const back = await within(now).findByRole('button', { name: strings['importd.back'] });
    await waitFor(() => expect(within(now).queryByRole('button', { name: strings['held.check'] })).toBeNull());
    // The form is locked while that read is out: the tick is still the person's.
    expect(within(now).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked();
    await userEvent.click(back);
    expect(await screen.findByRole('dialog', { name: strings['importd.title'] }, { timeout: 500 })).toBeInTheDocument();
    await new Promise((res) => setTimeout(res, 2000));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: strings['importd.title'] })).toBeInTheDocument();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a read that moves the Save baseline never moves what Back compares: back to the opening ticks, Back goes at once', async () => {
    // atlas is listed in Personal; the read before Save finds it in Personal and Acme client (changed elsewhere).
    importLanded.read = [PERSONAL, ACME];
    const { r } = await toRealms();
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(within(r).getByRole('checkbox', { name: /Acme/ })).toBeChecked(), { timeout: 8000 });
    expect(realmSends).toEqual([]);
    await userEvent.click(within(r).getByRole('checkbox', { name: /Acme/ }));
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    expect(await screen.findByRole('dialog', { name: strings['importd.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('Back after a tick changed and changed back goes at once: the ticks are the ones the step opened with', async () => {
    const d = await openPicker();
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    await userEvent.click(within(r).getByRole('checkbox', { name: /Personal/ }));
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    expect(await screen.findByRole('dialog', { name: strings['importd.title'] })).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).toBeNull();
  }, 40000);

  it('a computer in no realm can be picked: Next ticks only this realm, and Save sends exactly it, once', async () => {
    const fjord = fixtureWorld.computers.find((c) => c.name === 'fjord')!;
    // The Realms drawer reads the pick's realms fresh: the fixture answers that read with no realm, as the list does.
    importLanded.read = [];
    const d = await openPicker();
    await userEvent.click(await within(d).findByRole('radio', { name: /^fjord\b/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'fjord' }) });
    expect(within(r).getByRole('checkbox', { name: /Lab/ })).toBeChecked();
    expect(within(r).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked();
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    expect(realmSends[0]!.id).toBe(fjord.id);
    expect((realmSends[0]!.body as { realm_ids: string[] }).realm_ids).toEqual([LAB]);
  }, 40000);

  it('a lost answer is held in the drawer, never shown as failed, and Save waits', async () => {
    const d = await openPicker('emptyElsewhereLost');
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    await waitFor(() => expect(within(r).getByRole('button', { name: strings['realmsd.save'] })).toBeDisabled(), { timeout: 8000 });
    // The drawer shows the hold (the realm-change Held card) in place of the form.
    expect(within(r).queryByRole('checkbox', { name: /Lab/ })).toBeNull();
    expect(within(r).queryByText(/didn.t go through/i)).toBeNull();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  const saveAtlas = async (state: string) => {
    const d = await openPicker(state);
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const title = interpolate(strings['realmsd.title'], { name: 'atlas' });
    const r = await screen.findByRole('dialog', { name: title });
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await waitFor(() => expect(realmSends).toHaveLength(1));
    return { r, title };
  };

  it('a lost answer that did go through: core\'s own read-back proves it and the drawer closes, with no press and one send', async () => {
    const { title } = await saveAtlas('emptyElsewhereLanded');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a lost answer proved only later: the hold stays until Check again reads it, then the drawer closes; one send', async () => {
    importLanded.shown = false;
    const { r, title } = await saveAtlas('emptyElsewhereLanded');
    const check = await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    importLanded.shown = true;
    await userEvent.click(check);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('Dismiss anyway on the hold keeps the drawer open on its form (the person says it did not go through)', async () => {
    const d = await openPicker('emptyElsewhereLost');
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const title = interpolate(strings['realmsd.title'], { name: 'atlas' });
    const r = await screen.findByRole('dialog', { name: title });
    await userEvent.click(within(r).getByRole('button', { name: strings['realmsd.save'] }));
    await userEvent.click(await within(r).findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    expect(await within(screen.getByRole('dialog', { name: title })).findByRole('checkbox', { name: /Lab/ }, { timeout: 8000 })).toBeInTheDocument();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('your own Dismiss is never read as proof: the drawer keeps its form even when the computer reads as the sent set', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    importLanded.read = [LAB, PERSONAL];
    await userEvent.click(await within(r).findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 }));
    await userEvent.click(await screen.findByRole('button', { name: strings['held.dismissGo'] }));
    expect(await within(screen.getByRole('dialog', { name: title })).findByRole('checkbox', { name: /Lab/ }, { timeout: 8000 })).toBeInTheDocument();
    await new Promise((res) => setTimeout(res, 500));
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a reopen whose fresh read fails offers Retry and keeps no earlier row pickable', async () => {
    let d = await openPicker('emptyElsewhere', [everyRealm]);
    expect(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 })).toBeInTheDocument();
    later = answers.refused(500, 'SERVER_ERROR');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['importd.title'] })).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: strings['zero.empty.import'] }));
    d = await screen.findByRole('dialog', { name: strings['importd.title'] });
    expect(await within(d).findByRole('button', { name: /retry|try again/i }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(d).queryByRole('radio')).toBeNull();
    expectPlainOff(d);
  }, 40000);

  it('a reopen whose fresh read is still on its way shows no earlier row and keeps Next off', async () => {
    let d = await openPicker('emptyElsewhere', [everyRealm]);
    await userEvent.click(await within(d).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    later = answers.slow(rowsOfEvery, 60_000);
    // Back from the realms step reads the list again (from here on no read is answered in time): the kept pick is not
    // named, and Next is plainly off, while that read is out.
    await userEvent.click(within(d).getByRole('button', { name: strings['importd.next'] }));
    const r = await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) });
    await userEvent.click(within(r).getByRole('button', { name: strings['importd.back'] }));
    d = await screen.findByRole('dialog', { name: strings['importd.title'] });
    await new Promise((res) => setTimeout(res, 300));
    expect(within(d).queryByRole('radio')).toBeNull();
    expect(d.textContent).not.toContain(interpolate(strings['importd.picked'], { name: 'atlas' }));
    expectPlainOff(d);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['importd.title'] })).toBeNull());
    await userEvent.click(screen.getByRole('button', { name: strings['zero.empty.import'] }));
    d = await screen.findByRole('dialog', { name: strings['importd.title'] });
    await new Promise((r) => setTimeout(r, 300));
    expect(within(d).queryByRole('radio')).toBeNull();
    expectPlainOff(d);
  }, 40000);

  it('a hold that ends without proof (freed in another view) is not proof: the drawer stays, its form starts from the realms read now', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    // Another tab's warned Dismiss: the shared hold is gone, nothing here proved the change.
    await act(async () => { C.resetChanges(); });
    const box = await within(screen.getByRole('dialog', { name: title })).findByRole('checkbox', { name: /Lab/ }, { timeout: 8000 });
    expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument();
    expect(box).toBeChecked();
    expect(within(screen.getByRole('dialog', { name: title })).getByRole('checkbox', { name: /Personal/ })).toBeChecked();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('after a hold ends unproved, a computer moved since gives the form its new baseline: nothing old is left to send', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = [LAB];
    await act(async () => { C.resetChanges(); });
    const d = screen.getByRole('dialog', { name: title });
    await waitFor(() => expect(within(d).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked(), { timeout: 8000 });
    expect(within(d).getByRole('checkbox', { name: /Lab/ })).toBeChecked();
    // The form equals what the computer has now: Save has nothing to send.
    expect(within(d).getByRole('button', { name: strings['realmsd.save'] })).toBeDisabled();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('after a hold ends unproved, a computer read that fails closes the drawer, with no claim and nothing sent again', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = 'fail';
    await act(async () => { C.resetChanges(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('while the read after an end is out, the form is locked: Save cannot send the proved set again', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = { slow: [LAB, PERSONAL], ms: 1500 };
    await act(async () => { C.resetChanges(); });
    const d = screen.getByRole('dialog', { name: title });
    const save = await within(d).findByRole('button', { name: strings['realmsd.save'] }, { timeout: 8000 });
    expect(save).toBeDisabled();
    await userEvent.click(save);
    expect(realmSends).toHaveLength(1);
    // The read shows exactly the sent set: proof, the drawer closes; still one send.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a read still out when the drawer closes and reopens on the same computer touches nothing in the new drawer', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = { slow: [LAB, PERSONAL], ms: 5000 };
    await act(async () => { C.resetChanges(); });
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    await userEvent.click(screen.getByRole('button', { name: strings['zero.empty.import'] }));
    const p = await screen.findByRole('dialog', { name: strings['importd.title'] });
    await userEvent.click(await within(p).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(p).getByRole('button', { name: strings['importd.next'] }));
    const again = await screen.findByRole('dialog', { name: title });
    // Past the old read's answer (5 s after it was sent).
    await new Promise((res) => setTimeout(res, 5500));
    expect(screen.getByRole('dialog', { name: title })).toBe(again);
    expect(within(again).getByRole('button', { name: strings['realmsd.save'] })).toBeEnabled();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a read naming one realm twice is not proof of two: the drawer stays on the realms it names', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = [LAB, LAB];
    await act(async () => { C.resetChanges(); });
    const d = screen.getByRole('dialog', { name: title });
    await waitFor(() => expect(within(d).getByRole('checkbox', { name: /Personal/ })).not.toBeChecked(), { timeout: 8000 });
    expect(within(d).getByRole('checkbox', { name: /Lab/ })).toBeChecked();
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a read whose realm list holds a non-id is no answer: the drawer closes with no claim, nothing sent again', async () => {
    const { r, title } = await saveAtlas('emptyElsewhereLost');
    await within(r).findByRole('button', { name: strings['held.check'] }, { timeout: 8000 });
    importLanded.read = 'malformed';
    await act(async () => { C.resetChanges(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: title })).toBeNull(), { timeout: 8000 });
    expect(realmSends).toHaveLength(1);
  }, 40000);

  it('a computer on a later page of the list is offered too, and its pick goes to the realms step', async () => {
    const more = await openPicker('emptyElsewhereMore');
    expect(await within(more).findByRole('radio', { name: /^borealis\b/ }, { timeout: 8000 })).toBeInTheDocument();
    await userEvent.click(await within(more).findByRole('radio', { name: /atlas/ }, { timeout: 8000 }));
    await userEvent.click(within(more).getByRole('button', { name: strings['importd.next'] }));
    expect(await screen.findByRole('dialog', { name: interpolate(strings['realmsd.title'], { name: 'atlas' }) })).toBeInTheDocument();
    expect(realmSends).toEqual([]);
  }, 40000);

  it('an unreadable list offers Retry and no computer', async () => {
    const down = await openPicker('emptyElsewhereDown');
    expect(await within(down).findByRole('button', { name: /retry|try again/i }, { timeout: 8000 })).toBeInTheDocument();
    expect(within(down).queryByRole('radio')).toBeNull();
    expectPlainOff(down);
  }, 40000);

  it('on All realms every computer already shows: no import offer', async () => {
    await renderPage(page, { path: '/computers', state: 'emptyElsewhere', realm: 'all' });
    await screen.findByText(strings['zero.empty.title'], undefined, { timeout: 8000 });
    expect(screen.queryByRole('button', { name: strings['zero.empty.import'] })).toBeNull();
  }, 40000);
});

// The subtitle is one line (no numbered steps), and Next sits in the drawer's own footer with Cancel.
describe('computers: the Add from another realm drawer', () => {
  it('says what to do in one line and puts Next and Cancel in its footer', async () => {
    const d = await openPicker();
    expect(strings['importd.lede']).not.toMatch(/\n|^1\./);
    expect(within(d).getByText(strings['importd.lede'])).toBeInTheDocument();
    expect(strings['importd.lede']).toMatch(/already ticked/);
    const footer = d.querySelector('footer');
    expect(footer).not.toBeNull();
    expectOff(within(footer as HTMLElement).getByRole('button', { name: strings['importd.next'] }));
    await userEvent.click(within(footer as HTMLElement).getByRole('button', { name: /^Cancel$/ }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: strings['importd.title'] })).toBeNull());
  }, 40000);
});
