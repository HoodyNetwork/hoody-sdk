// A custom domain's page in one realm: the API answers the owner's reduced view (name, state and the catch-all fields;
// no setup steps or records) on a realm host. Two sessions get there, and each is told its own way to the details:
//   - a key or sign-in pinned to the realm: the steps and records show with a sign-in for the whole account (Sign out;
//     the words name no web-only step, as the terminal's button leaves the Hub);
//   - a whole-account session that picked one realm in the switcher: they show in All realms (Show all realms; no
//     Sign out, and Remove's reason says All realms, not "this key");
//   - waiting for verification also says what verifying is; lost and suspended say it all in their band and tip (a
//     suspended domain's Remove points to support, which alone can act on it);
//   - in All realms the same domain answers in full (the fixture answers as a realm host does, by the realm shown);
//   - the state chip explains itself (its word is an InfoTip term), on the reduced page and the full one;
//   - every state has its tip, and the new words exist in every language;
//   - the catch-all switches name the catch-all in every language.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, userEvent } from '@app/testing';
import { answers, fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import { DOMAIN_STATES } from './logic';
import { world } from './fixtures';
import { routes } from './routes';
import page from './page';
import strings from './strings.en.json';
import local from './parts/domains/Domains.strings.en.json';
import kitStates from '@kit/states/strings.en.json';

const REALM = fixtureWorld.realms[0]!.id;
// A key pinned to REALM (the core's realm pin), or none (a whole-account session).
const pin = vi.hoisted(() => ({ realm: null as string | null }));
vi.mock('@core', async (orig) => {
  const core = await orig<typeof Core>();
  return { ...core, useRealms: () => (pin.realm ? { selected: pin.realm, pinned: pin.realm, rows: null } : core.useRealms()) };
});
afterEach(() => {
  cleanup();
  pin.realm = null;
});

const WAIT = { timeout: 15_000 };
const ACTIVE = '/mail/domains/d00000000000000000000001'; // ada.example.test (suspended in the domainSuspended world)
const PENDING = '/mail/domains/d00000000000000000000002'; // my-app.example.test, waiting for verification
const VERIFIED = '/mail/domains/d00000000000000000000003'; // mail.example.test, setup incomplete
const shell = (o: { signOut?: () => void; setRealm?: (id: string) => void }) => ({ realms: fixtureWorld.realms, realmId: REALM, computers: [], ...o });
const signOutButton = { name: kitStates['recipe.noAccess.signOut'] };
const allRealmsButton = { name: strings['realm.showAll'] };

describe('a domain on a key pinned to one realm', { timeout: 30_000 }, () => {
  it('waiting for verification: says what verifying is, where the steps are, and offers Sign out', async () => {
    pin.realm = REALM;
    const signOut = vi.fn();
    await renderPage(page, { rules: world({ realmLimited: true, reducedDomains: true }), path: PENDING, shell: shell({ signOut, setRealm: vi.fn() }) });
    expect(await screen.findByText(local['reduced.proveTitle'], {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(local['reduced.prove'].replace('{{domain}}', 'my-app.example.test'))).toBeInTheDocument();
    // No setup steps or catch-all switch: the API sent none of what they need.
    expect(screen.queryByText(strings['domain.step.prove'])).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', allRealmsButton)).toBeNull();
    await userEvent.click(screen.getByRole('button', signOutButton));
    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it('another state: where the steps and records are, and Sign out; the chip says what the state means', async () => {
    pin.realm = REALM;
    await renderPage(page, { rules: world({ realmLimited: true, reducedDomains: true }), path: VERIFIED, shell: shell({ signOut: vi.fn() }) });
    expect(await screen.findByText(local['reduced.title'], {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(local['reduced.where'])).toBeInTheDocument();
    expect(screen.getByRole('button', signOutButton)).toBeInTheDocument();
    const term = screen.getByRole('button', { name: strings['domain.state.verified'] });
    await userEvent.click(term);
    expect(await screen.findByText(local['tip.verified'], {}, WAIT)).toBeInTheDocument();
    // Remove is off for the key's own reason.
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const remove = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove).toHaveAccessibleDescription(strings['tok.realm']);
  });
});

describe('a domain in one realm picked by a whole-account session', { timeout: 30_000 }, () => {
  it('waiting for verification: the steps show in All realms, with Show all realms and no Sign out', async () => {
    const setRealm = vi.fn();
    await renderPage(page, { rules: world({ reducedDomains: true }), path: PENDING, shell: shell({ signOut: vi.fn(), setRealm }) });
    expect(await screen.findByText(local['reduced.proveTitle'], {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(local['reduced.proveAll'].replace('{{domain}}', 'my-app.example.test'))).toBeInTheDocument();
    expect(screen.queryByText(local['reduced.prove'].replace('{{domain}}', 'my-app.example.test'))).toBeNull();
    expect(screen.queryByRole('button', signOutButton)).toBeNull();
    await userEvent.click(screen.getByRole('button', allRealmsButton));
    expect(setRealm).toHaveBeenCalledWith('all');
  });

  it('another state: the details show in All realms; Show all realms, no Sign out', async () => {
    await renderPage(page, { rules: world({ reducedDomains: true }), path: VERIFIED, shell: shell({ signOut: vi.fn(), setRealm: vi.fn() }) });
    expect(await screen.findByText(local['reduced.title'], {}, WAIT)).toBeInTheDocument();
    expect(screen.getByText(local['reduced.whereAll'])).toBeInTheDocument();
    expect(screen.queryByText(local['reduced.where'])).toBeNull();
    expect(screen.getByRole('button', allRealmsButton)).toBeInTheDocument();
    expect(screen.queryByRole('button', signOutButton)).toBeNull();
    // Remove is off with the All realms reason, not the key's.
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const remove = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove).toHaveAccessibleDescription(strings['domain.allRealmsOnly']);
  });

  it('suspended: the band and the chip say it all, no setup-details state under them; Remove sends to support, not All realms', async () => {
    await renderPage(page, { rules: world({ reducedDomains: true, domainSuspended: true }), path: ACTIVE, shell: shell({ signOut: vi.fn(), setRealm: vi.fn() }) });
    expect(await screen.findByText(strings['domain.suspended'], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(local['reduced.title'])).toBeNull();
    expect(screen.queryByRole('button', signOutButton)).toBeNull();
    // The API refuses to remove a suspended domain from any view: its reason is the support one.
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const remove = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(remove).toHaveAccessibleDescription(strings['domain.suspendedRemove']);
  });

  it('lost: the band says it, no setup-details state; Remove is for All realms', async () => {
    const lost = { id: 'd00000000000000000000001', name: 'ada.example.test', state: 'lost', catch_all_enabled: false, catch_all_mailbox_id: null };
    await renderPage(page, { rules: [reply(routes.domain, () => answers.ok(lost)), ...world({ reducedDomains: true })], path: ACTIVE, shell: shell({ signOut: vi.fn(), setRealm: vi.fn() }) });
    expect(await screen.findByText(strings['domain.lost'], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(local['reduced.title'])).toBeNull();
    expect(screen.queryByRole('button', allRealmsButton)).toBeNull();
    expect(screen.queryByRole('button', signOutButton)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /more|actions|⋯/i }));
    const remove = await screen.findByRole('menuitem', { name: new RegExp(strings['domain.remove']) }, WAIT);
    expect(remove).toHaveAccessibleDescription(strings['domain.allRealmsOnly']);
  });

  it('in All realms the same domain answers in full: its steps and records, no reduced state', async () => {
    await renderPage(page, { rules: world({ reducedDomains: true }), path: PENDING, realm: 'all', shell: { ...shell({ signOut: vi.fn(), setRealm: vi.fn() }), realmId: 'all' } });
    expect(await screen.findByText(strings['domain.step.prove'], {}, WAIT)).toBeInTheDocument();
    expect(screen.queryByText(local['reduced.proveTitle'])).toBeNull();
    expect(screen.queryByRole('button', allRealmsButton)).toBeNull();
  });
});

describe('the full page', { timeout: 30_000 }, () => {
  it('keeps its steps, and its state chip explains itself too', async () => {
    await renderPage(page, { path: PENDING });
    const term = await screen.findByRole('button', { name: strings['domain.state.pending_proof'] }, WAIT);
    expect(screen.getAllByText(strings['domain.step.prove']).length).toBeGreaterThan(0);
    expect(screen.queryByText(local['reduced.proveTitle'])).toBeNull();
    await userEvent.click(term);
    expect(await screen.findByText(local['tip.pending_proof'], {}, WAIT)).toBeInTheDocument();
  });
});

describe('the words', () => {
  const dir = import.meta.dirname;
  const LANGS = readdirSync(join(dir, 'parts/domains')).filter((f) => /^Domains\.strings\.[\w-]+\.json$/.test(f));
  it('every domain state has a tip, in every language, and the reduced page words are in every language', () => {
    expect(LANGS.length).toBe(12);
    const keys = [...DOMAIN_STATES, 'other'].map((s) => `tip.${s}`).concat(['reduced.proveTitle', 'reduced.title', 'reduced.prove', 'reduced.where', 'reduced.proveAll', 'reduced.whereAll']);
    for (const f of LANGS) {
      const table = JSON.parse(readFileSync(join(dir, 'parts/domains', f), 'utf8')) as Record<string, string>;
      for (const k of keys) expect(table[k]?.trim(), `${f} ${k}`).toBeTruthy();
      expect(table['reduced.prove'], f).toContain('{{domain}}');
      expect(table['reduced.proveAll'], f).toContain('{{domain}}');
    }
  });
  it('the pinned-key words name no web-only step (the terminal\'s button leaves the Hub, it does not sign out)', () => {
    for (const k of ['reduced.prove', 'reduced.where'] as const) expect(local[k]).not.toMatch(/sign out|log out/i);
    expect(local['reduced.proveTitle']).toBe('Verifying your domain');
  });
  it('the catch-all switches name the catch-all in every language (the term, or its standard word)', () => {
    const CATCH = /catch-all|Catch-All|キャッチオール|캐치올/;
    const MAIN = readdirSync(dir).filter((f) => /^strings\.[\w-]+\.json$/.test(f));
    expect(MAIN.length).toBe(12);
    for (const f of MAIN) {
      const table = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Record<string, string>;
      expect(table['subdomain.catchAll'], f).toMatch(CATCH);
      expect(table['domain.catchAll'], f).toMatch(CATCH);
    }
    expect(strings['subdomain.catchAll']).toBe('Accept any name (catch-all)');
    expect(strings['domain.catchAll']).toBe('Accept any name on this domain (catch-all)');
  });
});
