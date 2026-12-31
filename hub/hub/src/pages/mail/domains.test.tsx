// Custom domains as a person reads them:
//   - a proved domain whose mail records are still missing reads "Setup incomplete" with a band, and after Check now
//     the open step moves on to the first step still to do;
//   - the records say where to add them and that a DNS provider may add the domain to the name, and each value reads whole;
//   - one domain's page in one realm offers the switch to All realms (Remove is offered there);
//   - each domain's name is a link to its page;
//   - catch-all picks the only mailbox there is, and with none says to create one first, with the way there;
//   - Add domain says in its footer what Add waits for;
//   - a search with no result talks about domains; an account Email is not offered to yet gets the calm state.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type { ShellData } from '@kit';
import { MB_MAIN, PROOF_NEW } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import recStrings from './parts/domains/Domains.strings.en.json';

const shell = vi.hoisted(() => ({ realmId: '', setRealm: undefined as undefined | ((id: string) => void) }));
vi.mock('@shell/context', async (orig) => {
  const mod = await orig<Record<string, unknown>>();
  return { ...mod, useShellData: (): ShellData => ({ realms: [], realmId: shell.realmId, setRealm: shell.setRealm, computers: fixtureWorld.computers.map((c) => ({ id: c.id, name: c.name })) }) };
});
const WAIT = { timeout: 5000 };
const NOW = Math.floor(Date.now() / 1000);
const ID = 'd00000000000000000000009';
beforeEach(() => {
  shell.realmId = fixtureWorld.realms[0]!.id;
  shell.setRealm = vi.fn();
});

/** A domain's own read: proved or not, MX found or not, DKIM found. */
const domain = (o: { proved: boolean; mx: boolean; state: string; checked?: boolean }) => {
  const n = 'new.example.test';
  const seen = (v: string[]) => (o.checked === false ? null : v);
  return {
    id: ID, name: n, name_unicode: n, state: o.state, review: null, mx_state: o.mx ? 'ok' : 'missing', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null,
    realm_ids: [], last_check_at: NOW - 600, next_check_at: NOW + 600, created_at: NOW - 86400, revision: 1,
    dns_records: [
      { record: 'proof', type: 'TXT', name: `_hoody.${n}`, value: 'hoody-verify=1', observed: seen(o.proved ? ['hoody-verify=1'] : []) },
      { record: 'mx', type: 'MX', name: n, value: 'mx1.hoody.email', priority: 10, observed: seen(o.mx ? ['mx1.hoody.email'] : []) },
      { record: 'dkim', type: 'CNAME', name: `hdy1._domainkey.${n}`, value: 'hdy1.dkim.hoody.email', observed: seen(['hdy1.dkim.hoody.email']) },
    ],
  };
};
const tmpl = (k: string, v: Record<string, string>) => Object.entries(v).reduce((s, [a, b]) => s.replace(`{{${a}}}`, b), k);

describe('a proved domain whose mail records are missing', () => {
  it('reads Setup incomplete with a band, and after Check now the next step to do is the open one', async () => {
    let proved = false;
    const read = reply(routes.domain, () => answers.ok(proved ? domain({ proved: true, mx: false, state: 'verified' }) : domain({ proved: false, mx: false, state: 'pending_proof' })));
    const check = reply(routes.domainCheck, () => { proved = true; return answers.ok(domain({ proved: true, mx: false, state: 'verified' })); });
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [read, check] });
    await waitFor(() => expect(screen.getByText((text) => text.includes(strings['domain.why.prove']))).toBeTruthy(), WAIT);
    await userEvent.click(screen.getByRole('button', { name: new RegExp(strings['domain.check']) }));
    await waitFor(() => expect(screen.getAllByText(strings['domain.state.verified']).length).toBeGreaterThan(0), WAIT);
    await waitFor(() => expect(screen.getByText((text) => text.includes(strings['domain.why.receive']))).toBeTruthy(), WAIT);
    expect(screen.queryByText((text) => text.includes(strings['domain.why.prove']))).toBeNull();
    expect(screen.getByText(strings['domain.verifiedBand'])).toBeTruthy();
    cleanup();
  });

  it('the records say a DNS provider may add the domain to the name', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok(domain({ proved: false, mx: false, state: 'pending_proof' })))] });
    await waitFor(() => expect(screen.getByText(tmpl(strings['domain.dnsHint'], { domain: 'new.example.test' }))).toBeTruthy(), WAIT);
    cleanup();
  });

  it('a record\'s name and value each have a Copy button in sight, named for that record', async () => {
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok(domain({ proved: false, mx: false, state: 'pending_proof' })))] });
    const what = tmpl(recStrings['rec.title'], { type: 'TXT' });
    const name = await screen.findByRole('button', { name: tmpl(recStrings['rec.copyName'], { what }) }, WAIT);
    const value = screen.getByRole('button', { name: tmpl(recStrings['rec.copyValue'], { what }) });
    // A field's own button, never a fact row's copy (that one is hidden until hover).
    for (const b of [name, value]) expect(String(b.className)).not.toMatch(/factCopy/);
    cleanup();
  });

  // The proof is published in the open DNS and typed or compared by eye on another device: never dots.
  it('every record\'s name and value read whole, the proof with its 32 hex digits too', async () => {
    const d = domain({ proved: false, mx: false, state: 'pending_proof' });
    const proof = { ...d.dns_records[0]!, value: PROOF_NEW };
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [reply(routes.domain, () => answers.ok({ ...d, dns_records: [proof, ...d.dns_records.slice(1)] }))] });
    const rec = await screen.findByRole('group', { name: tmpl(recStrings['rec.title'], { type: 'TXT' }) }, WAIT);
    expect(rec).toHaveTextContent(proof.name);
    expect(rec).toHaveTextContent(PROOF_NEW);
    expect(rec).not.toHaveTextContent('••••');
    cleanup();
  });
});

