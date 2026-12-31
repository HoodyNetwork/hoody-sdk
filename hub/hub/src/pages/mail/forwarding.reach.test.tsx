// What must stay in reach on the pages that show two lists at once. Forwarding: an address can be added while rules stand without
// one, `?tab=destinations` leads to the addresses, a rule names every address it goes to, both lists can be read again while no
// rule is there, and many addresses can be searched. Addresses: a link that filters shows the mailboxes it asks for. Domains:
// New mailbox keeps its place in the address, so that Show all realms opens it again with what was typed.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { MB_MAIN, PD_MAIN } from './fixtures';
import { fwdLine } from './forwarding.testkit';
import page from './page';
import domains from './parts/domains/Domains.strings.en.json';
import lanes from './parts/Lanes.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const dest = (n: number, state = 'confirmed') => ({ id: `de${String(n).padStart(22, '0')}`, address: `person${n}@example.com`, state, pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - 86400, created_at: NOW - 86400, updated_at: NOW - 86400 });
const rule = (to: string[]) => ({ id: 'f00000000000000000000001', source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: to, mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active', paused_destination_ids: [], created_at: NOW - 60, updated_at: NOW - 60 });
const world = (dests: object[], rules: object[]) => [reply(routes.destinations, () => answers.ok({ items: dests })), reply(routes.fwdRules, () => answers.ok({ items: rules }))];
const add = () => screen.findByRole('button', { name: strings['fwd.addDest'] }, WAIT);
const REALM = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [], setRealm: () => undefined };

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('Forwarding', () => {
  it('a rule whose last address was removed: a forwarding address can be added', async () => {
    const r = await renderPage(page, { path: '/mail/forwarding', rules: world([], [rule([])]) });
    await userEvent.click(await add());
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ new: 'destination' }), WAIT);
  });

  it('rules that could not be read do not take the way to add an address', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: [reply(routes.destinations, () => answers.ok({ items: [] })), reply(routes.fwdRules, () => answers.refused(500, 'SERVER_ERROR'))] });
    expect(await add()).toBeInTheDocument();
  });

  it('addresses that could not be read do not take the way to add one either', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: [reply(routes.destinations, () => answers.refused(500, 'SERVER_ERROR')), reply(routes.fwdRules, () => answers.ok({ items: [] }))] });
    expect(await add()).toBeInTheDocument();
  });

  it('no rule yet, an address that waits: the way to add another stands once', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world([dest(1, 'pending')], []) });
    await fwdLine('address', 'person1@example.com');
    expect(screen.getAllByRole('button', { name: strings['fwd.addDest'] })).toHaveLength(1);
  });

  it('?tab=destinations leads to the addresses', async () => {
    const seen: string[] = [];
    const real = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function into(this: Element) { seen.push(this.id); };
    try {
      await renderPage(page, { path: '/mail/forwarding?tab=destinations' });
      await fwdLine('address', 'ada@example.com');
      await waitFor(() => expect(seen).toContain('mail-fwd-dests'), WAIT);
    } finally { Element.prototype.scrollIntoView = real; }
  });

  it('a rule names every address it goes to', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world([dest(1), dest(2), dest(3)], [rule([dest(1).id, dest(2).id, dest(3).id])]) });
    const line = await fwdLine('rule', 'person1@example.com');
    expect(line).toHaveTextContent('person2@example.com');
    expect(line).toHaveTextContent('person3@example.com');
  });

  it('no rule yet, an address that waits: the lists can be read again', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world([dest(1, 'pending')], []) });
    await fwdLine('address', 'person1@example.com');
    expect(screen.getByRole('button', { name: strings['list.again'] })).toBeInTheDocument();
  });

  it('a confirmed address says when its last confirmation was sent', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world([dest(1)], []) });
    expect(await fwdLine('address', 'person1@example.com')).toHaveTextContent(lanes['dest.readySent'].replace(/\{\{when\}\}.*/, ''));
  });

  it('more than a handful of addresses can be searched', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: world(Array.from({ length: 7 }, (_, i) => dest(i + 1)), [rule([dest(1).id])]) });
    await waitFor(() => expect(document.body.textContent).toContain('person7@example.com'), WAIT);
    await userEvent.type(screen.getByRole('searchbox'), 'person7');
    await waitFor(() => expect(document.body.textContent).not.toContain('person6@example.com'), WAIT);
    expect(document.body.textContent).toContain('person7@example.com');
  });
});

/** A read that answers once and is refused from then on. */
const once = (body: object) => { let n = 0; return () => (n++ ? answers.refused(500, 'SERVER_ERROR') : answers.ok(body)); };

