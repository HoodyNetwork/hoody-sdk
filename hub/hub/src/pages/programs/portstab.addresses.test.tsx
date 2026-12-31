// Programs > Ports & aliases: the computer's free addresses beside its aliases. Only the person's own open web apps offer
// "Give it an address"; it opens the create form with this computer and that app picked. Where the API has no free
// addresses the tab is as before.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, probeRoute, reply } from '@core';
import { addressStates, addressStrings, resetAddressFixtures } from '../domains/fixtures.links';
import page from './page';
import { linkWhoStrings as whoWords } from '../computers/fixtures.links';
import strings from './strings.en.json';

// The tab as a terminal shows it: in the browser ?tab=ports leads to the computer's own place (portsMoved.test.tsx).
vi.mock('./portsMoved', () => ({ portsMoved: () => false }));

vi.setConfig({ testTimeout: 60_000 });
const PATH = '/programs?tab=ports';
const SLOW = { timeout: 20_000 };
afterEach(() => { cleanup(); resetAddressFixtures(); });

const menuOf = async (port: string) => {
  const table = await screen.findByRole('table', { name: strings['pa.ports.title'] }, SLOW);
  const row = (await within(table).findByText(port, undefined, SLOW)).closest('tr') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
  return screen.findByRole('menu', undefined, SLOW);
};
/** Its accessible name ends with the "…" of an action that opens something. */
const giveOn = (port: number) => `${addressStrings.giveName.replace('{{port}}', String(port))}…`;

describe('Ports & aliases: free addresses', () => {
  it('lists the computer\'s addresses between its ports and its aliases', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses' });
    const section = await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    expect(await within(section).findByText('release-notes.hoody.link', undefined, SLOW)).toBeInTheDocument();
    // On another computer: not in this one's list.
    expect(within(section).queryByText('signup-form.hoody.link')).toBeNull();
    const heads = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    const at = heads.indexOf(addressStrings.title);
    expect(at).toBeGreaterThan(heads.indexOf(strings['pa.ports.title']));
    expect(at).toBeLessThan(heads.length - 1);
  });

  it('gives an open web app an address: the form has this computer and that app', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses' });
    await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    const menu = await menuOf('8001');
    await userEvent.click(within(menu).getByRole('menuitem', { name: giveOn(8001) }));
    const form = await screen.findByRole('dialog', { name: addressStrings['new.title'] }, SLOW);
    expect(await within(form).findByText(`${addressStrings['new.subHere'].replace('{{name}}', 'atlas')} ${whoWords.anyone}`)).toBeInTheDocument();
    await waitFor(() => expect(within(form).getByRole('button', { name: new RegExp(addressStrings['f.opens']) })).toHaveTextContent('8001'), SLOW);
  });

  it('is offered on no program of Hoody\'s own', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses' });
    await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    const menu = await menuOf('4100');
    expect(within(menu).getAllByRole('menuitem').length).toBeGreaterThan(0);
    expect(within(menu).queryByRole('menuitem', { name: giveOn(4100) })).toBeNull();
  });

  it('says why an app on a port of a built-in program can have none', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses' });
    await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    const menu = await menuOf('8501');
    const give = within(menu).getByRole('menuitem', { name: new RegExp(`^${addressStrings.giveName.replace('{{port}}', '8501')}`) });
    expect(give).toHaveAttribute('aria-disabled', 'true');
    expect(menu).toHaveTextContent(addressStrings['f.portReserved']);
  });

  it('with every domain closed to new ones the list stays, and the action says why it is off', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses', rules: addressStates.noNew as never });
    const section = await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    expect(await within(section).findByText('release-notes.hoody.link', undefined, SLOW)).toBeInTheDocument();
    const menu = await menuOf('8001');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${addressStrings.giveName.replace('{{port}}', '8001')}`) })).toHaveAttribute('aria-disabled', 'true');
    expect(menu).toHaveTextContent(addressStrings['need.domainsFull']);
  });

  it('switched off as a whole, the computer\'s own show as off and can be turned off and deleted, with no new one', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses-off' });
    const section = await screen.findByRole('table', { name: addressStrings.title }, SLOW);
    const row = (await within(section).findByText('release-notes.hoody.link', undefined, SLOW)).closest('tr') as HTMLElement;
    expect(row).toHaveTextContent(addressStrings['note.domainOff'].replace('{{domain}}', 'hoody.link'));
    // On the page itself, not only as the reason of the button that is off.
    expect(screen.getByText(addressStrings['need.domainsFull'], { ignore: '[class*="reasonHidden"]' })).toBeInTheDocument();
    await userEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    const own = await screen.findByRole('menu', undefined, SLOW);
    for (const act of [addressStrings['act.off'], addressStrings['act.delete']]) expect(within(own).getByRole('menuitem', { name: `${act}…` })).not.toHaveAttribute('aria-disabled', 'true');
    expect(within(own).queryByRole('menuitem', { name: addressStrings['act.on'] })).toBeNull();
    await userEvent.keyboard('{Escape}');
    const menu = await menuOf('3000');
    expect(within(menu).getByRole('menuitem', { name: new RegExp(`^${addressStrings.giveName.replace('{{port}}', '3000')}`) })).toHaveAttribute('aria-disabled', 'true');
  });

  const projects = (owner: string) => reply(probeRoute, answers.ok({ data: { projects: fixtureWorld.projects.map((p) => ({ id: p.id, user_id: owner })) } }));
  it('in a project shared with this account neither the section nor the action shows: only its owner can', async () => {
    await renderPage(page, { path: PATH, state: 'ports-addresses', rules: [projects('f'.repeat(24))] });
    await screen.findByRole('table', { name: strings['pa.ports.title'] }, SLOW);
    await waitFor(() => expect(screen.queryByText(addressStrings.title)).toBeNull(), SLOW);
    expect(within(await menuOf('8001')).queryByRole('menuitem', { name: giveOn(8001) })).toBeNull();
    expect(screen.queryByText('release-notes.hoody.link')).toBeNull();
  });
  it.each([
    ['its owner is this account', projects(fixtureWorld.account.id)],
    ['its owner could not be read', reply(probeRoute, answers.pending5xx(503))],
  ])('both show when %s', async (_, rule) => {
    await renderPage(page, { path: PATH, state: 'ports-addresses', rules: [rule] });
    expect(await screen.findByRole('table', { name: addressStrings.title }, SLOW)).toBeInTheDocument();
    expect(within(await menuOf('8001')).getByRole('menuitem', { name: giveOn(8001) })).toBeInTheDocument();
  });

  // Commands show in Jump to whatever the API has switched on (Domains' half: domains/addresses/off.test.tsx).
  it('no command of the page names them', () => {
    const table = page.strings as Readonly<Record<string, string>>;
    const commands = (page.commands ?? []).map((c) => [table[c.label], c.to, ...(c.keywords ?? [])].join(' '));
    expect(commands.length).toBeGreaterThan(0);
    for (const c of commands) expect(c).not.toMatch(/free address|\/addresses/i);
  });

  it.each([
    ['switched off, with none there', { state: 'ports-addresses-off-none' }],
    ['on an API without them', { rules: addressStates.old as never }],
  ])('%s neither the section nor the action shows, and no error', async (_, opts) => {
    await renderPage(page, { path: PATH, ...opts });
    const menu = await menuOf('3000');
    expect(within(menu).queryByRole('menuitem', { name: giveOn(3000) })).toBeNull();
    expect(screen.queryByText(addressStrings.title)).toBeNull();
    expect(screen.queryByText(addressStrings.get)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