describe('one domain\'s page in one realm', () => {
  it('offers Show all realms and Remove is off with the All-realms reason; in All realms Remove is offered', async () => {
    await renderPage(page, { path: '/mail/domains/d00000000000000000000001' });
    await userEvent.click(await screen.findByRole('button', { name: strings['realm.showAll'] }, WAIT));
    expect(shell.setRealm).toHaveBeenCalledWith('all');
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const removeOne = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(removeOne.getAttribute('aria-disabled')).toBe('true');
    expect(removeOne).toHaveAccessibleDescription(strings['domain.allRealmsOnly']);
    cleanup();
    shell.realmId = 'all';
    await renderPage(page, { path: '/mail/domains/d00000000000000000000001', realm: 'all' });
    await screen.findByRole('button', { name: new RegExp(strings['domain.check']) }, WAIT);
    expect(screen.queryByRole('button', { name: strings['realm.showAll'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const removeAll = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    await waitFor(() => expect(removeAll.getAttribute('aria-disabled')).not.toBe('true'), WAIT);
    cleanup();
  });
});

describe('the domains list', () => {
  it('each name is a link to its page', async () => {
    await renderPage(page, { path: '/mail/domains' });
    const link = await screen.findByRole('link', { name: 'my-app.example.test' }, WAIT);
    expect(link.getAttribute('href') ?? '').toMatch(/\/mail\/domains\/d0[0-9a-f]+$/);
    cleanup();
  });

  it('a search with no result talks about domains', async () => {
    // The search comes with the ninth domain; a few are read at a glance.
    const items = Array.from({ length: 9 }, (_, i) => ({ id: `d0000000000000000000001${i}`, name: `app${i}.example.test`, name_unicode: `app${i}.example.test`, state: 'active', review: null, mx_state: 'ok', dkim_state: 'ok', catch_all_enabled: false, catch_all_mailbox_id: null, realm_ids: [], last_check_at: NOW - 3600, next_check_at: NOW + 3600, created_at: NOW - 86400, revision: 1 }));
    await renderPage(page, { path: '/mail/domains?q=zzzz-no-such-domain', rules: [reply(routes.domains, () => answers.ok({ items, next_cursor: null }))] });
    await waitFor(() => expect(screen.getByText(strings['domain.noMatch'])).toBeTruthy(), WAIT);
    cleanup();
  });

  it('Email not offered yet: the calm state, no Add domain', async () => {
    await renderPage(page, { state: 'notPilot', path: '/mail/domains' });
    expect(await screen.findByText(strings['notYet.title'], undefined, WAIT)).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['domain.add'] })).toBeNull();
    cleanup();
  });
});

describe('catch-all on a working domain', () => {
  const working = reply(routes.domain, () => answers.ok(domain({ proved: true, mx: true, state: 'active' })));
  it('with one mailbox: it is picked, so the switch is on offer', async () => {
    const one = reply(routes.mailboxes, () => answers.ok({
      items: [{
        id: MB_MAIN, address: 'ada@hoody.email', display_name: 'Ada', signature_text: '', state: 'active', role: 'owner', unread: { inbox: 0, held: 0, spam: 0 },
        storage: { used_bytes: 1, max_bytes: 2048 * 1024 * 1024, as_of: NOW - 300 }, plus_addressing: true, created_at: NOW - 86400, retention_days: 'none', trash_days: 30,
        realm_ids: [fixtureWorld.realms[0]!.id], project_id: null, pgp_encrypt_fingerprint: null, revision: 1, is_default: true,
      }],
      next_cursor: null,
    }));
    await renderPage(page, { path: `/mail/domains/${ID}`, rules: [working, one] });
    const sw = await screen.findByRole('switch', { name: (n) => n.includes(strings['domain.catchAll']) }, WAIT);
    await waitFor(() => expect(isOff(sw)).toBe(false), WAIT);
    expect(screen.queryByText(strings['domain.catchAllPick'])).toBeNull();
    cleanup();
  });

  it('with no mailbox: it says to create one first, with the way there', async () => {
    await renderPage(page, { state: 'empty', path: `/mail/domains/${ID}`, rules: [working] });
    const link = await screen.findByRole('link', { name: strings['compose.noBoxYet'] }, WAIT);
    expect(link.getAttribute('href') ?? '').toContain('/mail/addresses?new=mailbox');
    cleanup();
  });
});

describe('Add domain says what Add waits for', () => {
  const footerLine = () => document.querySelector('[data-drawer-reason]')?.textContent ?? '';
  it('no name yet, then a name that is not a domain', async () => {
    await renderPage(page, { path: '/mail/domains?new=1' });
    const d = await screen.findByRole('dialog', { name: new RegExp(strings['domain.add']) }, WAIT);
    await waitFor(() => expect(footerLine()).toBe(strings['domain.reason.empty']), WAIT);
    await userEvent.type(within(d).getByRole('textbox', { name: new RegExp(strings['domain.name']) }), 'bad');
    await waitFor(() => expect(footerLine()).toBe(strings['domain.reason.bad']), WAIT);
    cleanup();
  });
});
