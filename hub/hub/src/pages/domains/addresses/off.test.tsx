// Vitest: the whole feature switched off. Without addresses nothing of it shows on Domains or
// in Jump to, and nothing more is asked; with some they show as off, to be turned off or deleted, and none can be made; an
// API from before them shows nothing and no error. Ports & aliases: programs/portstab.addresses.test.tsx. In the
// terminal: off.term.test.ts.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureRequest, type FixtureRule } from '@core';
import { DEEP } from 'virtual:hub-search-index';
import { resetFixtureServer } from '../fixtures';
import page from '../page';
import pageStrings from '../strings.en.json';
import { addressRoutes as routes } from './routes';
import strings from './strings.en.json';

vi.setConfig({ testTimeout: 60_000 });
afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const SLOW = { timeout: 20_000 };
const HOST = 'release-notes.hoody.link';
const say = (key: keyof typeof strings) => strings[key].replaceAll('{{host}}', HOST).replaceAll('{{domain}}', 'hoody.link');
/** Notes every request to a route and leaves the answer to the state. */
const noted = (route: (typeof routes)[keyof typeof routes], sent: FixtureRequest[]): FixtureRule => reply(route, answers.ok(null), { when: (req) => { sent.push(req); return false; } });
const open = (state: string, path: string, rules: FixtureRule[] = []) => renderPage(page, { path, state, rules });
const button = (scope: HTMLElement, name: string) => within(scope).getAllByRole('button', { name }).at(-1)!;

const nothingShows = () => {
  for (const text of [strings.title, strings.get, strings['empty.domains'], strings['both.have']]) expect(screen.queryByText(text)).toBeNull();
  expect(screen.queryByText(/link\.example/)).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: /Retry|Try again/ })).toBeNull();
};

describe('switched off, for an account without addresses', () => {
  it.each(['/domains', '/domains/addresses', '/domains/addresses?new=1', `/domains/addresses?address=${HOST}`])('%s is the page as it was, and no address is asked for', async (path) => {
    const lists: FixtureRequest[] = [];
    await open('addressesOff', path, [noted(routes.list, lists)]);
    expect(await screen.findByText(pageStrings['adr.empty'], undefined, SLOW)).toBeTruthy();
    nothingShows();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(lists).toHaveLength(0);
    // Nor is one offered where a new address is made.
    await userEvent.click(screen.getByRole('button', { name: pageStrings['adr.new'] }));
    const ways = await screen.findByRole('dialog', undefined, SLOW);
    expect(within(ways).getByText(pageStrings['eg.buy'])).toBeTruthy();
    expect(within(ways).queryByText(pageStrings['ways.free'])).toBeNull();
  });

  // Jump to lists the pages' commands and the places of its index, whatever the API has switched on.
  it('Jump to knows no place and no command of it', () => {
    const places = DEEP.filter((e) => [e.refs?.label, e.refs?.under, ...(e.refs?.words ?? [])].some((r) => r?.[0].includes('/addresses/')) || /^\/addresses/.test(e.to));
    expect(places).toEqual([]);
    const table = page.strings as Readonly<Record<string, string>>;
    const commands = (page.commands ?? []).map((c) => [table[c.label], c.to, ...(c.keywords ?? [])].join(' '));
    expect(commands.length).toBeGreaterThan(0);
    for (const c of commands) expect(c).not.toMatch(/free address|\/addresses/i);
  });
});

