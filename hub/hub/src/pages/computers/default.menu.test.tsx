// The account's default computer on the list: the Default badge (the owner's own live default only), the "Make default…"
// menu item (sign-in session under All realms only, fed by the candidates read, off with its reason in plain words),
// the static note in its place in a key session or a realm view (nothing read), and the confirm: the badge moves, a toast
// says so, the top bar's Current computer does not change, and a 409 reads the candidates again.
// Dedicated fixtures (fixtures.ts defaultRules): cedar is the default; the shared fixture world has none.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { answers } from '@core';
import type * as Core from '@core';
import type * as Kit from '@kit';
import { interpolate } from '@kit';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { cardOf as rowOf, menuOf } from './cards.testing';
import { computers, defaultRules, defaultSends, ownedBy, resetFixtureServer, type DefaultWorld } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ account: true, toasts: [] as string[] }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useCan: (right: string) => (right === 'account' ? gate.account : core.useCan(right as never)) };
});
vi.mock('@kit', async (orig) => {
  const kit = await orig<typeof Kit>();
  return { ...kit, showToast: (c: { title: string }) => (gate.toasts.push(c.title), 'toast') };
});

const id = (name: string) => computers.find((c) => c.name === name)!.id;
const CEDAR = id('cedar');
const closeMenu = () => userEvent.keyboard('{Escape}');
const show = (w: Partial<DefaultWorld> = {}, o: { realm?: string; rules?: Parameters<typeof renderPage>[1] extends infer R ? R extends { rules?: infer X } ? X : never : never } = {}) =>
  renderPage(page, { path: '/computers', realm: o.realm ?? 'all', rules: [...(o.rules ?? []), ...defaultRules({ defaultId: CEDAR, ...w })] });
const why = (code: string) => code === 'NO_BASE_FREE_SERVER' ? strings['mkdef.noBase'] : strings[`mkdef.why.${code}` as keyof typeof strings];

beforeEach(() => {
  resetFixtureServer();
  gate.account = true;
  gate.toasts.length = 0;
});
afterEach(() => {
  gate.account = true;
});

