// The settings screens. Forwarding: a sent confirmation says what comes next and shows the addresses, the rule its
// address paused reads "Address paused" and its menu has the way there, an empty list has one accent, a typed address that is not one says so, the search finds a rule
// by where it forwards and says no rule matches, the new rule's pick and numbers. Senders: no mailbox means
// Create mailbox alone, off with a reason on a frozen account, Show all realms lets go of the mailbox, a typed domain loses its @ and a bad one says so, no match in senders' words. Sharing: the confirm's
// people read can fail with Try again and says what the levels mean. Mailbox settings: PGP and the outgoing rules
// explain themselves, removing a key says what happens, a paused rule reads as on Forwarding. The page: not
// offered yet is the same on every screen, with only Mail in the rail. Usage: the card's order, the fast-reading
// note, the way to All realms, a frozen account's band; its one failed state is in
// usage.failed.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import { formatNumber } from '@kit';
import { MB_MAIN, MB_SHARED, usageItems, world } from './fixtures';
import { fwdLine, fwdMenu, fwdPress } from './forwarding.testkit';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const log = vi.hoisted(() => ({ toasts: [] as { title?: string; tone?: string }[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, showToast: (c: { title?: string; tone?: string }) => { log.toasts.push(c); return 'toast-1'; } };
});

const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const REALM_VIEW = { realms: [], realmId: fixtureWorld.realms[0]!.id, computers: [] };
const seen = () => document.body.textContent ?? '';
const titles = () => log.toasts.map((x) => x.title);
const fill = (s: string, v: Record<string, string>) => Object.entries(v).reduce((a, [k, x]) => a.replace(`{{${k}}}`, x), s);

beforeEach(() => { log.toasts.length = 0; });
afterEach(() => cleanup());

async function search(text: string): Promise<void> {
  await userEvent.type(screen.getAllByRole('searchbox')[0]!, text);
  await new Promise((r) => setTimeout(r, 400));
}

describe('Forwarding: what comes after a step', () => {
  it('a confirmation is said as requested, never as sent: the API answers the same when it holds one back', () => {
    const words = 'Confirmation requested for {{address}}. If it doesn\'t arrive, send it again later.';
    expect(strings['fwd.destSent']).toBe(words);
    expect(strings['fwd.resent']).toBe(words);
  });

  it('a new forwarding address: the toast says a confirmation was requested and what to do, and the addresses show', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/forwarding?new=destination' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'new@example.test');
    await user.click(within(d).getByRole('button', { name: strings['fwd.addGo'] }));
    await waitFor(() => expect(titles()).toContain(fill(strings['fwd.destSent'], { address: 'new@example.test' })), WAIT);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(strings['fwd.addDest']) })).toBeNull(), WAIT);
    // It stands on the page, waiting for its owner.
    expect(await fwdLine('address', 'new@example.test')).toHaveTextContent(strings['fwd.state.pending']);
  });

  it('Send confirmation again says it was requested', async () => {
    await renderPage(page, { path: '/mail/forwarding?tab=destinations' });
    await fwdPress('address', 'backup@example.test', strings['fwd.resend']);
    await waitFor(() => expect(titles()).toContain(fill(strings['fwd.resent'], { address: 'backup@example.test' })), WAIT);
  });

  // A rule its address paused has the way to the addresses in its menu: forwarding.test.tsx.
  it('an active rule has no way to the addresses in its menu', async () => {
    expect(strings['fwd.rule.waiting']).toBe('Address paused');
    await renderPage(page, { path: '/mail/forwarding' });
    const menu = await fwdMenu('rule', strings['fwd.rule.active']);
    expect(within(menu).queryByRole('menuitem', { name: new RegExp(strings['fwd.openAddresses']) })).toBeNull();
  });

  it('an empty list offers its first step once: no header button beside it', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/forwarding' });
    await screen.findByText(strings['empty.rules.body'], undefined, WAIT);
    expect(screen.queryByRole('button', { name: strings['fwd.newRule'] })).toBeNull();
    expect(screen.getAllByRole('button', { name: strings['fwd.addDest'] })).toHaveLength(1);
  });

  it('an address typed wrong says so on the field and in the reason', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/forwarding?new=destination' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.addDest']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'a@');
    await waitFor(() => expect(within(d).getAllByText(strings['need.addressBad']).length).toBeGreaterThan(0), WAIT);
    expect(within(d).queryAllByText(strings['need.address'])).toHaveLength(0);
  });

  it('many rules have a search: it finds a rule by where it forwards, and says when no rule matches', async () => {
    // A handful stands as drawn ways, with nothing to search.
    const many = Array.from({ length: 9 }, (_, i) => ({ id: `f0000000000000000000000${i + 1}`, source_kind: 'mailbox', source_id: MB_MAIN, tag: null, destination_ids: [i === 0 ? 'de0000000000000000000001' : 'de0000000000000000000002'], mode: 'keep_copy', filter: 'passed_checks', state: 'active', effective_state: 'active', paused_destination_ids: [], created_at: NOW - 86400, updated_at: NOW - 86400 }));
    const dests = ['ada@example.com', 'bob@example.net'].map((address, i) => ({ id: `de000000000000000000000${i + 1}`, address, state: 'confirmed', pause_reason: null, confirm_sends: 1, last_confirm_at: NOW - 86400, created_at: NOW - 86400, updated_at: NOW - 86400 }));
    await renderPage(page, { path: '/mail/forwarding', rules: [reply(routes.fwdRules, () => answers.ok({ items: many })), reply(routes.destinations, () => answers.ok({ items: dests }))] });
    await waitFor(() => expect(seen()).toContain('ada@example.com'), WAIT);
    await search('example.com');
    expect(seen()).not.toContain(strings['fwd.noMatchRules']);
    expect(screen.getAllByRole('row').some((r) => (r.textContent ?? '').includes('ada@example.com'))).toBe(true);
    await search('zzzz');
    await waitFor(() => expect(seen()).toContain(strings['fwd.noMatchRules']), WAIT);
    expect(seen()).not.toContain(strings['noMatch']);
  });
});

