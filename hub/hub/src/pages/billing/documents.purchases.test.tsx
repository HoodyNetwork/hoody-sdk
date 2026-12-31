// Vitest: Billing > Documents, Past purchases. The list asks the server for purchases still missing their document only, and
// shows what each bought, when and what was paid. Create invoice asks first, previewing the billing details saved now, sends
// their revision, opens the new invoice and takes the purchase off the list; an answer naming the invoice the purchase
// already had opens that one; details changed meanwhile are refused and said, and Create stays off until they are read
// again; details moving while the dialog asks close it; an emptied last page goes back a page; a token that may not read
// billing details cannot create one.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { findDialog } from '@app/testing.either';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { resetChanges } from '@core/changes';
import { beforeEach, describe, expect, it } from 'vitest';
import { docRoutes } from './documents/data';
import { ADA_PROFILE, DOC_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const SAVED_AT = '2026-12-01T10:00:00.000Z';
const PATH = '/billing?view=documents';
const gens = () => docsSent.filter((x) => x.route === 'generate');
const purchaseReads = () => docsSent.filter((x) => x.route === 'purchases');
/** Up to 20 purchases stand as plain rows; more (and the first read) are a table with pages. */
const purchases = () => screen.findByRole('list', { name: s['doc.buy.title'] }, T);
const ROW = 'li, [role="row"], tr';

async function create(rowText: string) {
  const row = (await screen.findAllByText(rowText, undefined, T))[0]!.closest(ROW) as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: s['doc.gen.action'] }));
  return findDialog({ name: s['doc.gen.title'] }, T);
}

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: Past purchases', { timeout: 90_000 }, () => {
  it('asks only for purchases missing their document, and shows what, when and how much', async () => {
    await renderPage(page, { path: PATH });
    const g = await purchases();
    await within(g).findByText('Dedicated server rental', undefined, T);
    await within(g).findByText('AI balance', undefined, T);
    await within(g).findByText(/, \$15\.00$/, undefined, T);
    expect(purchaseReads()[0]!.query).toMatchObject({ purchases_only: 'true', document_status: 'missing' });
    // The rental that already has an invoice is not in this list.
    expect(within(g).getAllByRole('listitem')).toHaveLength(2);
  });

  it('Create invoice previews the saved details, sends their revision, opens the invoice and drops the purchase', async () => {
    await renderPage(page, { path: PATH });
    const q = await create('AI balance');
    await within(q).findByText('Acme Client Ltd', undefined, T);
    await within(q).findByText('$15.00', undefined, T);
    expect(gens()).toHaveLength(0);
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await waitFor(() => expect(gens()).toHaveLength(1), T);
    expect(gens()[0]!.query).toEqual({ expected_profile_version: '1' });
    const d = await screen.findByRole('dialog', { name: /^Invoice INV-20261217-0001\d\d$/ }, T);
    await within(d).findByText('Acme Client Ltd', undefined, T);
    const g = await purchases();
    await waitFor(() => expect(within(g).queryByText('AI balance')).toBeNull(), T);
  });

  it('another invoice opened before the answer stays open: the new one is only in the list', async () => {
    const real = docRules().find((x) => x.route === docRoutes.generate)!.answer as (req: FixtureRequest) => FixtureAnswer;
    let open!: () => void;
    const gate = new Promise<void>((res) => { open = res; });
    let asked = 0;
    const slow = reply(docRoutes.generate, async (req) => {
      asked += 1;
      await gate;
      return real(req);
    });
    const r = await renderPage(page, { path: PATH, rules: [slow] });
    const q = await create('AI balance');
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await waitFor(() => expect(asked).toBe(1), T);
    await act(async () => { await r.router.navigate({ href: `${PATH}&docsel=${DOC_IDS.rental}` } as never); });
    await act(async () => { open(); });
    await waitFor(() => expect(gens()).toHaveLength(1), T);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), T);
    await act(async () => { await new Promise((done) => setTimeout(done, 200)); });
    expect(r.router.state.location.search).toMatchObject({ docsel: DOC_IDS.rental });
  });

  it('an answer naming the invoice the purchase already had (made meanwhile elsewhere) opens that invoice, of that purchase', async () => {
    // Another tab creates the invoice of the same purchase first; this send is answered with that invoice, replayed.
    const real = docRules().find((r) => r.route === docRoutes.generate)!.answer as (req: FixtureRequest) => FixtureAnswer;
    const replayed = reply(docRoutes.generate, (req) => {
      real(req);
      return real(req);
    });
    await renderPage(page, { path: PATH, rules: [replayed] });
    const q = await create('AI balance');
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    const d = await screen.findByRole('dialog', { name: /^Invoice INV-20261217-0001\d\d$/ }, T);
    // The invoice of the $15.00 AI purchase, never another purchase's.
    await within(d).findAllByText('$15.00', undefined, T);
    expect(within(d).queryByText('$34.90')).toBeNull();
    const made = gens().map((x) => x.route);
    expect(made).toHaveLength(2);
  });

  it('refused because the details moved: Create stays off until they are read again, then sends the new revision', async () => {
    const st = { version: 1, hold: null as Promise<void> | null };
    const sent: Record<string, string>[] = [];
    let release!: () => void;
    const rules = [
      reply(docRoutes.profile, async () => {
        if (st.hold) await st.hold;
        return answers.ok({ statusCode: 200, data: { version: st.version, profile: ADA_PROFILE, updated_at: SAVED_AT, change_ref: 'a'.repeat(32) } });
      }),
      reply(docRoutes.generate, (req) => {
        sent.push({ ...req.query });
        if (req.n > 1) return answers.refused(400, 'INVOICE_NOT_ELIGIBLE');
        st.version = 2;
        st.hold = new Promise<void>((r) => (release = r));
        return { status: 409, body: { error: 'BILLING_PROFILE_CHANGED', data: { current_version: 2 } } };
      }),
    ];
    await renderPage(page, { path: PATH, rules });
    const q = await create('AI balance');
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await screen.findByText(s['doc.gen.changed'], undefined, T);
    const g = await purchases();
    const button = () => within(within(g).getAllByText('AI balance')[0]!.closest(ROW) as HTMLElement).getByRole('button', { name: s['doc.gen.action'] });
    await waitFor(() => expect(button()).toHaveAttribute('aria-disabled', 'true'), T);
    st.hold = null;
    release();
    await waitFor(() => expect(button()).not.toHaveAttribute('aria-disabled', 'true'), T);
    const again = await create('AI balance');
    await userEvent.click(within(again).getByRole('button', { name: s['doc.gen.confirm'] }));
    await waitFor(() => expect(sent).toHaveLength(2), T);
    expect(sent.map((x) => x.expected_profile_version)).toEqual(['1', '2']);
  });

  it('the details moving while Create invoice asks close the dialog and say so; nothing is sent', async () => {
    const st = { version: 1, legal: 'Acme Client Ltd' };
    const profile = reply(docRoutes.profile, () => answers.ok({ statusCode: 200, data: { version: st.version, profile: { ...ADA_PROFILE, legal_name: st.legal }, updated_at: SAVED_AT, change_ref: 'a'.repeat(32) } }));
    const r = await renderPage(page, { path: PATH, rules: [profile] });
    const q = await create('AI balance');
    await within(q).findByText('Acme Client Ltd', undefined, T);
    st.version = 2;
    st.legal = 'Acme Holdings Ltd';
    await act(() => r.queryClient.invalidateQueries());
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: s['doc.gen.title'] }) ?? screen.queryByRole('dialog', { name: s['doc.gen.title'] })).toBeNull(), T);
    await screen.findByText(s['doc.gen.changed'], undefined, T);
    expect(gens()).toHaveLength(0);
  });

  it('an invoice made for the only purchase of the last page goes back to the page before, with its 20 purchases', async () => {
    const txs = Array.from({ length: 21 }, (_, i) => ({ id: 'ac' + (100 + i).toString(16).padStart(22, '0'), label: `Purchase ${i + 1}`, at: new Date(Date.parse('2026-12-01T00:00:00Z') - i * 86_400_000).toISOString() }));
    const row = (t: (typeof txs)[number]) => ({ id: t.id, transaction_type: 'payment', status: 'completed', amount: -5, currency: 'USD', created_at: t.at, updated_at: t.at, product_label: t.label, document_eligibility: 'missing', document: null });
    const rules = [
      reply(docRoutes.purchases, (req) => {
        const p = Math.max(1, Number(req.query.page) || 1);
        return answers.ok({ statusCode: 200, data: { transactions: txs.slice((p - 1) * 20, p * 20).map(row), pagination: { total: txs.length, page: p, limit: 20, totalPages: Math.max(1, Math.ceil(txs.length / 20)) } } });
      }),
      reply(docRoutes.generate, (req) => {
        const i = txs.findIndex((t) => req.path.endsWith(t.id));
        txs.splice(i, 1);
        return { status: 201, body: { statusCode: 201, data: { invoice_id: DOC_IDS.rental, invoice_number: 'INV-20261217-000001', document_kind: 'invoice', replayed: false } } };
      }),
    ];
    await renderPage(page, { path: `${PATH}&buypage=2`, rules });
    const q = await create('Purchase 21');
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await screen.findByRole('dialog', { name: /^Invoice / }, T);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull(), T);
    // 20 are left: they stand as plain rows, on one page.
    await screen.findByText('Purchase 1', undefined, T);
    await waitFor(() => expect(screen.getAllByRole('button', { name: s['doc.gen.action'] })).toHaveLength(20), T);
    expect(screen.queryByText('Purchase 21')).toBeNull();
  });

  it('billing details changed meanwhile: refused, said, nothing opened', async () => {
    const changed = reply(docRoutes.generate, () => answers.refused(409, 'BILLING_PROFILE_CHANGED'));
    await renderPage(page, { path: PATH, rules: [changed] });
    const q = await create('AI balance');
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await screen.findByText(s['doc.gen.changed'], undefined, T);
    expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull();
  });

  it('with no details saved, the preview says the invoice shows the account only', async () => {
    await renderPage(page, { state: 'documents-none', path: PATH });
    const q = await create('AI balance');
    await within(q).findByText(s['doc.gen.bodyNone'], undefined, T);
    await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
    await waitFor(() => expect(gens()).toHaveLength(1), T);
    expect(gens()[0]!.query).toEqual({ expected_profile_version: '0' });
  });

  it('a token that may not read billing details cannot create an invoice', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ denied: true }) });
    const g = await purchases();
    await within(g).findByText('AI balance', undefined, T);
    const b = within(g).getAllByRole('button', { name: s['doc.gen.action'] })[0]!;
    expect(b).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(b);
    expect(screen.queryByRole('dialog', { name: s['doc.gen.title'] })).toBeNull();
    expect(gens()).toHaveLength(0);
  });
});
