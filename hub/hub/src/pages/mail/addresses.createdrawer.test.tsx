// Addresses and custom domains: how a person creates, finds and fixes them.
//   - Show all realms inside a create drawer switches through ?open_realm=all and keeps ?new=<kind>, and what was typed
//     comes back in the drawer that opens again (a direct switch closed it with the text);
//   - the subdomain card names the subdomain while Accept any name is off; Show all realms comes before Change name;
//   - a custom domain whose setup is not done says so under it in the domain picker;
//   - retiring an address and deleting a mailbox are plain danger confirms (no typing);
//   - a domain under review says support has it, Check now is off, and no step is the person's to do;
//   - a domain whose read failed keeps the way back to Domains;
//   - a failed read of the offered domains is said with Try again in New alias and in the subdomain drawer;
//   - the drawers after a create have no Cancel; a lost first-mailbox create proved by Check again ends on its address;
//   - the Remove-in-All-realms band sits below the setup steps; no duplicate DKIM note; failing steps carry a warning;
//   - a verified domain whose mail already arrives says only the signing records are left;
//   - the Home widget's Create mailbox opens the drawer; catch-all preselects the default mailbox; the subdomain drawer's
//     domain choice is locked with its name; Add domain has a subtitle and its Add says what it waits for;
//   - a create that answers late leaves the drawer opened meanwhile as it is; leaving a new address asks when anything was
//     typed or chosen.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import kitStrings from '@kit/strings.en.json';
import { MB_MAIN, PD_MAIN, PD_TWO, world } from './fixtures';
import { domainStepState, parseDomain, type Domain } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '', setRealm: undefined as undefined | ((id: string) => void) }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, setRealm: shell.setRealm, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 8000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = 'd00000000000000000000009';
beforeEach(() => {
  shell.realmId = fixtureWorld.realms[0]!.id;
  shell.setRealm = vi.fn();
});

/** A custom domain's own read. */
const domainRow = (o: { state: string; mx: 'ok' | 'missing'; dkim: 'ok' | 'missing'; proved?: boolean }) => {
  const n = 'new.example.test';
  return {
    id: ID, name: n, name_unicode: n, state: o.state, review: null, mx_state: o.mx, dkim_state: o.dkim, catch_all_enabled: false, catch_all_mailbox_id: null,
    realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1,
    dns_records: [
      { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: 'hoody-verify=1', observed: o.proved === false ? [] : ['hoody-verify=1'] },
      { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: o.mx === 'ok' ? ['mx1.hoody.email'] : [] },
      { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: o.dkim === 'ok' ? ['hdy1.dkim.hoody.email'] : [] },
    ],
  };
};
const domainRule = (o: Parameters<typeof domainRow>[0]) => reply(routes.domain, () => answers.ok(domainRow(o)));
const account = (o: Record<string, unknown> = {}) => reply(routes.account, () => answers.ok({
  state: 'active', subdomain: { label: 'ada', platform_domain_id: PD_MAIN.id, domain_name: `ada.${PD_MAIN.name}` }, subdomain_catch_all: true, default_mailbox_id: MB_MAIN,
  sending_state: 'ok', holds: [], subdomain_changed_at: NOW - 40 * 86400, created_at: NOW - 40 * 86400, ...o,
}));
const domainsFail = reply(routes.platformDomains, () => answers.refused(500, 'SERVER_ERROR'));

/** An address begins its line: a mailbox in the list of its own, an alias or a throwaway in the table under it. */
async function rowAction(address: string, action: string): Promise<void> {
  const find = () => [...screen.queryAllByRole('listitem'), ...screen.queryAllByRole('row')].find((r) => (r.textContent ?? '').startsWith(address));
  await waitFor(() => expect(find()).toBeTruthy(), WAIT);
  const row = find()!;
  const inline = within(row).queryByRole('button', { name: action });
  if (inline) return void (await userEvent.click(inline));
  await userEvent.click(within(row).getAllByRole('button', { name: /more|actions|⋯/i })[0]!);
  await userEvent.click(await screen.findByRole('menuitem', { name: new RegExp(action) }, WAIT));
}

