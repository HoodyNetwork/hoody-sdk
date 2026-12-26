// Domains, Forwarding, Webhooks, Senders and Usage, as a person reads them:
// - a screen the plan or the rollout leaves out keeps its page title, and the plan one offers the way to a bigger plan;
// - a suspended domain says so and carries the way to support;
// - a list's section never repeats the page title or the tab's name as its heading;
// - a webhook on a computer names the computer, and a timeout is written as a number of the Hub's language;
// - a sender list says which mailbox it is for outside the filter (a phone folds the filter away) and holds that
//   mailbox's rules only, as the API lists them; an empty label is a dash, never a blank cell;
// - a webhook address is shown masked like every address of the Hub, and its screen is titled by the host;
// - a domain that is not verified keeps its catch-all picker off, before the switch; a record that went missing on a
//   working domain is "not found";
// - a new mailbox in a realm says where the person's own domains are offered;
// - a limit the account sum is not told for (a realm view) is a plain row, and the sum shows where it is known.
// - every Usage card reads one way (rows with the same bar), and the way to a bigger plan is never stretched across
//   a card;
// - Your subdomain says at rest why Change name and Remove are off in one realm's view (a phone has no hover).
// - a New alias with no name and a subdomain name left as it is say in the drawer's footer what the button waits for;
// - the reader's header holds Reply alone; Reply all and Forward lead More actions.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { world } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

// The page is drawn without the shell here, so the shell's facts are given: the computers of the world and the realm
// shown (the Personal realm, as the app starts; 'all' is the All realms view).
const PERSONAL = fixtureWorld.realms[0]!.id;
const shell = vi.hoisted(() => ({ realmId: '' }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});

const WAIT = { timeout: 5000 };
const NOW = Math.floor(Date.now() / 1000);
const headings = (name: string) => screen.queryAllByRole('heading', { name });
beforeEach(() => { shell.realmId = PERSONAL; });

describe('screens a plan or the rollout leaves out', () => {
  it('Domains off the plan: the page title stays, with the plan sentence and the way to a bigger plan', async () => {
    await renderPage(page, { state: 'notEntitled', path: '/mail/domains' });
    await waitFor(() => expect(screen.getByText(strings['ent.title'])).toBeTruthy(), WAIT);
    expect(screen.getAllByText(strings['ent.custom_domains_allowed.off']).length).toBeGreaterThan(0);
    expect(headings(strings['tab.domains'])).toHaveLength(1);
    expect(screen.getByRole('button', { name: strings['usage.upgrade'] })).toBeTruthy();
    cleanup();
  });

  it('Forwarding not released: the card carries the way back to the inbox (the section nav has no Forwarding entry then)', async () => {
    await renderPage(page, { state: 'notReleased', path: '/mail/forwarding' });
    await waitFor(() => expect(screen.getByText(strings['rollout.forwarding'])).toBeTruthy(), WAIT);
    const back = screen.getByRole('button', { name: strings['empty.openInbox'] });
    await userEvent.click(back);
    await waitFor(() => expect(screen.queryByText(strings['rollout.forwarding'])).toBeNull(), WAIT);
    cleanup();
  });

  it('Forwarding not released: the page title once, and the sentence that says it is not available yet', async () => {
    await renderPage(page, { state: 'notReleased', path: '/mail/forwarding' });
    await waitFor(() => expect(screen.getByText(strings['rollout.forwarding'])).toBeTruthy(), WAIT);
    expect(headings(strings['tab.forwarding'])).toHaveLength(1);
    expect(screen.getByText(strings['fwd.soonTitle'])).toBeTruthy();
    cleanup();
  });
});