describe('Forwarding: the rule drawers', () => {
  it('a custom domain rule with no verified domain says so', async () => {
    await renderPage(page, { path: '/mail/forwarding?new=rule', rules: [reply(routes.domains, () => answers.ok({ items: [], next_cursor: null }))] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.newRule']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: strings['fwd.sources.domain'] }));
    expect(await within(d).findByText(strings['fwd.noDomains'], undefined, WAIT)).toBeInTheDocument();
  });

  it('the only custom domain is picked', async () => {
    const one = { id: 'd00000000000000000000001', name: 'ada.example.test', name_unicode: 'ada.example.test', state: 'active', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 1 };
    await renderPage(page, { path: '/mail/forwarding?new=rule', rules: [reply(routes.domains, () => answers.ok({ items: [one], next_cursor: null }))] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.newRule']) }, WAIT);
    await userEvent.click(within(d).getByRole('radio', { name: strings['fwd.sources.domain'] }));
    await waitFor(() => expect(within(d).getByRole('button', { name: new RegExp(strings['fwd.sources.domain']) })).toHaveTextContent('ada.example.test'), WAIT);
    expect(within(d).queryAllByText(strings['need.source'])).toHaveLength(0);
  });

  it("today's forwards are numbers formatted like every other count", async () => {
    const items = usageItems({}).map((i) => ((i as { key: string }).key === 'forwards_per_day' ? { ...(i as object), max: 5000, used: 1234 } : i));
    const usage = reply(routes.usage, () => answers.ok({ tier: 'paid', resets_at: NOW + 3600, items, sending: { mode: 'full', state: 'ok', external_available: true }, forwarding: { available: 'on' }, hooks: { computer_targets_available: true }, image_proxy: true, mailboxes: [] }));
    await renderPage(page, { path: '/mail/forwarding?new=rule', rules: [usage] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.newRule']) }, WAIT);
    await waitFor(() => expect(d.textContent).toContain(fill(strings['fwd.today'], { used: formatNumber(1234), max: formatNumber(5000) })), WAIT);
  });

  it('Edit rule says why Save waits while nothing changed', async () => {
    await renderPage(page, { path: '/mail/forwarding' });
    await fwdPress('rule', strings['fwd.rule.active'], strings['fwd.editRule']);
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['fwd.editRule']) }, WAIT);
    // The drawer's own reason line (shown at every width: touch has no hover), not only the button's description.
    await waitFor(() => expect(d.querySelector('[data-drawer-reason]')?.textContent).toBe(strings['box.unchanged']), WAIT);
  });
});

describe('Senders with no mailbox', () => {
  it('Create mailbox is the one accent: no header button, no switch to All realms', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/senders', shell: { ...REALM_VIEW, setRealm: () => undefined } });
    await screen.findAllByText(strings['compose.noBoxYet'], undefined, WAIT);
    expect(screen.getByRole('button', { name: strings['empty.mail.action'] }).getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.queryByRole('button', { name: strings['senders.addBlock'] })).toBeNull();
    expect(screen.queryByRole('button', { name: strings['senders.switchAll'] })).toBeNull();
  });

  it('all realms with no mailbox: Create mailbox, never a header button beside it', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/senders' });
    await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT);
    expect(screen.queryByRole('button', { name: strings['senders.addBlock'] })).toBeNull();
  });

  it('a frozen account: Create mailbox is off and says why', async () => {
    await renderPage(page, { path: '/mail/senders', rules: world({ empty: true, frozen: true }) });
    const create = await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT);
    await waitFor(() => expect(create.getAttribute('aria-disabled')).toBe('true'), WAIT);
  });
});