describe('Show all realms inside a create drawer', () => {
  it('switches through ?open_realm=all, keeps ?new=alias and the drawer, and the typed fields come back in All realms', async () => {
    const r = await renderPage(page, { path: '/mail/addresses?new=alias' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'hello');
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.label'] }), 'Shop');
    await userEvent.click(await within(d).findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all', new: 'alias' }), WAIT);
    expect(shell.setRealm).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: new RegExp(strings['addr.newAlias']) })).toBeInTheDocument();
    cleanup();
    // The page mounts again in All realms (the shell's switch): the same drawer, with what was typed.
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses?new=alias', realm: 'all' });
    const again = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    expect((within(again).getByRole('textbox', { name: strings['addr.local'] }) as HTMLInputElement).value).toBe('hello');
    expect((within(again).getByRole('textbox', { name: strings['addr.label'] }) as HTMLInputElement).value).toBe('Shop');
    cleanup();
  });

  it('the subdomain drawer\'s band keeps ?new=subdomain too', async () => {
    const r = await renderPage(page, { path: '/mail/addresses?new=subdomain' });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await userEvent.click(await within(d).findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.search).toMatchObject({ open_realm: 'all', new: 'subdomain' }), WAIT);
    expect(shell.setRealm).not.toHaveBeenCalled();
    cleanup();
  });
});

describe('a create that answers late', () => {
  for (const [kind, title, route] of [['mailbox', 'addr.newMailbox', routes.mailboxAdd], ['alias', 'addr.newAlias', routes.addressAdd]] as const) {
    it(`the ${kind}'s answer leaves the throwaway drawer opened meanwhile, and what was typed there, as it is`, async () => {
      let answer!: () => void;
      const gate = new Promise<void>((res) => { answer = res; });
      const sent: unknown[] = [];
      const slow = reply(route, async (q) => { sent.push(q.body); await gate; return answers.ok({ id: 'ad00000000000000000000aa', address: `desk@${PD_MAIN.name}` }); });
      const r = await renderPage(page, { path: `/mail/addresses?new=${kind}`, rules: [slow] });
      const d = await screen.findByRole('dialog', { name: new RegExp(strings[title]) }, WAIT);
      await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'desk');
      const create = within(d).getByRole('button', { name: strings[kind === 'alias' ? 'addr.createAlias' : 'addr.create'] });
      await waitFor(() => expect(isOff(create)).toBe(false), WAIT);
      await userEvent.click(create);
      await waitFor(() => expect(sent).toHaveLength(1), WAIT);

      await act(async () => { await r.router.navigate({ href: '/mail/addresses?new=throwaway' } as never); });
      const other = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
      const label = within(other).getByRole('textbox', { name: strings['addr.label'] }) as HTMLInputElement;
      expect(label.value).toBe('');
      await userEvent.type(label, 'Shop');
      await act(async () => { answer(); await gate; await new Promise((res) => setTimeout(res, 300)); });
      expect(r.router.state.location.search).toMatchObject({ new: 'throwaway' });
      expect(screen.getByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) })).toBeInTheDocument();
      expect((screen.getByRole('textbox', { name: strings['addr.label'] }) as HTMLInputElement).value).toBe('Shop');
      cleanup();
    });
  }
});

describe('leaving a new address', () => {
  const pick = async (d: HTMLElement, field: string, option: RegExp) => {
    await userEvent.click(within(d).getByRole('button', { name: new RegExp(field) }));
    await userEvent.click(await screen.findByRole('option', { name: option }, WAIT));
  };
  const open = async () => {
    await renderPage(page, { path: '/mail/addresses?new=throwaway' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
    await within(d).findByRole('button', { name: new RegExp(strings['addr.mailbox']) }, WAIT);
    return d;
  };

  it('asks when only the day it stops working was chosen', async () => {
    const d = await open();
    await pick(d, strings['addr.expires'], new RegExp(`^${strings['addr.days_other'].replace('{{count}}', '30')}`));
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kitStrings['drawer.discardAsk'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('asks when only another mailbox was chosen', async () => {
    const d = await open();
    const box = within(d).getByRole('button', { name: new RegExp(strings['addr.mailbox']) });
    await userEvent.click(box);
    const others = (await screen.findAllByRole('option', undefined, WAIT)).filter((o) => o.getAttribute('aria-selected') !== 'true');
    await userEvent.click(others[0]!);
    await userEvent.keyboard('{Escape}');
    expect(await screen.findByText(kitStrings['drawer.discardAsk'], undefined, WAIT)).toBeInTheDocument();
    cleanup();
  });

  it('nothing typed or chosen: it closes at once', async () => {
    await open();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) })).toBeNull(), WAIT);
    expect(screen.queryByText(kitStrings['drawer.discardAsk'])).toBeNull();
    cleanup();
  });
});