describe('what was read before stays when a list cannot be read again, and the page says so', () => {
  it('rules and forwarding addresses', async () => {
    await renderPage(page, { path: '/mail/forwarding', rules: [reply(routes.destinations, once({ items: [dest(1)] })), reply(routes.fwdRules, once({ items: [rule([dest(1).id])] }))] });
    await fwdLine('rule', 'person1@example.com');
    await userEvent.click(screen.getByRole('button', { name: strings['list.again'] }));
    expect(await screen.findByText(lanes['fwd.oldRules'], undefined, WAIT)).toBeInTheDocument();
    expect(await screen.findByText(lanes['fwd.oldDests'], undefined, WAIT)).toBeInTheDocument();
    expect(await fwdLine('rule', 'person1@example.com')).toBeInTheDocument();
  });

  it('domains', async () => {
    let down = false;
    await renderPage(page, { path: '/mail/domains', rules: [reply(routes.domains, () => answers.refused(500, 'SERVER_ERROR'), { when: () => down })] });
    const rows = (await screen.findByRole('list', { name: strings['domain.listTitle'] }, WAIT)).children.length;
    down = true;
    await userEvent.click(screen.getByRole('button', { name: strings['list.again'] }));
    expect(await screen.findByText(domains['list.old'], undefined, WAIT)).toBeInTheDocument();
    expect(screen.getByRole('list', { name: strings['domain.listTitle'] }).children).toHaveLength(rows);
  });
});

describe('Addresses', () => {
  it('a search finds a mailbox too, and without the search the mailboxes have their own list again', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    await screen.findByRole('list', { name: lanes['addr.boxes'] }, WAIT);
    const box = screen.getByRole('searchbox');
    await userEvent.type(box, 'ada@hoody.email');
    await waitFor(() => expect(within(screen.getByRole('table')).getByRole('link', { name: 'ada@hoody.email' })).toBeInTheDocument(), WAIT);
    expect(screen.queryByRole('list', { name: lanes['addr.boxes'] })).toBeNull();
    expect(screen.getByRole('searchbox')).toBe(box);
    expect(box).toHaveFocus();
    await userEvent.clear(box);
    expect(await screen.findByRole('list', { name: lanes['addr.boxes'] }, WAIT)).toBeInTheDocument();
  });

  it('?sort= orders the mailboxes with the other addresses', async () => {
    await renderPage(page, { path: '/mail/addresses?sort=address' });
    await waitFor(() => expect(within(screen.getByRole('table')).getByRole('link', { name: 'ada@hoody.email' })).toBeInTheDocument(), WAIT);
    expect(screen.queryByRole('list', { name: lanes['addr.boxes'] })).toBeNull();
  });

  it('?kind=mailbox shows the mailboxes, and nothing says that none matches', async () => {
    await renderPage(page, { path: '/mail/addresses?kind=mailbox' });
    await waitFor(() => expect(screen.getAllByRole('row').length).toBeGreaterThan(1), WAIT);
    expect(document.body.textContent).not.toContain(strings['addr.noMatch']);
  });

  it('?state=deleting shows no active mailbox above it', async () => {
    await renderPage(page, { path: '/mail/addresses?state=deleting' });
    await screen.findByRole('heading', { level: 1, name: strings['tab.addresses'] }, WAIT);
    // Read: the rows that match stand there, or the words that none does.
    await waitFor(() => expect(screen.queryAllByRole('row').length > 1 || (document.body.textContent ?? '').includes(strings['addr.noMatch'])).toBe(true), WAIT);
    expect(screen.queryByRole('list', { name: lanes['addr.boxes'] })).toBeNull();
  });
});

describe('Domains', () => {
  it('New mailbox at a domain Hoody provides stands in the address: Show all realms opens it again with what was typed', async () => {
    const r = await renderPage(page, { path: '/mail/domains', shell: REALM });
    await userEvent.click(await screen.findByRole('button', { name: domains['provided.newAddressName'].replace('{{domain}}', PD_MAIN.name) }, WAIT));
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ new: 'mailbox' }), WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'ada.night');
    await userEvent.click(await within(d).findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all', new: 'mailbox' }), WAIT);
    cleanup();
    // The page mounts again after the switch.
    await renderPage(page, { path: '/mail/domains?new=mailbox' });
    const again = await screen.findByRole('dialog', undefined, WAIT);
    expect(within(again).getByRole('textbox', { name: strings['addr.local'] })).toHaveValue('ada.night');
  });
});