describe('Senders', () => {
  it('Show all realms lets go of the mailbox picked here first', async () => {
    expect(strings['senders.switchAll']).toBe('Show all realms');
    const setRealm = vi.fn();
    const r = await renderPage(page, { path: `/mail/senders?mb=${MB_MAIN}`, shell: { ...REALM_VIEW, setRealm } });
    await userEvent.click(await screen.findByRole('button', { name: strings['senders.switchAll'] }, WAIT));
    expect(setRealm).toHaveBeenCalledWith('all');
    await waitFor(() => expect((r.router.state.location.search as Record<string, unknown>).mb).toBeUndefined(), WAIT);
  });

  it('a domain typed with its @ loses it; one that is not a domain says so', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/senders?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['senders.addBlock']) }, WAIT);
    await user.click(within(d).getByRole('radio', { name: strings['senders.match.domain'] }));
    const field = within(d).getByRole('textbox', { name: strings['senders.domain'] });
    await user.type(field, '@spam.com');
    expect(field).toHaveValue('spam.com');
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['senders.blockGo'] }).getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await user.clear(field);
    await user.type(field, 'nodot');
    await waitFor(() => expect(within(d).getAllByText(strings['need.domainBad']).length).toBeGreaterThan(0), WAIT);
  });

  it('an address that is not one says so', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/mail/senders?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['senders.addBlock']) }, WAIT);
    await user.type(within(d).getByRole('textbox', { name: strings['senders.address'] }), 'a@');
    await waitFor(() => expect(within(d).getAllByText(strings['need.addressBad']).length).toBeGreaterThan(0), WAIT);
  });

  // A short list is read whole: the search stands there from nine entries on.
  it('a search that finds nothing says so in senders words', async () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ id: `70000000000000000000001${i}`, mailbox_id: null, list: 'block', match: 'domain', value: `spam${i}.example.test`, note: null, created_at: NOW - 60 }));
    await renderPage(page, { path: '/mail/senders', rules: [reply(routes.senderRulesAccount, () => answers.ok({ items, next_cursor: null }))] });
    await screen.findByText('spam8.example.test', undefined, WAIT);
    await search('zzzz');
    await waitFor(() => expect(seen()).toContain(strings['senders.noMatch']), WAIT);
  });

  it('unsubscribed: a search that finds nothing says so in its words', async () => {
    const items = Array.from({ length: 9 }, (_, i) => ({ id: `0e000000000000000000001${i}`, recipient_masked: `r•••@app${i}.example.test`, source: 'one_click', created_at: NOW - 60 }));
    await renderPage(page, { path: '/mail/senders?list=optout', rules: [reply(routes.optouts, () => answers.ok({ items, next_cursor: null }))] });
    await waitFor(() => expect(seen()).toContain('r•••@app8.example.test'), WAIT);
    await search('zzzz');
    await waitFor(() => expect(seen()).toContain(strings['senders.noMatchOptouts']), WAIT);
  });
});