describe('the subdomain card', () => {
  it('Accept any name off: the card names the subdomain to copy', async () => {
    await renderPage(page, { path: '/mail/addresses', rules: [account({ subdomain_catch_all: false })] });
    const card = (await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT)).closest('section')!;
    await waitFor(() => expect(within(card).getByText(strings['subdomain.domainLabel'])).toBeTruthy(), WAIT);
    expect(within(card).getByText('ada.hoody.email')).toBeTruthy();
    cleanup();
  });

  it('in one realm, Show all realms is the header action and Change name is off in the menu', async () => {
    await renderPage(page, { path: '/mail/addresses' });
    const card = (await screen.findByRole('heading', { name: strings['subdomain.title'] }, WAIT)).closest('section')!;
    const all = await within(card).findByRole('button', { name: strings['realm.showAll'] }, WAIT);
    const more = within(card).getByRole('button', { name: /more|actions|⋯/i });
    expect(all.compareDocumentPosition(more) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(more);
    const rename = await screen.findByRole('menuitem', { name: new RegExp(strings['subdomain.rename']) }, WAIT);
    expect(rename.getAttribute('aria-disabled')).toBe('true');
    expect(rename).toHaveAccessibleDescription(strings['subdomain.allRealmsOnly']);
    cleanup();
  });
});

describe('the domain picker says when a custom domain\'s setup is not done', () => {
  it('a verified domain whose MX records are missing carries the warning; a working one none', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses?new=alias', realm: 'all' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(`${strings['pdomain.label']}$`) }, WAIT));
    // The warning is said once, under @mail.example.test (the working @ada.example.test has none).
    const verified = await screen.findByRole('option', { name: /@mail\.example\.test/ }, WAIT);
    const said = screen.getAllByRole('option').filter((o) => (o.textContent ?? '').includes(strings['pdomain.state.verified']));
    expect(said).toEqual([verified]);
    cleanup();
  });

  it('a failing domain says email may not arrive', async () => {
    shell.realmId = 'all';
    await renderPage(page, { state: 'domainFailing', path: '/mail/addresses?new=alias', realm: 'all' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await userEvent.click(await within(d).findByRole('button', { name: new RegExp(`${strings['pdomain.label']}$`) }, WAIT));
    expect(await screen.findByRole('option', { name: /@ada\.example\.test/ }, WAIT)).toHaveTextContent(strings['pdomain.state.failing']);
    cleanup();
  });
});

describe('retiring an address and deleting a mailbox ask with a plain danger confirm', () => {
  it.each([['signups@ada.hoody.email', 'addr.burn'], ['work@ada.hoody.email', 'addr.delete']] as const)('%s: no name to type, the confirm button is on', async (row, action) => {
    await renderPage(page, { path: '/mail/addresses' });
    await rowAction(row, strings[action]);
    const dlg = await screen.findByRole('alertdialog', undefined, WAIT);
    expect(within(dlg).queryByRole('textbox')).toBeNull();
    expect(isOff(within(dlg).getByRole('button', { name: strings[action] }))).toBe(false);
    cleanup();
  });
});

describe('a domain under review', () => {
  it('says support is reviewing it, Check now is off and says why, and no step opens as the person\'s to do', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'review', mx: 'missing', dkim: 'missing', proved: true })] });
    expect(await screen.findByText(strings['domain.review'], undefined, WAIT)).toBeTruthy();
    const check = screen.getByRole('button', { name: new RegExp(strings['domain.check']) });
    expect(isOff(check)).toBe(true);
    expect(check).toHaveAccessibleDescription(strings['domain.checkReview']);
    expect(screen.queryByText((text) => text.includes(strings['domain.why.prove']))).toBeNull();
    expect(screen.queryByText((text) => text.includes(strings['domain.why.receive']))).toBeNull();
    cleanup();
  });

  it('domainStepState: proof waits on support and the record steps come after it', () => {
    const d = parseDomain(domainRow({ state: 'review', mx: 'missing', dkim: 'missing' })) as Domain;
    expect([domainStepState(d, 'prove'), domainStepState(d, 'receive'), domainStepState(d, 'sign')]).toEqual(['wait', 'later', 'later']);
    const p = parseDomain(domainRow({ state: 'pending_proof', mx: 'missing', dkim: 'ok' })) as Domain;
    expect([domainStepState(p, 'prove'), domainStepState(p, 'receive'), domainStepState(p, 'sign')]).toEqual(['now', 'now', 'done']);
  });
});

