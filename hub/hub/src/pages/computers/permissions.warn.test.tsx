// Vitest: a computer with no access rules shows it on its Permissions tab, from the tab bar: a warn icon, and a sentence
// (the tab's description, and its tip) that says an open computer asks you to trust every device and network that sees
// its address, DNS included, and to set access rules if you don't. A computer with rules, or whose access could not be
// checked, has none of it; a read newer than the list row that shows rules (a save made here, a project rule the list
// does not show yet) takes the warning off. Escape on the tip shuts the tip only, never the computer's detail. The
// padlock offers Set access rules only to a sign-in that may set them.
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers, resetAccess } from './fixtures';
import { access, handleOf, selOf } from './logic';
import page from './page';
import accStrings from './parts/AccessDrawer.strings.en.json';
import strings from './strings.en.json';
import { permissionsTesting, SLOW } from './permissions.testing';

const { openPermissions } = permissionsTesting({ renderPage, screen, userEvent, waitFor });

const open = computers.find((c) => access(c).state === 'open');
const ruled = computers.find((c) => access(c).state === 'set');
if (!open || !ruled) throw new Error('fixture computers with and without access rules');

const permTab = () => screen.findByRole('tab', { name: strings['tab.permissions'] }, SLOW);
const warned = (tab: HTMLElement) => tab.hasAttribute('aria-describedby') || tab.querySelector('svg') !== null;

describe('computers: the Permissions tab warns while there are no access rules', () => {
  beforeEach(() => resetAccess());

  it('no rules: a warn icon on the tab and the trust sentence as its description', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(open)}` });
    const tab = await permTab();
    expect(tab).toHaveAccessibleDescription(strings['tab.permissions.warn']);
    expect(tab.querySelector('svg')).not.toBeNull();
    expect(strings['tab.permissions.warn']).toMatch(/\btrust\b/);
    expect(strings['tab.permissions.warn']).toMatch(/\bDNS\b/);
    expect(strings['tab.permissions.warn']).toMatch(/set access rules/i);
  }, 40000);

  it('rules set: no icon, no description', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(ruled)}` });
    expect(warned(await permTab())).toBe(false);
  }, 40000);

  it('access that could not be checked: no warning either', async () => {
    const atlas = computers.find((c) => c.name === 'atlas')!;
    await renderPage(page, { path: `/computers?sel=${handleOf(atlas)}`, state: 'scopeUnknown' });
    expect(warned(await permTab())).toBe(false);
  }, 40000);

  it('the open rules read fresh keep the warning', async () => {
    const plain = await openPermissions(open);
    await within(plain).findByText(accStrings['acc.now.anyone'], undefined, { timeout: 30000 });
    expect(warned(await permTab())).toBe(true);
  }, 40000);

  it('a project rule the list does not show yet (a newer read) takes the warning off', async () => {
    const moved = await openPermissions(open, 'accessScopeMoved');
    await within(moved).findByText(accStrings['sum.projectToo'], undefined, { timeout: 30000 });
    await waitFor(() => expect(warned(screen.getByRole('tab', { name: strings['tab.permissions'] }))).toBe(false), SLOW);
  }, 80000);

  it('rules saved here (Only my IP, read back) take the warning off', async () => {
    const d = await openPermissions(open);
    await within(d).findByText(accStrings['acc.now.anyone'], undefined, { timeout: 30000 });
    expect(warned(await permTab())).toBe(true);
    await userEvent.click(within(d).getByRole('radio', { name: new RegExp(accStrings['acc.myIp']) }));
    await within(d).findByText(/Singapore/, undefined, SLOW);
    await userEvent.click(within(d).getByRole('button', { name: accStrings['acc.save'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: accStrings['acc.confirm.go'] }));
    await within(d).findByText(accStrings['acc.saved'], undefined, SLOW);
    await waitFor(() => expect(warned(screen.getByRole('tab', { name: strings['tab.permissions'] }))).toBe(false), SLOW);
  }, 80000);

  // Without the tip's own Escape, the key went on to the list-and-detail layout's Escape (ListDetailPage onDetailKey):
  // focus left the tab for the list, or the detail closed when the list was not shown. The tip takes it alone.
  it('Escape on the tip shuts the tip only: the computer stays open', async () => {
    const r = await renderPage(page, { path: `/computers?sel=${handleOf(open)}` });
    const overview = await screen.findByRole('tab', { name: strings['tab.overview'] }, SLOW);
    await userEvent.click(overview);
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await waitFor(() => expect(screen.getByRole('tab', { name: strings['tab.permissions'] })).toHaveFocus(), SLOW);
    expect(await screen.findByRole('tooltip', undefined, SLOW)).toHaveTextContent(strings['tab.permissions.warn']);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull(), SLOW);
    expect(screen.getByRole('tab', { name: strings['tab.permissions'] })).toHaveFocus();
    expect((r.router.state.location.search as Record<string, unknown>).sel).toBe(selOf(open));
  }, 40000);

  it('a sign-in that may not set rules: the padlock offers View access rules, never Set access rules', async () => {
    await renderPage(page, { path: `/computers?sel=${handleOf(open)}`, state: 'limited' });
    const lock = await screen.findByRole('button', { name: `Access of ${open.name}: ${strings['access.open']}` }, SLOW);
    await userEvent.click(lock);
    const pop = await screen.findByRole('dialog', { name: strings['access.title'] }, SLOW);
    expect(within(pop).getByRole('button', { name: strings['access.view'] })).toBeInTheDocument();
    expect(within(pop).queryByRole('button', { name: strings['access.setRules'] })).toBeNull();
  }, 40000);

  it('every language has the sentence, naming DNS', () => {
    const langs = import.meta.glob<{ default: Record<string, string> }>('./strings.*.json', { eager: true });
    expect(Object.keys(langs)).toHaveLength(12);
    for (const [file, m] of Object.entries(langs)) expect(m.default['tab.permissions.warn'], file).toContain('DNS');
  });
});
