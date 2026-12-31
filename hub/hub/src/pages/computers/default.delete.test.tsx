// Delete on the account's live default is guided (parts/DefaultSwitch.tsx DefaultDelete): read the candidates; a blocked
// switch or a delete the default could never get says why and offers no switch; else pick the new default (the first
// eligible row in API order preselected), make it the default, read again; a delete still blocked says why and stops;
// else the normal typed delete opens as its own confirmation. No eligible row: the brief's words and Get a computer.
// A 409 reads again. An expired default deletes directly. The DELETE's own codes read in the page's words.
// Dedicated fixtures (fixtures.ts defaultRules): cedar (Home base, the First project) is the default.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { answers } from '@core';
import type * as Kit from '@kit';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { pressIn } from './cards.testing';
import { computers, defaultRules, defaultSends, removeSends, resetFixtureServer, type DefaultWorld } from './fixtures';
import type { Computer } from './types';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ toasts: [] as string[] }));
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, showToast: (c: { title: string }) => (gate.toasts.push(c.title), 'toast') };
});

const id = (name: string) => computers.find((c) => c.name === name)!.id;
const CEDAR = id('cedar');
const show = (w: Partial<DefaultWorld> = {}, rows?: readonly Computer[]) =>
  renderPage(page, { path: '/computers', realm: 'all', rules: defaultRules({ defaultId: CEDAR, ...w }, rows) });
const pressDelete = (name: string) => pressIn(name, strings['menu.delete']);
const guided = async () => {
  await pressDelete('cedar');
  return screen.findByRole('dialog', { name: interpolate(strings['gdel.title'], { name: 'cedar' }) }, { timeout: 8000 });
};
const typed = (name: string) => screen.findByRole('alertdialog', { name: interpolate(strings['delete.title'], { name }) }, { timeout: 8000 });
const why = (code: string) => code === 'NO_BASE_FREE_SERVER' ? strings['mkdef.noBase'] : strings[`mkdef.why.${code}` as keyof typeof strings];
const block = (code: string) => strings[`delblock.${code}` as keyof typeof strings];
const BLOCKS = ['LAST_COMPUTER_ON_FREE_SERVER', 'SUBSERVER_DORMANT', 'COMPUTER_SERVER_MISSING', 'COMPUTER_QUARANTINED', 'COMPUTER_FINALIZING'] as const;
const SWITCH = ['NO_BASE_FREE_SERVER', 'DEFAULT_SUPPORT_REQUIRED', 'DEFAULT_BEING_PREPARED'] as const;

beforeEach(() => {
  resetFixtureServer();
  gate.toasts.length = 0;
});