describe('a domain whose read failed keeps the way back', () => {
  it('the trail leads to Domains', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.refused(500, 'SERVER_ERROR'))] });
    const trail = await screen.findByRole('list', { name: /breadcrumbs/i }, WAIT);
    expect(within(trail).getByRole('link', { name: strings['tab.domains'] }).getAttribute('href') ?? '').toContain('/mail/domains');
    cleanup();
  });
});

describe('the offered domains failed to load', () => {
  it('New alias says so with Try again, never "no domain is available"', async () => {
    await renderPage(page, { path: '/mail/addresses?new=alias', rules: [domainsFail] });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newAlias']) }, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['domains.failed']).filter((n) => !n.closest('[hidden]'))).toHaveLength(1), WAIT);
    expect(within(d).getByRole('button', { name: /try again/i })).toBeInTheDocument();
    // Said nowhere on screen (the band and the Create button's reason name the failed read instead).
    expect(within(d).queryByText(strings['pdomain.none'])).toBeNull();
    expect(within(d).getByRole('button', { name: strings['addr.createAlias'] })).toHaveAccessibleDescription(strings['domains.failed']);
    cleanup();
  });

  it('the subdomain drawer says so with Try again, no "Choose a domain", and no bare "." after the name', async () => {
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/addresses?new=subdomain', realm: 'all', rules: [domainsFail] });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    await waitFor(() => expect(within(d).getAllByText(strings['domains.failed']).filter((n) => !n.closest('[hidden]'))).toHaveLength(1), WAIT);
    expect(within(d).getByRole('button', { name: /try again/i })).toBeInTheDocument();
    expect(within(d).queryByText(strings['pdomain.pick'])).toBeNull();
    expect(Array.from(d.querySelectorAll('[class~="suffix"]')).map((n) => n.textContent)).not.toContain('.');
    cleanup();
  });
});