describe('a suspended domain', () => {
  it('says it is paused and links to support', async () => {
    const id = 'd00000000000000000000001';
    const suspended = {
      id, name: 'ada.example.test', name_unicode: 'ada.example.test', state: 'suspended', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null,
      realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 3, dns_records: [],
    };
    await renderPage(page, { path: `/mail/domains/${id}`, rules: [reply(routes.domain, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: suspended } }))] });
    await waitFor(() => expect(screen.getByText(strings['domain.suspended'])).toBeTruthy(), WAIT);
    expect(screen.getByRole('link', { name: strings['sus.ask'] })).toBeTruthy();
    cleanup();
  });

  // Its three steps are done, so "works once the domain is verified" would be untrue; and no check of the records lifts
  // a pause or brings a retired domain back, so Check now is off and says why.
  it.each([
    ['suspended', 'domain.catchAllPaused', 'domain.checkPaused'],
    ['lost', 'domain.catchAllLost', 'domain.checkLost'],
  ] as const)('a %s domain: catch-all says why it is off in its own words, and Check now is off', async (state, why, off) => {
    const id = 'd00000000000000000000001';
    const d = {
      id, name: 'ada.example.test', name_unicode: 'ada.example.test', state, review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null,
      realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 3, dns_records: [],
    };
    await renderPage(page, { path: `/mail/domains/${id}`, rules: [reply(routes.domain, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: d } }))] });
    await waitFor(() => expect(screen.getAllByText(strings[why]).length).toBeGreaterThan(0), WAIT);
    expect(screen.queryByText(strings['domain.catchAllNotYet'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: new RegExp(strings['domain.check']) }))).toBe(true);
    expect(document.body.textContent).toContain(strings[off]);
    cleanup();
  });
});

describe('the AI filter with no model chosen', () => {
  it('shows its model picker alone: the switches and the rules box open with the model', async () => {
    await renderPage(page, { path: '/mail/addresses/7b0000000000000000000001?section=filter' });
    // Said once, under Model.
    await waitFor(() => expect(screen.getAllByText(strings['aifilter.pickFirst'])).toHaveLength(1), WAIT);
    expect(screen.queryByRole('switch', { name: new RegExp(strings['aifilter.in']) })).toBeNull();
    expect(screen.queryByRole('textbox', { name: new RegExp(strings['aifilter.rulesIn']) })).toBeNull();
    cleanup();
  });
});

describe('a list section never repeats the page title or the tab', () => {
  const cases: readonly { path: string; wait?: string; once: string; section: string }[] = [
    { path: '/mail/domains', wait: 'shop.example.test', once: strings['tab.domains'], section: strings['domain.listTitle'] },
    { path: '/mail/hooks', wait: 'https://hooks.example.test/mail', once: strings['tab.hooks'], section: strings['hook.listTitle'] },
    { path: '/mail/forwarding', wait: 'ada@example.com', once: strings['tab.forwarding'], section: strings['fwd.rulesTitle'] },
    { path: '/mail/forwarding?tab=destinations', wait: 'backup@example.test', once: strings['tab.forwarding'], section: strings['fwd.destsTitle'] },
    { path: '/mail/senders', wait: strings['empty.block.title'], once: strings['tab.senders'], section: strings['senders.blockTitle'] },
    { path: '/mail/senders?list=allow', once: strings['tab.senders'], section: strings['senders.allowTitle'] },
  ];
  for (const c of cases) {
    it(`${c.path}: one "${c.once}" heading, and the section says "${c.section}"`, async () => {
      await renderPage(page, { path: c.path });
      await waitFor(() => expect(headings(c.section)).toHaveLength(1), WAIT);
      if (c.wait !== undefined) await waitFor(() => expect(screen.getAllByText(c.wait!).length).toBeGreaterThan(0), WAIT);
      expect(headings(c.once)).toHaveLength(1);
      // No heading is a tab's or a list's bare name again.
      for (const echo of [strings['fwd.tab.rules'], strings['fwd.tab.destinations'], strings['senders.lists.block'], strings['senders.lists.allow']]) expect(headings(echo)).toHaveLength(0);
      cleanup();
    });
  }
});