describe('switched off, for an account with addresses', () => {
  it('they show as switched off by Hoody, and no new one can be made', async () => {
    await open('addressesOffHave', '/domains/addresses');
    const table = await screen.findByRole('table', { name: strings.yours }, SLOW);
    const row = (await within(table).findByText(HOST, undefined, SLOW)).closest('tr') as HTMLElement;
    // Why opens from the word; no button promises to turn it on.
    await userEvent.click(within(row).getByRole('button', { name: strings['state.off'] }));
    expect(await screen.findByText(say('note.domainOff'), undefined, SLOW)).toBeTruthy();
    expect(within(row).queryByRole('button', { name: /^Turn on/ })).toBeNull();
    await userEvent.keyboard('{Escape}');
    // Nothing answers there now, so the name is no link and nothing says it keeps working. What it opens and its computer
    // are still there: those two lead to them, and no link of the row leads to the address.
    expect(within(row).getByText(HOST).closest('a')).toBeNull();
    for (const link of within(row).getAllByRole('link')) expect(link.getAttribute('href')).toMatch(/^#?\/(computers|programs|scripts)\b/);
    // On the page itself, not only as the reason of the button that is off.
    expect(screen.getByText(strings['need.domainsFull'], { ignore: '[hidden]' })).toBeTruthy();
    expect(screen.queryByText(new RegExp(strings['need.yoursKeep']))).toBeNull();
    expect(isOff(button(document.body, strings.get))).toBe(true);
  });

  it('one its owner had turned off says that it stays off after that, the others don\'t', async () => {
    await open('addressesOffHave', '/domains/addresses');
    const table = await screen.findByRole('table', { name: strings.yours }, SLOW);
    const rowOf = async (host: string) => (await within(table).findByText(host, undefined, SLOW)).closest('tr') as HTMLElement;
    await userEvent.click(within(await rowOf('status-page.hoody.link')).getByRole('button', { name: strings['state.off'] }));
    expect(await screen.findByText(`${say('note.domainOff')} ${strings['note.staysOff']}`, undefined, SLOW)).toBeTruthy();
    await userEvent.click(within(await rowOf(HOST)).getByRole('button', { name: strings['state.off'] }));
    expect(await screen.findByText(say('note.domainOff'), undefined, SLOW)).toBeTruthy();
    expect(screen.queryByText(new RegExp(strings['note.staysOff']))).toBeNull();
  });

  it('a link to the form opens it with nothing to send', async () => {
    const made: FixtureRequest[] = [];
    await open('addressesOffHave', '/domains/addresses?new=1', [noted(routes.create, made)]);
    const form = await screen.findByRole('dialog', { name: strings['new.title'] }, SLOW);
    const go = button(form, strings['new.go']);
    expect(isOff(go)).toBe(true);
    expect(form).toHaveTextContent(strings['need.domainsFull']);
    await userEvent.click(go);
    expect(made).toHaveLength(0);
  });

  it('one can be turned off and deleted, not turned on or changed', async () => {
    const changes: FixtureRequest[] = [];
    const deletes: FixtureRequest[] = [];
    await open('addressesOffHave', `/domains/addresses?address=${HOST}`, [noted(routes.update, changes), noted(routes.remove, deletes)]);
    const user = userEvent.setup();
    const edit = await screen.findByRole('dialog', { name: strings['edit.title'] }, SLOW);
    expect(edit).toHaveTextContent(`https://${HOST}/`);
    expect(edit).toHaveTextContent(say('note.domainOff'));
    expect(edit).not.toHaveTextContent(strings['note.staysOff']);
    expect(within(edit).queryByRole('button', { name: strings['act.on'] })).toBeNull();
    expect(isOff(button(edit, strings['edit.save']))).toBe(true);
    await user.click(button(edit, strings['act.off']));
    await user.click(button(await screen.findByRole('alertdialog', { name: say('off.title') }, SLOW), strings['act.off']));
    await waitFor(() => expect(within(edit).queryByRole('button', { name: strings['act.off'] })).toBeNull(), SLOW);
    expect(changes.map((r) => r.body)).toEqual([{ enabled: false }]);
    // Off by its owner too now, which it says, and still nothing to turn it on with.
    await waitFor(() => expect(edit).toHaveTextContent(`${say('note.domainOff')} ${strings['note.staysOff']}`), SLOW);
    expect(within(edit).queryByRole('button', { name: strings['act.on'] })).toBeNull();
    await user.click(button(edit, strings['act.delete']));
    await user.click(button(await screen.findByRole('alertdialog', { name: say('delete.title') }, SLOW), strings['act.delete']));
    await waitFor(() => expect(screen.queryByText(HOST)).toBeNull(), SLOW);
    expect(deletes).toHaveLength(1);
  });
});

describe('an API from before free addresses', () => {
  it.each(['/domains', '/domains/addresses'])('%s shows the domains, nothing of the addresses and no error', async (path) => {
    const lists: FixtureRequest[] = [];
    await open('addressesOldApi', path, [noted(routes.list, lists)]);
    expect((await screen.findAllByText('ada.dev', undefined, SLOW)).length).toBeGreaterThan(0);
    nothingShows();
    expect(lists).toHaveLength(0);
  });
});