describe('the guided delete of the default', () => {
  it('picks the new default (the first eligible, in API order, preselected), makes it, reads again, then the typed delete', async () => {
    await show();
    const d = await guided();
    const pick = await within(d).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    // Home base first (atlas, fjord); cedar itself and computers outside the First project are not offered.
    expect(within(pick).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['atlas', 'fjord']);
    expect(within(pick).getByRole('radio', { name: 'atlas' })).toBeChecked();
    await userEvent.click(within(pick).getByRole('radio', { name: 'fjord' }));
    const before = defaultSends.candidates;
    await userEvent.click(within(d).getByRole('button', { name: strings['gdel.go'] }));
    const del = await typed('cedar');
    expect(defaultSends.make).toEqual([id('fjord')]);
    expect(defaultSends.candidates).toBeGreaterThan(before);
    expect(gate.toasts).toEqual([interpolate(strings['mkdef.done'], { name: 'fjord' })]);
    // The typed delete is its own confirmation: nothing is deleted until the name is typed and Delete pressed.
    expect(removeSends).toEqual([]);
    expect(within(del).getByRole('textbox', { name: 'Type cedar to confirm' })).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: interpolate(strings['gdel.title'], { name: 'cedar' }) })).toBeNull();
  }, 40000);

  it.each(BLOCKS)('a default whose delete is blocked (%s) says why and offers no switch', async (code) => {
    await show({ deleteBlocked: { [CEDAR]: code } });
    const d = await guided();
    await waitFor(() => expect(d).toHaveTextContent(`${interpolate(strings['gdel.noDelete'], { name: 'cedar' })} ${block(code)}`), { timeout: 8000 });
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['gdel.go'] })).toBeNull();
    expect(defaultSends.make).toEqual([]);
  }, 30000);

  // Where the words name the next step, its button stands under them; the other three only ask to wait or for support.
  it('blocked because it is the free server\'s last computer: New computer opens the form', async () => {
    await show({ deleteBlocked: { [CEDAR]: 'LAST_COMPUTER_ON_FREE_SERVER' } });
    const d = await guided();
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.get'] }, { timeout: 8000 }));
    expect(await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(removeSends).toEqual([]);
  }, 30000);

  it('blocked because its server takes no changes: Open server leads to that server', async () => {
    const r = await show({ deleteBlocked: { [CEDAR]: 'SUBSERVER_DORMANT' } });
    const d = await guided();
    await userEvent.click(await within(d).findByRole('button', { name: strings['wall.server'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/computers/servers'));
    expect(screen.queryByRole('dialog', { name: interpolate(strings['gdel.title'], { name: 'cedar' }) })).toBeNull();
    expect(removeSends).toEqual([]);
  }, 30000);

  it.each(['COMPUTER_SERVER_MISSING', 'COMPUTER_QUARANTINED', 'COMPUTER_FINALIZING'])('blocked (%s): no button of either kind', async (code) => {
    await show({ deleteBlocked: { [CEDAR]: code } });
    const d = await guided();
    await waitFor(() => expect(d).toHaveTextContent(block(code)), { timeout: 8000 });
    for (const k of ['gdel.get', 'wall.server'] as const) expect(within(d).queryByRole('button', { name: strings[k] })).toBeNull();
  }, 30000);

  it.each(BLOCKS)('after the switch, a delete still blocked (%s) says why and stops: no typed delete', async (code) => {
    await show({ deleteBlockedAfter: { [CEDAR]: code } });
    const d = await guided();
    await userEvent.click(await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 }));
    await waitFor(() => expect(d).toHaveTextContent(`${interpolate(strings['gdel.after'], { name: 'cedar' })} ${block(code)}`), { timeout: 8000 });
    expect(defaultSends.make).toEqual([id('atlas')]);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(within(d).queryByRole('button', { name: strings['gdel.go'] })).toBeNull();
  }, 30000);

  it.each(SWITCH)('a blocked switch (%s) says why and offers no switch', async (code) => {
    await show({ switchBlocked: code });
    const d = await guided();
    await waitFor(() => expect(d).toHaveTextContent(`${strings['gdel.noSwitch']} ${why(code)}`), { timeout: 8000 });
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    expect(defaultSends.make).toEqual([]);
  }, 30000);

  it('no eligible computer: the only-computer words, and Get a computer', async () => {
    await show({ reasons: { [id('atlas')]: 'DEFAULT_COMPUTER_STATE', [id('fjord')]: 'DEFAULT_SERVER_NOT_ELIGIBLE' } });
    const d = await guided();
    await waitFor(() => expect(d).toHaveTextContent(strings['gdel.none']), { timeout: 8000 });
    expect(strings['gdel.none']).toBe('This is your only computer that can be the default. Create another computer, make it your default, then delete this one.');
    expect(within(d).queryByRole('radiogroup')).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: strings['gdel.get'] }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: interpolate(strings['gdel.title'], { name: 'cedar' }) })).toBeNull());
    // It opens the form for a new computer.
    expect(await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(defaultSends.make).toEqual([]);
  }, 30000);

  it('a 409 on the switch reads again and says why with what that read shows', async () => {
    await show({ make: [{ answer: answers.refused(409, 'COMPUTER_CHANGED_DURING_REQUEST'), reasons: { [id('atlas')]: 'DEFAULT_COMPUTER_STATE' } }] });
    const d = await guided();
    const go = await within(d).findByRole('button', { name: strings['gdel.go'] }, { timeout: 8000 });
    const before = defaultSends.candidates;
    await userEvent.click(go);
    expect(await within(d).findByText(why('COMPUTER_CHANGED_DURING_REQUEST'), {}, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(defaultSends.candidates).toBeGreaterThan(before));
    // The re-read no longer offers atlas: fjord is the only pick now, preselected.
    const pick = await within(d).findByRole('radiogroup', { name: strings['gdel.pick'] }, { timeout: 8000 });
    await waitFor(() => expect(within(pick).getAllByRole('radio').map((r) => r.closest('label')?.textContent)).toEqual(['fjord']));
    expect(within(pick).getByRole('radio', { name: 'fjord' })).toBeChecked();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(gate.toasts).toEqual([]);
  }, 30000);

  it('a candidates read that fails says so with a Try again; nothing is sent', async () => {
    await show({ candidates: 'fail' });
    const d = await guided();
    expect(await within(d).findByText(strings['gdel.unread'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: strings['gdel.retry'] })).toBeInTheDocument();
    expect(defaultSends.make).toEqual([]);
  }, 30000);
});