describe('webhooks', () => {
  it('a webhook on a computer names the computer, its port and its path', async () => {
    const name = fixtureWorld.computers[0]!.name;
    await renderPage(page, { path: '/mail/hooks' });
    const want = strings['hook.computerTarget'].replace('{{name}}', name).replace('{{port}}', '8080').replace('{{path}}', '/mail');
    await waitFor(() => expect(screen.getAllByText(want).length).toBeGreaterThan(0), WAIT);
    expect(want.startsWith(name)).toBe(true);
    cleanup();
  });

  it('an outside address that holds a 24-hex id shows it masked, in the list and on the webhook\'s own screen', async () => {
    const hex = 'a1b2c3d4e5f6a1b2c3d4e5f6';
    const hook = {
      id: '400000000000000000000001', kind: 'incoming', target_kind: 'external', url: `https://${hex}.hooks.example.test/mail`, computer_id: null, port: null, path: null, mailbox_ids: [],
      timeout_ms: 5000, on_timeout: 'spam', state: 'active', pause_reason: null, fail_streak: 0, secret_last4: 'k3Qz', created_at: NOW - 86400, updated_at: NOW - 86400,
    };
    const ok = (data: unknown) => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
    const rules = [reply(routes.hooks, () => ok({ items: [hook] })), reply(routes.hook, () => ok(hook))];
    const masked = 'https://a1b2…e5f6.hooks.example.test/mail';
    await renderPage(page, { path: '/mail/hooks', rules });
    await waitFor(() => expect(screen.getAllByText(masked).length).toBeGreaterThan(0), WAIT);
    expect(document.body.textContent).not.toContain(hex);
    cleanup();
    await renderPage(page, { path: `/mail/hooks/${hook.id}`, rules });
    await waitFor(() => expect(screen.getAllByText(masked).length).toBeGreaterThan(0), WAIT);
    expect(document.body.textContent).not.toContain(hex);
    cleanup();
  });

  it('a webhook to an outside address is titled by its host; the full address is the "Sends to" line', async () => {
    await renderPage(page, { path: '/mail/hooks/400000000000000000000001' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'hooks.example.test' })).toBeTruthy(), WAIT);
    expect(screen.getAllByText('https://hooks.example.test/mail').length).toBe(1);
    // A narrow row may break the address after a "/" or a ".", never inside a word: the break points are in it.
    expect(screen.getByText('https://hooks.example.test/mail').querySelectorAll('wbr').length).toBeGreaterThan(2);
    // The address is the first line of the webhook's facts, in reading order (never moved under the short ones).
    const facts = screen.getByText('https://hooks.example.test/mail').closest('dl')!;
    expect(facts.querySelector('dt')?.textContent).toBe(strings['col.target']);
    expect(facts.querySelectorAll('dt').length).toBeGreaterThan(3);
    // Single-column spec list in reading order.
    expect(facts.className).toMatch(/cols1/);
    cleanup();
  });

  it('a timeout reads as a grouped number', async () => {
    await renderPage(page, { path: '/mail/hooks/400000000000000000000002' });
    await waitFor(() => expect(screen.getByText(strings['hook.ms'].replace('{{ms}}', '3,000'))).toBeTruthy(), WAIT);
    cleanup();
  });
});

describe('senders', () => {
  const row = () => screen.getAllByRole('row').find((r) => r.textContent?.includes('spam.example.test'))!;

  it('in a realm: names the mailbox the list is for outside the filter, and holds that mailbox\'s rules only (a rule for every mailbox is not in it)', async () => {
    await renderPage(page, { path: '/mail/senders' });
    await waitFor(() => expect(screen.getByText(strings['empty.block.title'])).toBeTruthy(), WAIT);
    const section = document.getElementById('mail-senders')!;
    // Drawn without the shell's realm switch: the note names the mailbox, with no way to a switch that is not there.
    const [before, after] = strings['senders.mailboxNoteOnly'].split('{{address}}') as [string, string];
    expect(within(section).getByText((text) => text.startsWith(before) && text.endsWith(after) && text.includes('@'))).toBeTruthy();
    expect(screen.queryByText('spam.example.test')).toBeNull();
    cleanup();
  });

  it('in All realms: the list is the account-wide rules and says so', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/senders', realm: 'all' });
    await waitFor(() => expect(screen.getAllByText('spam.example.test').length).toBeGreaterThan(0), WAIT);
    expect(within(document.getElementById('mail-senders')!).getByText(strings['senders.accountNote'])).toBeTruthy();
    expect(within(row()).getByText(strings['senders.allMailboxes'])).toBeTruthy();
    expect(within(row()).queryByText('—')).toBeNull();
    cleanup();
  });
});

