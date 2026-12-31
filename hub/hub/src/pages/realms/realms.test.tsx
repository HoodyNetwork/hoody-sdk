// The realms page as a person uses it: make one, move a computer, delete one that is held and one that is free. And the moves
// alone (move.ts): what is kept, what is never sent, and a lost answer.
import { beforeEach, describe, expect, it } from 'vitest';
import { fixtureWorld as W } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { OLD_REALM, realmSends, resetRealmsWorld, TWIN } from './fixtures';
import type { Io, PickRow } from './logic';
import { REALM_IDS_CHANGED } from './logic';
import { anyTracked, cameIn, checkMove, itemsOf, movedSet, runMove, stopMove } from './move';
import pickWords from '../../kit/pick/strings.en.json';
import { create, formWindow, liveCreate, named, T } from './new-realm.testkit';
import { usageIn, usageOf } from './reach';
import page from './page';
import strings from './strings.en.json';

const [HOME, ACME, LAB] = W.realms.map((r) => r.id) as [string, string, string];
const puts = () => realmSends.filter((x) => x.method === 'PUT');
beforeEach(() => resetRealmsWorld());

describe('moves', () => {
  const row = (realms: string[]): PickRow => ({ id: 'c1', name: 'atlas', project: '', server: '', status: 'running', realms });
  const io = (has: string[] | null, write: Io['writeRealms']): Io => ({
    setName: () => Promise.reject(new Error('not used')), readNames: () => Promise.resolve({}), setTint: () => undefined,
    readRealms: () => Promise.resolve(has), writeRealms: write, settleRealms: () => Promise.resolve('settled'), alive: () => true, refresh: () => Promise.resolve(),
  });

  it('keeps every other realm', () => {
    expect(movedSet(['a', 'b'], { from: 'a', to: 'c' })).toEqual(['b', 'c']);
    expect(movedSet(['a', 'b'], { to: 'b' })).toEqual(['a', 'b']);
  });
  it('never sends a computer into no realm', async () => {
    let sent = 0;
    const out = await runMove(itemsOf([row(['a'])]), { from: 'a' }, io(['a'], () => { sent++; return Promise.resolve({ outcome: 'done' } as never); }), () => undefined);
    expect(out[0]?.state).toBe('last');
    expect(sent).toBe(0);
  });
  it('sends nothing when the computer cannot be read, and says so when its realms changed meanwhile', async () => {
    expect((await runMove(itemsOf([row(['a'])]), { to: 'b' }, io(null, () => Promise.reject(new Error('sent'))), () => undefined))[0]?.state).toBe('unread');
    expect((await runMove(itemsOf([row(['a'])]), { to: 'b' }, io(['a'], () => Promise.resolve({ outcome: 'failed', code: REALM_IDS_CHANGED } as never)), () => undefined))[0]?.state).toBe('changed');
  });
  it('keeps a lost answer unknown until a read proves it', async () => {
    expect((await runMove(itemsOf([row(['a'])]), { to: 'b' }, io(['a'], () => Promise.resolve({ outcome: 'unknown' } as never)), () => undefined))[0]?.state).toBe('unknown');
  });

  /** A computer whose first change is lost; `now` is what a read shows, `held` whether the lost send is still tracked. */
  const lostRig = (over: Partial<Io> = {}) => {
    const rig = { now: ['a'], held: true, sends: 0, settles: [] as string[] };
    const x: Io = {
      ...io(null, () => { rig.sends++; return Promise.resolve((rig.sends === 1 ? { outcome: 'unknown', hold: 'h1' } : { outcome: 'done' }) as never); }),
      readRealms: () => Promise.resolve(rig.now),
      settleRealms: (_c, _set, how, hold) => { rig.settles.push(`${how}:${hold ?? ''}`); rig.held = false; return Promise.resolve('settled'); },
      ...over,
    };
    return { rig, x };
  };
  const plan = { from: 'a', to: 'b' };
  it('Check again ends in "not changed" and sends nothing; the next send frees the lost one before it goes', async () => {
    const { rig, x } = lostRig();
    const seen = await checkMove(await runMove(itemsOf([row(['a'])]), plan, x, () => undefined), x);
    expect(seen[0]?.state).toBe('same');
    expect([rig.sends, rig.settles]).toEqual([1, []]);
    expect((await runMove(seen, plan, x, () => undefined))[0]?.state).toBe('done');
    expect([rig.sends, rig.settles]).toEqual([2, ['dismiss:h1']]);
  });
  it('Check again takes the change as done when other realms came in beside it', async () => {
    const { rig, x } = lostRig();
    const lost = await runMove(itemsOf([row(['a'])]), plan, x, () => undefined);
    rig.now = ['b', 'z'];
    expect((await checkMove(lost, x))[0]?.state).toBe('done');
    expect([rig.sends, rig.settles]).toEqual([1, ['dismiss:h1']]);
  });
  it('a change that is there is done only once its tracking has ended; one that is kept can be tried again and is not sent twice', async () => {
    let answer: 'kept' | 'settled' = 'kept';
    const { rig, x } = lostRig({ settleRealms: () => Promise.resolve(answer) });
    const lost = await runMove(itemsOf([row(['a'])]), plan, x, () => undefined);
    rig.now = ['b'];
    const kept = await checkMove(lost, x);
    expect([kept[0]?.state, kept[0]?.hold, anyTracked(kept)]).toEqual(['kept', 'h1', true]);
    expect((await runMove(kept, plan, x, () => undefined))[0]?.state).toBe('kept');
    answer = 'settled';
    expect((await stopMove(kept, x))[0]?.state).toBe('stopped');
    expect((await runMove(kept, plan, x, () => undefined))[0]?.state).toBe('done');
    expect(rig.sends).toBe(1);
  });
  it('sends nothing more while the lost send cannot be freed, and says who holds it', async () => {
    for (const [answer, state] of [['kept', 'kept'], ['other', 'elsewhere']] as const) {
      const { rig, x } = lostRig({ settleRealms: () => Promise.resolve(answer) });
      const lost = await runMove(itemsOf([row(['a'])]), plan, x, () => undefined);
      expect((await runMove(await checkMove(lost, x), plan, x, () => undefined))[0]?.state).toBe(state);
      expect((await stopMove(lost, x))[0]?.state).toBe(state);
      expect(rig.sends).toBe(1);
    }
  });
  it("another page's unread change is never called this one's lost answer", async () => {
    const { x } = lostRig({ writeRealms: () => Promise.resolve({ outcome: 'unknown', hold: 'h9', other: true }) });
    const [it0] = await runMove(itemsOf([row(['a'])]), plan, x, () => undefined);
    expect([it0?.state, it0?.sent]).toEqual(['elsewhere', undefined]);
  });
  it('Stop tracking frees the lost send by its own token and sends nothing', async () => {
    const { rig, x } = lostRig();
    const left = await stopMove(await runMove(itemsOf([row(['a'])]), plan, x, () => undefined), x);
    expect([left[0]?.state, left[0]?.sent, rig.sends, rig.settles]).toEqual(['stopped', undefined, 1, ['dismiss:h1']]);
  });
  it('before a second press a computer that came in meanwhile counts, one already moved does not', () => {
    const [a, b] = [{ id: 'a', name: 'a', state: 'done' as const }, { id: 'b', name: 'b', state: 'same' as const }];
    expect(cameIn(2, 2, null)).toBe(false);
    expect(cameIn(3, 2, null)).toBe(true);
    expect(cameIn(1, 2, [a, b])).toBe(false);
    expect(cameIn(2, 2, [a, b])).toBe(true);
  });

  it('tells two computers of one name apart, and only those', () => {
    const at = (id: string, name: string, server: string): PickRow => ({ ...row(['a']), id, name, server, project: 'Web' });
    expect(itemsOf([at('1', 'dev', 'north'), at('2', 'dev', 'south'), at('3', 'atlas', 'north')]).map((i) => i.where)).toEqual(['north, Web', 'south, Web', undefined]);
  });
});