describe('deletes that are not guided', () => {
  it('an expired default deletes directly with the typed delete', async () => {
    const rows = computers.map((c) => (c.id === CEDAR ? { ...c, server_expired: true, server_expired_reason: 'Server rental ended' } : c));
    await show({ remove: answers.ok({}) }, rows);
    await pressDelete('cedar');
    const del = await typed('cedar');
    expect(screen.queryByRole('dialog', { name: interpolate(strings['gdel.title'], { name: 'cedar' }) })).toBeNull();
    await userEvent.type(within(del).getByRole('textbox', { name: 'Type cedar to confirm' }), 'cedar');
    await userEvent.click(within(del).getByRole('button', { name: strings['delete.go'] }));
    await waitFor(() => expect(removeSends.map((x) => x.id)).toEqual([CEDAR]));
    expect(defaultSends.make).toEqual([]);
  }, 30000);

  it.each([
    ['COMPUTER_IS_DEFAULT', 409, strings['delete.isDefault']],
    ['LAST_COMPUTER_ON_FREE_SERVER', 409, strings['delblock.LAST_COMPUTER_ON_FREE_SERVER']],
    ['COMPUTER_IS_DEFAULT', 403, strings['delete.isDefault']],
  ] as const)('a DELETE refused with %s (%d) reads in the page\'s words', async (code, status, words) => {
    await show({ remove: answers.refused(status, code) });
    await pressDelete('atlas');
    const del = await typed('atlas');
    await userEvent.type(within(del).getByRole('textbox', { name: 'Type atlas to confirm' }), 'atlas');
    await userEvent.click(within(del).getByRole('button', { name: strings['delete.go'] }));
    // COMPUTER_IS_DEFAULT disarms the typed confirm: its reason shows in its place (default.reopen.test.tsx).
    expect(await screen.findByText(words, {}, { timeout: 8000 })).toBeInTheDocument();
    expect(removeSends.map((x) => x.id)).toEqual([id('atlas')]);
  }, 30000);

  it('a typed delete refused because it is the free server\'s last computer: New computer opens the form, and nothing is sent again', async () => {
    await show({ remove: answers.refused(409, 'LAST_COMPUTER_ON_FREE_SERVER') });
    await pressDelete('atlas');
    const del = await typed('atlas');
    await userEvent.type(within(del).getByRole('textbox', { name: 'Type atlas to confirm' }), 'atlas');
    await userEvent.click(within(del).getByRole('button', { name: strings['delete.go'] }));
    const why = await screen.findByRole('dialog', { name: interpolate(strings['delete.title'], { name: 'atlas' }) }, { timeout: 8000 });
    expect(why).toHaveTextContent(strings['delblock.LAST_COMPUTER_ON_FREE_SERVER']);
    expect(within(why).queryByRole('textbox')).toBeNull();
    await userEvent.click(within(why).getByRole('button', { name: strings['gdel.get'] }));
    expect(await screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(removeSends).toHaveLength(1);
  }, 30000);
});