describe('a domain that is not verified yet', () => {
  it('keeps the catch-all mailbox picker off (a choice made now would be kept nowhere) and shows it before the switch', async () => {
    await renderPage(page, { path: '/mail/domains/d00000000000000000000002' });
    const pick = await screen.findByRole('button', { name: new RegExp(strings['domain.catchAllTarget']) }, WAIT);
    expect(isOff(pick)).toBe(true);
    const flip = screen.getByRole('switch', { name: (n) => n.includes(strings['domain.catchAll']) });
    expect(pick.compareDocumentPosition(flip) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    cleanup();
  });

  it('a record that went missing on a domain that worked reads "not found", never "not found yet"', async () => {
    await renderPage(page, { state: 'domainFailing', path: '/mail/domains/d00000000000000000000001' });
    await waitFor(() => expect(screen.getAllByText(strings['domain.rec.gone'].replace('{{type}}', 'MX')).length).toBeGreaterThan(0), WAIT);
    expect(screen.queryByText(strings['domain.rec.missing'].replace('{{type}}', 'MX'))).toBeNull();
    cleanup();
  });
});

describe('a new mailbox', () => {
  it('in a realm says where the person\'s own domains are offered (this view leaves them out); in All realms, where they are among the choices, it does not', async () => {
    await renderPage(page, { path: '/mail/addresses?new=mailbox' });
    await waitFor(() => expect(screen.getByText(strings['pdomain.ownInAll'])).toBeTruthy(), WAIT);
    cleanup();
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses?new=mailbox', realm: 'all' });
    await screen.findByRole('radiogroup', { name: strings['pdomain.label'] }, WAIT);
    expect(screen.queryByText(strings['pdomain.ownInAll'])).toBeNull();
    cleanup();
  });
  it('with no subdomain but a working domain of the person\'s own, a realm still says where it is offered', async () => {
    const account = { state: 'active', subdomain: null, subdomain_catch_all: false, default_mailbox_id: '7b0000000000000000000001', sending_state: 'ok', holds: [], subdomain_changed_at: null, created_at: NOW - 86400 };
    await renderPage(page, { path: '/mail/addresses?new=mailbox', rules: [reply(routes.account, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: account } }))] });
    await waitFor(() => expect(screen.getByText(strings['pdomain.ownInAll'])).toBeTruthy(), WAIT);
    cleanup();
  });
});

