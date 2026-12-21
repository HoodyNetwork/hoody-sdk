// Vitest: Billing > Documents and what a credential or account may do. A token that may not read billing details still
// lists its documents; it is told so on the card (never shown details), gets the buyer redacted on a document, and cannot
// create an invoice or edit details. A suspended account changes nothing (every change says why). A hold belongs to the
// account that sent it: another account shown never sees or frees it. The tax ID and a full id never show in the list.
// A frame's or the one-file Hub's refusal (made by the real shared.js) is explained by the kit with its link, never as a
// token's limit.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply } from '@core';
import { bump, identity, setIdentity } from '@core/ctx';
import { resetChanges } from '@core/changes';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import kit from '@kit/states/strings.en.json';
import { docRoutes } from './documents/data';
import { DOC_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const PATH = '/billing?view=documents';

/** The served shared.js, read from the disk (a page reaches nothing outside pages/ by import); vitest runs from the
 *  package root or from hub/. */
const sharedSource = (): string => {
  const at = [join(process.cwd(), 'public/auth/shared.js'), join(process.cwd(), '../public/auth/shared.js')].find((p) => existsSync(p));
  if (!at) throw new Error('shared.js not found from ' + process.cwd());
  return readFileSync(at, 'utf8');
};
type Refusal = { code: string } & Record<string, unknown>;
type Entry = Record<string, unknown> | null;
interface Seam {
  standaloneHandoffRoute(m: string, p: string): Entry;
  standaloneHandoffError(r: Entry): Refusal;
  framedRefusedError(): Refusal;
}
/** The real shared.js, loaded with the page attribute `standalone` ('' is the one-file Hub's default build, 'sensitive'
 *  hands off the reads too; undefined: a served page), as core/billing-documents.shared.test.ts loads it. */
function shared(standalone?: string): Seam {
  if (standalone === undefined) document.documentElement.removeAttribute('data-hub-standalone');
  else document.documentElement.setAttribute('data-hub-standalone', standalone);
  const src = sharedSource().replace(/^'use strict';/, '');
  const tail = '\n;return { standaloneHandoffRoute: standaloneHandoffRoute, standaloneHandoffError: standaloneHandoffError, framedRefusedError: framedRefusedError };';
  const seam = (new Function(src + tail) as () => Seam)();
  document.documentElement.removeAttribute('data-hub-standalone');
  return seam;
}
/** The refusal shared.js makes of a documents route in that build, before sending (null: it is sent). */
function handoff(standalone: string, method: string, path: string): Refusal | null {
  const s = shared(standalone);
  const r = s.standaloneHandoffRoute(method, path);
  return r ? s.standaloneHandoffError(r) : null;
}
/** A rule refusing its route unsent with that refusal, as core's request helpers reject it (nothing reaches the server). */
const unsent = (route: (typeof docRoutes)[keyof typeof docRoutes], e: Refusal) =>
  reply(route, () => {
    throw { ...e, kind: 'not_sent' };
  });
afterEach(() => document.documentElement.removeAttribute('data-hub-standalone'));

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: rights and accounts', { timeout: 90_000 }, () => {
  it('a token without the right to read billing details: the list reads, the card says so, nothing identity-bearing shows', async () => {
    await renderPage(page, { state: 'documents-denied', path: PATH });
    await screen.findByText(s['doc.profile.denied'], undefined, T);
    await screen.findByText('INV-20261217-000001', undefined, T);
    expect(screen.queryByText('Acme Client Ltd')).toBeNull();
    expect(screen.queryByRole('button', { name: s['doc.profile.edit'] })).toBeNull();
    expect(screen.queryByRole('button', { name: s['doc.profile.add'] })).toBeNull();
  });

  it('a suspended account: every change is off with the reason', async () => {
    await renderPage(page, { state: 'banned', path: `${PATH}&docsel=${DOC_IDS.noBuyer}` });
    const d = await screen.findByRole('dialog', { name: /^Invoice / }, T);
    const re = await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T);
    expect(re).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull(), T);
    expect(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T)).toHaveAttribute('aria-disabled', 'true');
    expect(await screen.findByRole('button', { name: s['doc.profile.clear'] }, T)).toHaveAttribute('aria-disabled', 'true');
    for (const b of await screen.findAllByRole('button', { name: s['doc.gen.action'] }, T)) expect(b).toHaveAttribute('aria-disabled', 'true');
  });

  it("a held save belongs to its account: another account shown never sees it", async () => {
    await renderPage(page, { path: PATH, rules: docRules({ save: 'pending' }) });
    await screen.findByText('Acme Client Ltd', undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T));
    const d = await screen.findByRole('dialog', { name: s['doc.edit.title'] }, T);
    const f = within(d).getByRole('textbox', { name: new RegExp(`^${s['doc.f.city']}`) });
    await userEvent.clear(f);
    await userEvent.type(f, 'Porto');
    await userEvent.click(within(d).getByRole('button', { name: s['doc.edit.save'] }));
    await screen.findByText(s['doc.held.save'], undefined, T);
    const was = identity();
    act(() => {
      setIdentity({ id: 'ad00000000000000000000ff', banned: false });
      bump('account');
    });
    await waitFor(() => expect(screen.queryByText(s['doc.held.save'])).toBeNull(), T);
    act(() => {
      setIdentity(was);
      bump('account');
    });
    expect(docsSent.filter((x) => x.route === 'saveProfile')).toHaveLength(1);
  });

  it('a token that lacks the right to read billing details (refused before sending) is told so, and cannot create an invoice', async () => {
    await renderPage(page, { path: PATH, rules: [unsent(docRoutes.profile, { code: 'TOKEN_LACKS', perm: 'financial.billing.read_details' })] });
    await screen.findByText(s['doc.profile.denied'], undefined, T);
    const g = await screen.findByRole('grid', { name: s['doc.buy.title'] }, T).catch(() => screen.findByRole('table', { name: s['doc.buy.title'] }, T));
    await within(g).findByText('AI balance', undefined, T);
    expect(within(g).getAllByRole('button', { name: s['doc.gen.action'] })[0]).toHaveAttribute('aria-disabled', 'true');
    expect(screen.queryByText(s['doc.gen.waiting'])).toBeNull();
  });

  it("the one-file Hub's 'sensitive' build: the details read hands off to the Hoody Hub with its link, never the token sentence", async () => {
    const e = handoff('sensitive', 'GET', '/wallet/billing-profile')!;
    expect(e.code).toBe('STANDALONE_READ_HANDOFF');
    await renderPage(page, { path: PATH, rules: [unsent(docRoutes.profile, e)] });
    await screen.findByText(kit['err.standaloneRead'], undefined, T);
    expect(screen.getAllByRole('link', { name: kit['handoff.open'] }).length).toBeGreaterThan(0);
    expect(screen.queryByText(s['doc.profile.denied'])).toBeNull();
    expect(screen.queryByText(s['doc.profile.failed'])).toBeNull();
  });

  it('a framed page: the details read says to open the Hub in its own tab, never the token sentence', async () => {
    await renderPage(page, { path: PATH, rules: [unsent(docRoutes.profile, shared().framedRefusedError())] });
    await screen.findByText(kit['err.framed'], undefined, T);
    expect(screen.queryByText(s['doc.profile.denied'])).toBeNull();
  });

  it("the one-file Hub's default build: Save hands off to the Hoody Hub with the settings words and link", async () => {
    const e = handoff('', 'PATCH', '/wallet/billing-profile')!;
    expect(e.code).toBe('STANDALONE_SETTINGS_HANDOFF');
    await renderPage(page, { path: PATH, rules: [unsent(docRoutes.saveProfile, e)] });
    await screen.findByText('Acme Client Ltd', undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T));
    const d = await screen.findByRole('dialog', { name: s['doc.edit.title'] }, T);
    const f = within(d).getByRole('textbox', { name: new RegExp(`^${s['doc.f.city']}`) });
    await userEvent.clear(f);
    await userEvent.type(f, 'Porto');
    await userEvent.click(within(d).getByRole('button', { name: s['doc.edit.save'] }));
    await within(d).findByText(kit['err.standaloneSettings'], undefined, T);
    expect(within(d).getByRole('link', { name: kit['handoff.open'] })).toBeInTheDocument();
    expect(within(d).queryByText(s['doc.edit.failed'])).toBeNull();
  });

  it("the one-file Hub's default build: Create invoice hands off to the Hoody Hub with the settings words and link", async () => {
    const e = handoff('', 'POST', `/wallet/invoices/generate/${'a'.repeat(24)}`)!;
    expect(e.code).toBe('STANDALONE_SETTINGS_HANDOFF');
    await renderPage(page, { path: PATH, rules: [unsent(docRoutes.generate, e)] });
    const g = await screen.findByRole('grid', { name: s['doc.buy.title'] }, T).catch(() => screen.findByRole('table', { name: s['doc.buy.title'] }, T));
    const row = (await within(g).findAllByText('AI balance', undefined, T))[0]!.closest('[role="row"], tr') as HTMLElement;
    await userEvent.click(within(row).getByRole('button', { name: s['doc.gen.action'] }));
    const q = await screen.findByRole('alertdialog', { name: s['doc.gen.title'] }, T).catch(() => screen.findByRole('dialog', { name: s['doc.gen.title'] }, T));
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await screen.findByText(kit['err.standaloneSettings'], undefined, T);
    expect(screen.getAllByRole('link', { name: kit['handoff.open'] }).length).toBeGreaterThan(0);
    expect(screen.queryByText(s['doc.gen.failed'])).toBeNull();
    expect(docsSent.filter((x) => x.route === 'generate')).toHaveLength(0);
  });

  it("the one-file Hub's default build: Replace invoice hands off with the kit's settings words and link, never the page's", async () => {
    const e = handoff('', 'POST', `/wallet/invoices/${DOC_IDS.noBuyer}/reissue`)!;
    expect(e.code).toBe('STANDALONE_SETTINGS_HANDOFF');
    await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.noBuyer}`, rules: [unsent(docRoutes.reissue, e)] });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261214-000002' }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
    const name = 'Replace INV-20261214-000002?';
    const q = await screen.findByRole('alertdialog', { name }, T).catch(() => screen.findByRole('dialog', { name }, T));
    await userEvent.click(within(q).getByRole('button', { name: s['doc.reissue.confirm'] }));
    await within(d).findByText(kit['err.standaloneSettings'], undefined, T);
    expect(within(d).getAllByRole('link', { name: kit['handoff.open'] }).length).toBeGreaterThan(0);
    expect(within(d).queryByText(s['doc.reissue.failed'])).toBeNull();
  });

  it("the one-file Hub's 'sensitive' build: Download hands off with the kit's read words and link, never the page's", async () => {
    const e = handoff('sensitive', 'GET', `/wallet/invoices/${DOC_IDS.rental}/pdf`)!;
    expect(e.code).toBe('STANDALONE_READ_HANDOFF');
    await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.rental}`, rules: [unsent(docRoutes.pdf, e)] });
    const d = await screen.findByRole('dialog', { name: /^Invoice / }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.download'] }, T));
    await within(d).findByText(kit['err.standaloneRead'], undefined, T);
    expect(within(d).queryByText(s['doc.pdf.failed'])).toBeNull();
  });

  it('the list never shows a full id or the tax ID', async () => {
    await renderPage(page, { path: PATH });
    await screen.findByText('INV-20261217-000001', undefined, T);
    const text = document.body.textContent ?? '';
    expect(text).not.toMatch(/\b[0-9a-f]{24}\b/);
    expect(text).not.toContain('509 999 990');
  });
});