describe('Sharing: the people a share goes to', () => {
  it('their read failing says so in the confirm, with Try again', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_SHARED}?section=sharing`, rules: [reply(routes.members, () => answers.refused(500, 'SERVER_ERROR'))] });
    await screen.findByText(strings['share.otp'], undefined, { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: new RegExp(strings['share.pick']) }));
    await user.click((await screen.findAllByRole('option', undefined, WAIT))[0]!);
    await user.click(screen.getByRole('button', { name: strings['share.go'] }));
    const d = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    expect(await within(d).findByRole('button', { name: /try again/i }, { timeout: 10000 })).toBeInTheDocument();
  });

  it('the confirm says what the levels mean before sharing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_SHARED}?section=sharing` });
    await screen.findByText(strings['share.otp'], undefined, { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: new RegExp(strings['share.pick']) }));
    await user.click(await screen.findByRole('option', { name: new RegExp(`^${fixtureWorld.projects[1]!.name}`) }, WAIT));
    await user.click(screen.getByRole('button', { name: strings['share.go'] }));
    const d = await screen.findByRole('alertdialog', undefined, WAIT).catch(() => screen.findByRole('dialog', undefined, WAIT));
    const members = await within(d).findAllByText(strings['share.members'], undefined, { timeout: 10000 });
    expect(members.length).toBeGreaterThan(0);
    const pill = await within(d).findByRole('button', { name: strings['share.level.delete'] }, WAIT);
    await user.click(pill);
    expect(await screen.findByText(strings['share.levelsHelp'], undefined, WAIT)).toBeInTheDocument();
  });
});

describe('Mailbox settings', () => {
  it('PGP keys say what they are for, and removing one says what happens', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=pgp` });
    expect(await screen.findByText(strings['pgp.help'], undefined, { timeout: 10000 })).toBeInTheDocument();
    const list = await screen.findByRole('list', { name: strings['pgp.listLabel'] }, WAIT);
    await user.click(within(list).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    await user.click(await screen.findByRole('menuitem', { name: new RegExp(strings['pgp.remove']) }, WAIT));
    expect(await screen.findByText(strings['pgp.removeBody'], undefined, WAIT)).toBeInTheDocument();
  });

  it('a forwarding rule its address paused reads as on the Forwarding screen', async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=rules`, rules: world({ fwdPaused: true }) });
    await waitFor(() => expect(seen()).toContain(strings['fwd.rule.waiting']), { timeout: 10000 });
  });
});

describe('Email not offered to this account yet: every screen', () => {
  for (const s of ['forwarding', 'hooks', 'senders', 'usage'] as const) {
    it(`${s}: the calm state, and the rail offers Mail alone`, async () => {
      await renderPage(page, { state: 'notPilot', path: `/mail/${s}` });
      expect(await screen.findByText(strings['notYet.title'], undefined, WAIT)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: strings['empty.mail.action'] })).toBeNull();
      for (const other of ['addresses', 'domains', 'forwarding', 'hooks', 'senders', 'usage'] as const) expect(screen.queryByRole('link', { name: strings[`tab.${other}`] })).toBeNull();
    });
  }
});

describe('Usage', () => {
  it('a realm view: Account storage comes before the fast-reading space, which says it is normal to be full, and the sum has its way', async () => {
    await renderPage(page, { path: '/mail/usage?all=1', shell: { ...REALM_VIEW, setRealm: () => undefined } });
    const acct = await screen.findByText(strings['usage.label.storage_per_account_mb'], undefined, WAIT);
    const cache = screen.getByText(strings['usage.label.mail_cache_mb']);
    expect(acct.compareDocumentPosition(cache) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const card = acct.closest('section') as HTMLElement;
    expect(card.textContent).toContain(strings['usage.cacheHelp']);
    expect(card.textContent).toContain(strings['usage.sumInAll']);
    expect(within(card).getByRole('button', { name: strings['realm.showAll'] })).toBeInTheDocument();
  });

  it('a frozen account says so above the cards', async () => {
    await renderPage(page, { state: 'accountFrozen', path: '/mail/usage' });
    expect(await screen.findByText(strings['account.stopped.frozen'], undefined, WAIT)).toBeInTheDocument();
  });

});