describe('the Default badge', () => {
  it('shows on the owner\'s own default only, in the row and in the detail head', async () => {
    await show();
    expect(within(await rowOf('cedar')).getByText(strings['default.chip'])).toBeInTheDocument();
    expect(within(await rowOf('atlas')).queryByText(strings['default.chip'])).toBeNull();
  }, 30000);

  it('is not shown on a default in a project someone else owns (a member\'s view)', async () => {
    await show({}, { rules: [ownedBy('f'.repeat(24), 0)] });
    await rowOf('atlas');
    expect(within(await rowOf('cedar')).queryByText(strings['default.chip'])).toBeNull();
  }, 30000);

  const headOf = async (name: string) => (await screen.findByRole('heading', { level: 1, name }, { timeout: 20000 })).closest('header') as HTMLElement;

  it('the detail head carries a Default tag whose tip says what it means', async () => {
    await renderPage(page, { path: '/computers?sel=cedar.00c3', realm: 'all', rules: defaultRules({ defaultId: CEDAR }) });
    const hd = await headOf('cedar');
    await userEvent.click(within(hd).getByRole('button', { name: new RegExp(`^${strings['default.chip']}`) }));
    expect(await screen.findByText(strings['default.tip'], {}, { timeout: 8000 })).toBeInTheDocument();
  }, 40000);

  it('the Current tag in the head keeps its own meaning, never the default\'s', async () => {
    await renderPage(page, { path: '/computers?sel=atlas.00a1', realm: 'all', rules: defaultRules({ defaultId: CEDAR }) });
    const hd = await headOf('atlas');
    expect(within(hd).queryByText(strings['default.chip'])).toBeNull();
    await userEvent.click(within(hd).getByRole('button', { name: new RegExp(`^${strings['current.label']}`) }));
    expect(await screen.findByText(strings['current.help'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByText(strings['default.help'])).toBeNull();
  }, 40000);
});

describe('Make default… in the menu', () => {
  it('a sign-in session under All realms: on for an eligible computer, none on the default itself', async () => {
    await show();
    const m = await menuOf('atlas');
    const item = await within(m).findByRole('menuitem', { name: strings['menu.makeDefault'] }, { timeout: 8000 });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled', 'true'));
    await closeMenu();
    const d = await menuOf('cedar');
    expect(within(d).queryByRole('menuitem', { name: strings['menu.makeDefault'] })).toBeNull();
    expect(defaultSends.candidates).toBeGreaterThan(0);
  }, 30000);

  // Every reason the API gives, on a different computer each, in two renders; an unknown code reads in general words.
  const groups: [string, Record<string, string>][] = [
    ['first', { atlas: 'DEFAULT_COMPUTER_STATE', fjord: 'DEFAULT_SERVER_NOT_ELIGIBLE', borealis: 'DEFAULT_NOT_IN_FIRST_PROJECT', ember: 'DEFAULT_SERVER_UNSUPPORTED', granite: 'COMPUTER_OPERATION_IN_PROGRESS' }],
    ['second', { atlas: 'COMPUTER_CHANGED_DURING_REQUEST', fjord: 'DEFAULT_BEING_PREPARED', borealis: 'NO_BASE_FREE_SERVER', ember: 'DEFAULT_SUPPORT_REQUIRED', granite: 'SOMETHING_NEW' }],
  ];
  it.each(groups)('each ineligible computer has the item off with its reason in plain words (%s)', async (_n, byName) => {
    await show({ reasons: Object.fromEntries(Object.entries(byName).map(([n, code]) => [id(n), code])) });
    for (const [name, code] of Object.entries(byName)) {
      const m = await menuOf(name);
      const item = await within(m).findByRole('menuitem', { name: new RegExp(`^${strings['menu.makeDefault']}`) }, { timeout: 8000 });
      const words = code === 'SOMETHING_NEW' ? strings['mkdef.why.other'] : code === 'DEFAULT_NOT_IN_FIRST_PROJECT' ? strings['menu.makeDefault.notFirst'] : why(code);
      await waitFor(() => expect(item).toHaveAccessibleDescription(words));
      expect(item).toHaveAttribute('aria-disabled', 'true');
      await closeMenu();
    }
  }, 60000);

  it('a blocked switch turns the item off on every computer with its why', async () => {
    await show({ switchBlocked: 'DEFAULT_SUPPORT_REQUIRED' });
    const item = await within(await menuOf('atlas')).findByRole('menuitem', { name: new RegExp(`^${strings['menu.makeDefault']}`) }, { timeout: 8000 });
    await waitFor(() => expect(item).toHaveAccessibleDescription(why('DEFAULT_SUPPORT_REQUIRED')));
  }, 30000);

  it('a candidates read that fails: the window says so, takes no yes, and Try again reads once more', async () => {
    await show({ candidates: 'fail' });
    const item = await within(await menuOf('atlas')).findByRole('menuitem', { name: new RegExp(`^${strings['menu.makeDefault']}`) }, { timeout: 8000 });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled', 'true'), { timeout: 8000 });
    await userEvent.click(item);
    const ask = await screen.findByRole('alertdialog', { name: interpolate(strings['mkdef.title'], { name: 'atlas' }) }, { timeout: 8000 });
    // Said once.
    await waitFor(() => expect(ask.textContent!.split(strings['mkdef.unread'])).toHaveLength(2), { timeout: 8000 });
    // What a yes would change is not known, so nothing is said about it.
    expect(ask).not.toHaveTextContent(interpolate(strings['mkdef.bodyNone'], { name: 'atlas' }));
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    expect(defaultSends.make).toEqual([]);
    const before = defaultSends.candidates;
    await userEvent.click(within(ask).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(defaultSends.candidates).toBeGreaterThan(before), { timeout: 8000 });
    expect(defaultSends.make).toEqual([]);
  }, 40000);

  it.each([
    ['a key session under All realms', false, 'all'],
    ['a sign-in session in a realm view', true, undefined],
  ] as const)('%s: no item, the static note instead, and nothing read', async (_n, account, realm) => {
    gate.account = account;
    await renderPage(page, { path: '/computers', ...(realm ? { realm } : {}), rules: defaultRules({ defaultId: CEDAR }) });
    const m = await menuOf('atlas');
    expect(within(m).queryByRole('menuitem', { name: strings['menu.makeDefault'] })).toBeNull();
    const note = within(m).getByRole('menuitem', { name: strings['default.noteLabel'] });
    expect(note).toHaveAttribute('aria-disabled', 'true');
    expect(note).toHaveAccessibleDescription(strings['default.noteHere']);
    await closeMenu();
    // Delete on the live default is off with where to go; nothing is sent.
    const d = await menuOf('cedar');
    const del = within(d).getByRole('menuitem', { name: new RegExp(strings['menu.delete']) });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveAccessibleDescription(strings['default.deleteElsewhere']);
    expect(defaultSends.candidates).toBe(0);
    expect(defaultSends.make).toEqual([]);
  }, 30000);
});

describe('Make default: the confirm', () => {
  const open = async (name: string) => {
    const item = await within(await menuOf(name)).findByRole('menuitem', { name: strings['menu.makeDefault'] }, { timeout: 8000 });
    await waitFor(() => expect(item).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(item);
    return screen.findByRole('alertdialog', { name: interpolate(strings['mkdef.title'], { name }) }, { timeout: 8000 });
  };

  it('says what moves; on success the badge moves, a toast says so, and Current stays where it was', async () => {
    await show();
    const ask = await open('fjord');
    expect(ask).toHaveTextContent(interpolate(strings['mkdef.body'], { old: 'cedar' }));
    expect(defaultSends.make).toEqual([]);
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 8000 });
    expect(defaultSends.make).toEqual([id('fjord')]);
    expect(gate.toasts).toEqual([interpolate(strings['mkdef.done'], { name: 'fjord' })]);
    await waitFor(async () => expect(within(await rowOf('fjord')).getByText(strings['default.chip'])).toBeInTheDocument(), { timeout: 8000 });
    expect(within(await rowOf('cedar')).queryByText(strings['default.chip'])).toBeNull();
    // atlas is the top bar's current computer before and after.
    expect(within(await rowOf('atlas')).getByText(strings['current.chip'])).toBeInTheDocument();
    expect(within(await rowOf('fjord')).queryByText(strings['current.chip'])).toBeNull();
  }, 30000);

  it('a 409 reads the candidates again and says why in its words', async () => {
    await show({ make: [{ answer: answers.refused(409, 'COMPUTER_OPERATION_IN_PROGRESS') }] });
    const ask = await open('fjord');
    const before = defaultSends.candidates;
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    expect(await within(ask).findByText(why('COMPUTER_OPERATION_IN_PROGRESS'), {}, { timeout: 8000 })).toBeInTheDocument();
    await waitFor(() => expect(defaultSends.candidates).toBeGreaterThan(before));
    expect(gate.toasts).toEqual([]);
    expect(within(await rowOf('cedar')).getByText(strings['default.chip'])).toBeInTheDocument();
  }, 30000);

  it('a 409 whose re-read shows the computer can no longer be the default turns the confirm off with why', async () => {
    await show({ make: [{ answer: answers.refused(409, 'DEFAULT_COMPUTER_STATE'), reasons: { [id('fjord')]: 'DEFAULT_COMPUTER_STATE' } }] });
    const ask = await open('fjord');
    await userEvent.click(within(ask).getByRole('button', { name: strings['mkdef.go'] }));
    const go = within(ask).getByRole('button', { name: strings['mkdef.go'] });
    await waitFor(() => expect(go).toHaveAccessibleDescription(why('DEFAULT_COMPUTER_STATE')), { timeout: 8000 });
    expect(go).toHaveAttribute('aria-disabled', 'true');
    expect(defaultSends.make).toEqual([id('fjord')]);
    // A second press sends nothing more.
    await userEvent.click(go);
    expect(defaultSends.make).toEqual([id('fjord')]);
  }, 30000);
});