describe('after a create', () => {
  it('the first mailbox\'s receipt has Open Inbox and no Cancel', async () => {
    await renderPage(page, { state: 'empty', path: '/mail/addresses?new=mailbox' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'hello');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create);
    const made = await screen.findByRole('button', { name: strings['addr.openInbox'] }, WAIT);
    const receipt = made.closest('[role="dialog"]') as HTMLElement;
    expect(within(receipt).queryByRole('button', { name: /^cancel$/i })).toBeNull();
    cleanup();
  });

  it('a throwaway\'s receipt has Done and no Cancel', async () => {
    await renderPage(page, { path: '/mail/addresses?new=throwaway' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newThrowaway']) }, WAIT);
    const create = within(d).getByRole('button', { name: strings['addr.createThrowaway'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create);
    await within(d).findByRole('button', { name: strings['addr.done'] }, WAIT);
    expect(within(d).queryByRole('button', { name: /^cancel$/i })).toBeNull();
    cleanup();
  });

  it('a first mailbox whose answer was lost: Check again that proves it made ends on its address and Open Inbox', async () => {
    await renderPage(page, { path: '/mail/addresses?new=mailbox', rules: world({ empty: true, create: 'lostApplied' as never }) });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['addr.newMailbox']) }, WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: strings['addr.local'] }), 'hello');
    const create = within(d).getByRole('button', { name: strings['addr.create'] });
    await waitFor(() => expect(create.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    await userEvent.click(create);
    await userEvent.click(await within(d).findByRole('button', { name: strings['held.check'] }, WAIT));
    const open = await screen.findByRole('button', { name: strings['addr.openInbox'] }, WAIT);
    expect(within(open.closest('[role="dialog"]') as HTMLElement).getByText(/^hello@/)).toBeInTheDocument();
    cleanup();
  });
});

describe('a domain\'s page', () => {
  it('in one realm, the Remove-in-All-realms band comes after the setup steps, and Remove is off in the menu with the reason', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'verified', mx: 'missing', dkim: 'ok' })] });
    const band = await screen.findByText(strings['domain.allRealmsNote'], undefined, WAIT);
    const steps = screen.getByText(strings['domain.step.prove']);
    expect(steps.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const remove = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove).toHaveAccessibleDescription(strings['domain.allRealmsOnly']);
    cleanup();
  });

  it('the signing step says its "add both once" a single time', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'verified', mx: 'ok', dkim: 'missing' })] });
    await screen.findByText((text) => text.includes(strings['domain.why.sign']), undefined, WAIT);
    expect(screen.queryByText(strings['domain.dkimOnce'])).toBeNull();
    cleanup();
  });

  it('a failing domain\'s steps still to do carry the warning', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'failing', mx: 'missing', dkim: 'ok' })] });
    await screen.findByText((text) => text.includes(strings['domain.why.receive']), undefined, WAIT);
    expect(document.querySelectorAll('[class~="tone_warn"]').length).toBeGreaterThan(0);
    cleanup();
  });

  it('verified with MX found: no "email won\'t arrive", only the signing records left', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'verified', mx: 'ok', dkim: 'missing' })] });
    expect(await screen.findByText(strings['domain.verifiedSignBand'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByText(strings['domain.verifiedBand'])).toBeNull();
    cleanup();
  });

  it('verified with MX missing: email won\'t arrive yet', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'verified', mx: 'missing', dkim: 'missing' })] });
    expect(await screen.findByText(strings['domain.verifiedBand'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByText(strings['domain.verifiedSignBand'])).toBeNull();
    cleanup();
  });
});

describe('small flow fixes', () => {
  it('the Home widget\'s Create mailbox opens the New mailbox drawer', async () => {
    // A text button in the compact empty state: pressing it goes to the drawer's address.
    const r = await renderPage({ ...page, load: () => import('./widget') }, { state: 'firstUse' });
    await userEvent.click(await screen.findByRole('button', { name: strings['empty.mail.action'] }, WAIT));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/mail/addresses'), WAIT);
    expect(r.router.state.location.search).toMatchObject({ new: 'mailbox' });
    cleanup();
  });

  it('catch-all on a working domain with several mailboxes starts on the default mailbox', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [domainRule({ state: 'active', mx: 'ok', dkim: 'ok' })] });
    const sw = await screen.findByRole('switch', { name: (n) => n.includes(strings['domain.catchAll']) }, WAIT);
    await waitFor(() => expect(isOff(sw)).toBe(false), WAIT);
    expect(screen.queryByText(strings['domain.catchAllPick'])).toBeNull();
    cleanup();
  });

  it('the subdomain drawer in one realm locks its domain choice with its name', async () => {
    const two = reply(routes.platformDomains, () => answers.ok({ items: [
      { id: PD_MAIN.id, name: PD_MAIN.name, is_default: true, subdomains: true, usable: true },
      { id: PD_TWO.id, name: PD_TWO.name, is_default: false, subdomains: true, usable: true },
    ] }));
    await renderPage(page, { path: '/mail/addresses?new=subdomain', rules: [two] });
    const d = await screen.findByRole('dialog', undefined, WAIT);
    const radios = await within(d).findAllByRole('radio', undefined, WAIT);
    expect(radios.length).toBeGreaterThan(1);
    for (const r of radios) expect(isOff(r)).toBe(true);
    cleanup();
  });

  it('Add domain: a subtitle, and the Add that is off says what it waits for', async () => {
    await renderPage(page, { path: '/mail/domains?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['domain.add']) }, WAIT);
    expect(within(d).getByText(strings['domain.subtitle'])).toBeTruthy();
    await waitFor(() => expect(within(d).getByRole('button', { name: strings['domain.add'] })).toHaveAccessibleDescription(strings['domain.reason.empty']), WAIT);
    cleanup();
  });
});
