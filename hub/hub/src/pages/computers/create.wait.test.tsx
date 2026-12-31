// Get a computer while its list of servers does not answer: "Loading servers…" has an end. The form then says that they could not be
// loaded, with Try again; an answer that comes after all still brings the server, and nothing is ever called "no server" before one.
// And the list is read again whenever the account's server became ready, also where only its room says so.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, setupFixtures, type FixtureRule } from '@core';
import { openList } from './create.testkit';
import { placeWait } from './data';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 20000 };
const project = reply(routes.projects, answers.ok({ data: { projects: [{ id: 'd'.repeat(24), alias: 'Default', color: '#3b82f6', realm_ids: [], is_default: true }], pagination: { total: 1, page: 1, limit: 100, totalPages: 1 } } }));
const READY = [{ id: 'r1', status: 'active', server: { id: 's1', name: 'n12', is_vm: false } }];
/** The free server as a named realm lists it: without its room. */
const SLICE = [{ id: 'r1', status: 'active', is_free_tier: true, server: { id: 's2', name: 'ash-3', is_vm: true } }];

async function open(rules: FixtureRule[]) {
  await renderPage(page, { path: '/computers?get=1', state: 'eligible', rules: [...rules, project], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  return screen.findByRole('dialog', { name: strings['create.title'] }, { timeout: 30000 });
}
/** The one server there is stands in the field as the choice. */
const chosen = async (d: HTMLElement) => {
  const list = await openList(d, strings['field.server']);
  await waitFor(() => expect(within(list).getByRole('option')).toHaveAttribute('aria-selected', 'true'), WAIT);
  await userEvent.keyboard('{Escape}');
};
const failed = (d: HTMLElement) => within(d).findByText(strings['create.serversFail'], {}, WAIT);
const none = (d: HTMLElement) => [strings['create.noServers'], strings['create.needServer']].some((w) => d.textContent?.includes(w));

/** The list of servers: while `silent` a read of it never answers, and `late()` answers the ones that wait. */
function servers(rows: () => unknown[]) {
  const s = { silent: true, reads: 0, late: () => {} };
  const held = new Promise<void>((res) => { s.late = res; });
  return { s, rule: reply(routes.servers, async () => { s.reads += 1; if (s.silent) await held; return answers.ok({ data: rows() }); }) };
}

const was = placeWait.ms;
beforeEach(() => { placeWait.ms = 500; });
afterEach(() => { placeWait.ms = was; });

describe('Get a computer while the servers do not answer', () => {
  it('as it opens: loading, then "could not load" with Try again, which reads them again and brings the server', async () => {
    placeWait.ms = 5000; // long enough to see "Loading servers…" on a slow computer too
    const list = servers(() => READY);
    const d = await open([list.rule]);
    await within(d).findAllByText(strings['create.waitServers'], {}, WAIT);
    await failed(d);
    expect(none(d)).toBe(false);
    const go = within(d).getByRole('button', { name: strings['create.go'] });
    expect(go).toHaveAttribute('aria-disabled', 'true');
    // Pressed while they still do not answer: loading once more, and the same end.
    await userEvent.click(within(d).getByRole('button', { name: strings['create.serverRetry'] }));
    await within(d).findAllByText(strings['create.waitServers'], {}, WAIT);
    await failed(d);
    list.s.silent = false;
    list.s.late();
    await userEvent.click(within(d).getByRole('button', { name: strings['create.serverRetry'] }));
    await chosen(d);
    expect(within(d).queryByText(strings['create.serversFail'])).toBeNull();
  }, 60000);

  it('an answer that comes after that still brings the server, with nothing pressed', async () => {
    const list = servers(() => READY);
    const d = await open([list.rule]);
    await failed(d);
    list.s.late();
    await chosen(d);
    expect(within(d).queryByText(strings['create.serversFail'])).toBeNull();
  }, 60000);

  it('the server is ready on a return to the window and the list stays silent: the same end, never "no server"', async () => {
    const list = servers(() => READY);
    let ready = false;
    let after = 0;
    const d = await open([
      reply(routes.servers, async () => {
        if (!ready) return answers.ok({ data: [] });
        after += 1;
        // The setup read hears of the server; the page's own list stays silent.
        if (after > 1 && list.s.silent) await new Promise(() => {});
        return answers.ok({ data: READY });
      }),
      ...setupFixtures('replacing', { full: true }),
    ]);
    await waitFor(() => expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull(), WAIT);
    ready = true;
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    await failed(d);
    expect(none(d)).toBe(false);
    list.s.silent = false;
    await userEvent.click(within(d).getByRole('button', { name: strings['create.serverRetry'] }));
    await chosen(d);
  }, 60000);
});

describe('Get a computer: the free server is ready, and only its room says so', () => {
  it('the list is read again on a return to the window, and the form comes with the server', async () => {
    let ready = false;
    const d = await open([reply(routes.servers, () => answers.ok({ data: ready ? SLICE : [] })), ...setupFixtures('owned', { full: true })]);
    await waitFor(() => expect(within(d).queryByRole('button', { name: strings['create.go'] })).toBeNull(), WAIT);
    ready = true;
    act(() => { window.dispatchEvent(new Event('visibilitychange')); });
    await chosen(d);
  }, 60000);
});