describe('usage: account storage', () => {
  const cellOf = () => screen.getByText(strings['usage.label.storage_per_account_mb']).closest('dl')!;

  it('in a realm, where the account sum is not told: the limit is a plain row, never a grid box of its own', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await waitFor(() => expect(screen.getByText(strings['usage.label.storage_per_account_mb'])).toBeTruthy(), WAIT);
    expect(cellOf().hasAttribute('data-across')).toBe(false);
    cleanup();
  });

  it('in All realms: the sum of the mailboxes is counted against the limit, as a row with its bar (one count alone is never a grid box)', async () => {
    shell.realmId = 'all';
    await renderPage(page, { state: 'usageNear', path: '/mail/usage', realm: 'all' });
    await waitFor(() => expect(screen.getByText(strings['usage.label.storage_per_account_mb'])).toBeTruthy(), WAIT);
    expect(cellOf().hasAttribute('data-across')).toBe(false);
    // The storage card also holds the fast-reading space row: this is the account storage's own bar.
    expect(within(cellOf()).getByRole('meter', { name: (n) => n.includes(strings['usage.label.storage_per_account_mb']) })).toBeTruthy();
    cleanup();
  });

  it('Sending today: the one account count is a row with its bar at the same edge as the per-mailbox rows, and an amount never breaks inside', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    const label = await screen.findByText(strings['usage.label.sends_per_account_per_day'], undefined, WAIT);
    const dl = label.closest('dl')!;
    expect(dl.hasAttribute('data-across')).toBe(false);
    expect(within(dl).getByRole('meter')).toBeTruthy();
    // "12 of 100", "1.9 GB of 2 GB": no plain space inside, so no line break inside.
    const amounts = Array.from(document.querySelectorAll('dd')).map((x) => x.textContent ?? '').filter((x) => /\d.*\bof\b/.test(x.replace(/\u00A0/g, ' ')));
    expect(amounts.length).toBeGreaterThan(3);
    for (const a of amounts) expect(a.replace(/^.*?(?=\d)/, '')).not.toMatch(/ /);
    cleanup();
  });

  it('every card reads one way: counts are rows with the same bar (no boxed grid in some cards)', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await screen.findByText(strings['usage.label.max_mailboxes'], undefined, WAIT);
    expect(document.querySelectorAll('dl[data-across]')).toHaveLength(0);
    // Mailboxes (Addresses), Webhooks (Automation), Forwarding addresses and Emails sent today: each row holds its own bar.
    for (const k of ['max_mailboxes', 'max_hooks', 'max_forward_destinations', 'sends_per_account_per_day'] as const) {
      const row = screen.getAllByText(strings[`usage.label.${k}`]).find((x) => x.tagName === 'DT')!.parentElement!;
      expect(within(row).getByRole('meter'), k).toBeTruthy();
    }
    cleanup();
  });

  it('a count is its amount, then its bar: the bar ends every counted row (so the bars of a card share their edges), and a mailbox\'s count has its bar too', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await screen.findByText(strings['usage.label.max_mailboxes'], undefined, WAIT);
    const meters = screen.getAllByRole('meter');
    expect(meters.length).toBeGreaterThan(10);
    for (const m of meters) {
      const dd = m.closest('dd')!;
      // Nothing of the row is drawn after its bar, and the amount is before it.
      const after = document.createRange();
      after.setStartAfter(m);
      after.setEndAfter(dd.lastChild!);
      expect(after.toString().trim(), dd.textContent ?? '').toBe('');
      const before = document.createRange();
      before.setStart(dd, 0);
      before.setEndBefore(m);
      expect(before.toString(), dd.textContent ?? '').toMatch(/\d/);
      // The amount and its bar are a pair (a box of their own): a narrow row moves a tag above the pair before the pair parts.
      expect(m.parentElement).not.toBe(dd);
      expect(m.parentElement!.textContent).toMatch(/^\d/);
      // Beside its bar, the pair holds only its amount (a mailbox's storage amount is the link to its settings).
      expect(Array.from(m.parentElement!.children).filter((c) => c !== m && c.tagName !== 'A')).toHaveLength(0);
    }
    // Each mailbox, in Sending today and in Storage: its count has a bar like every other count.
    const boxes = Array.from(document.querySelectorAll('dt')).filter((x) => /^work@/.test(x.textContent ?? ''));
    expect(boxes).toHaveLength(2);
    for (const b of boxes) expect(within(b.parentElement!).getByRole('meter')).toBeTruthy();
    cleanup();
  });

  it('every card takes one track, so no row\'s name is a screen away from its count; the plan\'s features are a card of their own', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await screen.findByText(strings['usage.label.max_mailboxes'], undefined, WAIT);
    // A card is the nearest box around its title that the dashboard grid sizes (the kit's one-, two- or full-track class).
    const card = (title: string) => {
      let el: HTMLElement | null = screen.getByRole('heading', { name: title });
      while (el && !/w_[sml]/.test(el.className)) el = el.parentElement;
      return el!;
    };
    const titles = (['sending', 'storage', 'addresses', 'automation', 'forwarding', 'rules', 'features'] as const).map((k) => strings[`usage.card.${k}`]);
    for (const title of titles) {
      expect(card(title), title).toBeTruthy();
      expect(card(title).className, title).toMatch(/w_s/);
      expect(card(title).className, title).not.toMatch(/w_m|w_l/);
    }
    // A feature is in the features card, a rule in the rules card.
    expect(within(card(strings['usage.card.features'])).getByText(strings['usage.feature.catch_all_allowed'])).toBeTruthy();
    expect(within(card(strings['usage.card.rules'])).queryByText(strings['usage.feature.catch_all_allowed'])).toBeNull();
    expect(within(card(strings['usage.card.rules'])).getByText(strings['usage.fact.size'])).toBeTruthy();
    cleanup();
  });

  it('the way to a bigger plan keeps the width of its words: it sits in a footnote row, never stretched across the card', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await screen.findByText(strings['usage.label.max_mailboxes'], undefined, WAIT);
    const links = screen.getAllByRole('link', { name: strings['usage.upgrade'] });
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const box = link.parentElement!;
      expect(box.className).toMatch(/\brow\b/);
      expect(box.querySelector('dl')).toBeNull();
    }
    cleanup();
  });

  it('in a realm the Storage card says where the account total is; in All realms, where the total is shown, it does not', async () => {
    await renderPage(page, { state: 'usageNear', path: '/mail/usage' });
    await screen.findByText(strings['usage.label.storage_per_account_mb'], undefined, WAIT);
    expect(screen.getByText((text) => text.includes(strings['usage.sumInAll']))).toBeTruthy();
    cleanup();
    shell.realmId = 'all';
    await renderPage(page, { state: 'usageNear', path: '/mail/usage', realm: 'all' });
    await screen.findByText(strings['usage.label.storage_per_account_mb'], undefined, WAIT);
    expect(screen.queryByText((text) => text.includes(strings['usage.sumInAll']))).toBeNull();
    cleanup();
  });
});