describe('the page', () => {
  it('lists every realm with its computers', async () => {
    await renderPage(page, { path: '/realms' });
    const list = await screen.findByRole('list', { name: strings['all.list'] }, { timeout: T });
    for (const r of W.realms) expect(within(list).getByRole('heading', { name: r.name })).toBeInTheDocument();
    expect(await within(list).findByText('atlas', undefined, { timeout: T })).toBeInTheDocument();
  });

  it('makes a realm from one window: the name is saved once', async () => {
    await renderPage(page, { path: '/realms/new' });
    await named('Studio');
    await create();
    await waitFor(() => expect(puts()).toHaveLength(1), { timeout: T });
    expect(JSON.stringify(puts()[0]?.body)).toContain('Studio');
  });

  it('takes a computer out of one realm and into another in one write', async () => {
    await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas` });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    await userEvent.click(within(win).getByRole('radio', { name: new RegExp(strings['move.move']) }));
    await userEvent.click(within(win).getByRole('button', { name: new RegExp(strings['move.to']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Lab/ }, { timeout: T }));
    await userEvent.click(within(win).getByRole('button', { name: strings['move.goMove'] }));
    await waitFor(() => expect(puts()).toHaveLength(1), { timeout: T });
    expect(puts()[0]?.body).toMatchObject({ realm_ids: [LAB], expected_realm_ids: [HOME] });
  });

  const moveToLab = async (win: HTMLElement) => {
    await userEvent.click(within(win).getByRole('radio', { name: new RegExp(strings['move.move']) }));
    await userEvent.click(within(win).getByRole('button', { name: new RegExp(strings['move.to']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Lab/ }, { timeout: T }));
    await userEvent.click(within(win).getByRole('button', { name: strings['move.goMove'] }));
  };

  it('two computers of one name: the menu of the second moves the second, and the window says where it is', async () => {
    await renderPage(page, { path: `/realms/${HOME}`, state: 'twins' });
    const menus = await screen.findAllByRole('button', { name: strings['one.menu'].replace('{{name}}', 'atlas') }, { timeout: T });
    expect(menus).toHaveLength(2);
    await userEvent.click(menus[1]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(strings['one.move']) }, { timeout: T }));
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    expect(within(win).getByText(/Calm Falcon.*Second project/)).toBeInTheDocument();
    await moveToLab(win);
    await waitFor(() => expect(puts()).toHaveLength(1), { timeout: T });
    expect(puts()[0]?.path).toContain(TWIN);
  });

  it('a link that names a computer by its name opens nothing when the name stands twice', async () => {
    await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas`, state: 'twins' });
    expect(await screen.findAllByRole('button', { name: strings['one.menu'].replace('{{name}}', 'atlas') }, { timeout: T })).toHaveLength(2);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('a lost answer ends: Check again finds nothing changed, and the same button sends it once more', async () => {
    await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas`, state: 'computerLostOnce' });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    await moveToLab(win);
    await userEvent.click(await within(win).findByRole('button', { name: strings['items.check'] }, { timeout: T }));
    expect(await within(win).findByText(strings['move.state.same'], undefined, { timeout: T })).toBeInTheDocument();
    expect(puts()).toHaveLength(1);
    await userEvent.click(within(win).getByRole('button', { name: strings['move.goMove'] }));
    await waitFor(() => expect(puts()).toHaveLength(2), { timeout: T });
    expect(puts()[1]?.body).toMatchObject({ realm_ids: [LAB], expected_realm_ids: [HOME] });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: T });
  });

  it('a lost answer can be let go: Stop tracking asks first, sends nothing, and the computer can be moved again', async () => {
    await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas`, state: 'computerLostOnce' });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    await moveToLab(win);
    await userEvent.click(await within(win).findByRole('button', { name: strings['move.stop'] }, { timeout: T }));
    const ask = await screen.findByRole('alertdialog', { name: strings['move.stopTitle'] }, { timeout: T });
    await userEvent.click(within(ask).getByRole('button', { name: strings['move.stop'] }));
    expect(await screen.findByText(strings['move.state.stopped'], undefined, { timeout: T })).toBeInTheDocument();
    expect(puts()).toHaveLength(1);
    await userEvent.click(await screen.findByRole('button', { name: strings['move.goMove'] }, { timeout: T }));
    await waitFor(() => expect(puts()).toHaveLength(2), { timeout: T });
  });

  it('a realm made over the move window: Enter creates it, and while its name may have gone through Esc asks before it closes', async () => {
    await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas`, state: 'nameLost' });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    await userEvent.click(within(win).getByRole('button', { name: new RegExp(strings['move.to']) }));
    await userEvent.click(await screen.findByRole('button', { name: pickWords['realm.new'] }, { timeout: T }));
    await formWindow();
    await liveCreate();
    await named('Studio{Enter}');
    await screen.findByRole('button', { name: /check again/i }, { timeout: T });
    const asked = () => screen.findByRole('alertdialog', { name: strings['leave.title'] }, { timeout: T });
    await userEvent.keyboard('{Escape}');
    await userEvent.click((await asked()).querySelector('[data-dialog-cancel]') as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: T });
    expect(screen.getByRole('button', { name: /check again/i })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(within(await asked()).getByRole('button', { name: strings['leave.go'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /check again/i })).toBeNull(), { timeout: T });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', { name: strings['move.goAlso'] })).toBeInTheDocument();
    expect(puts()).toHaveLength(1);
  });

  it.each(['its own Cancel', 'another address of this page'])('a realm picked for a computer is not lost without a question, and it comes once: %s', async (how) => {
    const { router } = await renderPage(page, { path: `/realms/${HOME}?win=move&c=atlas` });
    const win = await screen.findByRole('dialog', undefined, { timeout: T });
    await userEvent.click(within(win).getByRole('button', { name: new RegExp(strings['move.to']) }));
    await userEvent.click(await screen.findByRole('option', { name: /Lab/ }, { timeout: T }));
    if (how === 'its own Cancel') await userEvent.click(within(win).getByRole('button', { name: 'Cancel' }));
    else void router.navigate({ href: `/realms/${HOME}` } as never);
    await userEvent.click(await screen.findByRole('button', { name: 'Discard' }, { timeout: T }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), { timeout: T });
    expect(screen.queryByText('Discard changes?')).toBeNull();
    expect(puts()).toEqual([]);
  });

  it('does not delete a realm that still holds something, and names it', async () => {
    await renderPage(page, { path: `/realms/${ACME}?win=delete` });
    const win = await screen.findByRole('alertdialog', undefined, { timeout: T });
    expect(await within(win).findByText('2 Vault entries', undefined, { timeout: T })).toBeInTheDocument();
    await userEvent.click(within(win).getByRole('button', { name: strings['one.delete'] }));
    expect(puts()).toHaveLength(0);
  });

  it('moves the computer that is only in the realm before it clears the name', async () => {
    await renderPage(page, { path: `/realms/${OLD_REALM}?win=delete`, state: 'removableWith' });
    const win = await screen.findByRole('alertdialog', undefined, { timeout: T });
    await userEvent.click(await within(win).findByRole('button', { name: new RegExp(strings['delete.moveTo_one']) }, { timeout: T }));
    await userEvent.click(await screen.findByRole('option', { name: /Lab/ }, { timeout: T }));
    await userEvent.click(within(win).getByRole('button', { name: strings['one.delete'] }));
    await waitFor(() => expect(puts()).toHaveLength(2), { timeout: T });
    expect(puts()[0]?.body).toMatchObject({ realm_ids: [LAB], expected_realm_ids: [OLD_REALM] });
    expect(JSON.stringify(puts()[1]?.body)).not.toContain('Old prototype');
  });

  it('a realm the counts do not list is empty; counts that lack a listed realm, or are missing, prove nothing', () => {
    const one = { computers: 1, projects: 0, servers: 0, auth_tokens: 0 };
    const read = usageOf({ data: { realm_ids: [HOME], usage: { [HOME]: one }, total: 1 } });
    expect(usageIn(read, HOME)?.computers).toBe(1);
    expect(usageIn(read, OLD_REALM)).toEqual({ computers: 0, projects: 0, servers: 0, keys: 0 });
    expect(usageIn(undefined, OLD_REALM)).toBeNull();
    expect(() => usageOf({ data: { realm_ids: [HOME, ACME], usage: { [HOME]: one } } })).toThrow();
    expect(() => usageOf({ data: { realm_ids: [HOME] } })).toThrow();
  });

  // As the API answers: a realm with only a name is not in the list of counts.
  it('deletes a free realm by clearing its name', async () => {
    await renderPage(page, { path: `/realms/${OLD_REALM}?win=delete`, state: 'removable' });
    const win = await screen.findByRole('alertdialog', undefined, { timeout: T });
    const go = within(win).getByRole('button', { name: strings['one.delete'] });
    await waitFor(() => expect(go).toBeEnabled(), { timeout: T });
    await userEvent.click(go);
    await waitFor(() => expect(puts()).toHaveLength(1), { timeout: T });
    expect(JSON.stringify(puts()[0]?.body)).not.toContain('Old prototype');
  });
});