describe('addresses: actions that are off say why where a phone reads it', () => {
  const footerLine = () => document.querySelector('[data-drawer-reason]')?.textContent ?? '';

  it('a new alias with no name yet: the footer says to type one', async () => {
    await renderPage(page, { path: '/mail/addresses?new=alias' });
    await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await waitFor(() => expect(footerLine()).toBe(strings['addr.problem.empty']), WAIT);
    cleanup();
  });

  it('changing the subdomain name: a name left as it is says no changes yet', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses?new=subdomain', realm: 'all' });
    await screen.findByText(strings['subdomain.renameWarn'], undefined, WAIT);
    await waitFor(() => expect(footerLine()).toBe(strings['box.unchanged']), WAIT);
    cleanup();
  });

  it('a subdomain name that is too short: said of this name, never of an address', async () => {
    shell.realmId = 'all';
    const rules = [reply(routes.subdomainCheck, () => answers.ok({ available: false, reason: 'too_short', min_length: 5 })), ...world()];
    await renderPage(page, { path: '/mail/addresses?new=subdomain', realm: 'all', rules });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    const name = await within(d).findByRole('textbox', { name: new RegExp(strings['subdomain.label']) }, WAIT);
    await userEvent.clear(name);
    await userEvent.type(name, 'abc');
    expect(await within(d).findByText('This name needs at least 5 characters.', undefined, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('Your subdomain in one realm: the card says at rest why Change name and Remove are off; in All realms it has no such line', async () => {
    const line = () => {
      const card = screen.getByRole('heading', { name: strings['subdomain.title'] }).closest('section')!;
      return within(card).queryAllByText(strings['subdomain.allRealmsOnly']).filter((x) => x.tagName === 'P');
    };
    await renderPage(page, { path: '/mail/addresses' });
    await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT);
    expect(line()).toHaveLength(1);
    cleanup();
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses', realm: 'all' });
    await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT);
    expect(line()).toHaveLength(0);
    cleanup();
  });
});

describe('the reader byline on a narrow pane', () => {
  it('draws the sender and the date as two pieces with no separator glyph, so a wrapped line never starts or ends with a dot', async () => {
    await renderPage(page, { path: '/mail?sel=7b0000000000000000000001%2Ft0001' });
    await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    const current = document.querySelector('[role="listitem"][aria-current="true"]')!;
    const date = current.querySelector('time')!;
    expect(date.getAttribute('datetime') ?? '').toMatch(/^\d{4}-/);
    expect(date.getAttribute('title') ?? '').toMatch(/\d{4}/);
    // The date is its own piece of the byline: the sender stands before it, outside it, with no middot separator.
    const byline = date.closest('[class*="byline"]')!;
    expect(byline.textContent ?? '').toMatch(/@/);
    expect(date.textContent ?? '').not.toMatch(/@/);
    expect(byline.textContent ?? '').not.toMatch(/·/);
    cleanup();
  });
});

describe('the reader header', () => {
  it('holds no answer: the quiet Reply sits on the open email\'s byline; Reply all and Forward sit after the conversation and in More actions', async () => {
    // m0001 also went to a colleague: Reply all reaches someone Reply does not, so it is offered.
    await renderPage(page, { path: '/mail?sel=7b0000000000000000000001%2Ft0001', rules: world({ ccFirst: true }) });
    const reply = await screen.findByRole('button', { name: strings['reader.reply'] }, WAIT);
    // The quiet Reply is the open email's own, beside who sent it, never in the header.
    expect(reply.closest('[role="listitem"][aria-current="true"]')).not.toBeNull();
    // The pane's own header: the nearest one outside the conversation (each email has its own inside it).
    const list = await screen.findByRole('list', { name: strings['reader.thread'] }, WAIT);
    let head: Element | undefined;
    for (let p = list.parentElement; p && !head; p = p.parentElement) head = [...p.querySelectorAll('header')].find((h) => !list.contains(h));
    const header = head as HTMLElement;
    expect(header).toBeTruthy();
    expect(within(header).queryByRole('button', { name: strings['reader.reply'] })).toBeNull();
    expect(within(header).queryByRole('button', { name: strings['reader.replyAll'] })).toBeNull();
    expect(within(header).queryByRole('button', { name: strings['reader.forward'] })).toBeNull();
    expect(screen.getByRole('button', { name: strings['reader.replyAll'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['reader.forward'] })).toBeInTheDocument();
    await userEvent.click(within(header).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
    const items = (await screen.findAllByRole('menuitem', undefined, WAIT)).map((x) => x.textContent ?? '');
    expect(items.some((x) => x.includes(strings['reader.replyAll']))).toBe(true);
    expect(items.some((x) => x.includes(strings['reader.forward']))).toBe(true);
    expect(items.some((x) => x.includes(strings['reader.archive']) || x.includes(strings['reader.trash']))).toBe(false);
    cleanup();
  });
});

describe('reader delivery: a send that failed and carries a refusal reason', () => {
  it('says both: why it was refused, and that it was not sent and can be sent again (the next step is never dropped)', async () => {
    const id = '5e0000000000000000000012';
    const send = { id, mailbox_id: '7b0000000000000000000001', kind: 'compose', state: 'failed', block_reason: 'policy:example', recipient_count: 1, size_bytes: 4500, created_at: NOW - 3 * 3600, updated_at: NOW - 3 * 3600, recipients: [] };
    await renderPage(page, { state: 'sendAiQuota', path: '/mail?group=0&box=sent&sel=7b0000000000000000000001%2Fm0012', rules: [reply(routes.sendOne, () => ({ status: 200, body: { statusCode: 200, message: 'OK', data: send } }))] });
    // The reason in words, never the API's code (no raw block_reason).
    expect(await screen.findByText(strings['delivery.blockedBy.policy'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByText(/policy:example/)).toBeNull();
    expect(screen.getByText(strings['delivery.what.failed'])).toBeTruthy();
    cleanup();
  });
});
