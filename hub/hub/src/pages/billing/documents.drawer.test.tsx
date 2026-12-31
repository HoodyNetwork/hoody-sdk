// Vitest: Billing > Documents, one document. The drawer shows the buyer as issued (a change to the billing details since
// does not move it), and says why there is none: issued without details, a token that may not read them, an older document.
// Linked documents open in the drawer both ways (replaced by / replaces, a credit note's original). Request replacement asks
// first, showing the invoice, the unchanged amount, the buyer now and the buyer on the replacement, then sends the revision
// it showed and opens the replacement.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { docDate } from './documents/columns';
import { DOC_IDS, EXTRA_IDS, SHEET_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import paper from './documents/paper.strings.en.json';
import page from './page';
import s from './strings.en.json';

// West of UTC, so a date shown on the local calendar instead of the issuer's (UTC) reads the day before.
process.env.TZ = 'America/Los_Angeles';

const T = { timeout: 20000 };
/** The values shown beside one fact label inside `scope`. */
const factValues = (scope: HTMLElement, label: string) => within(scope).queryAllByText(label, { selector: 'dt' }).map((dt) => dt.nextElementSibling?.textContent ?? '');
const at = (id: string) => `/billing?view=documents&docsel=${id}`;
const drawer = () => screen.findByRole('dialog', { name: /^(Invoice|Receipt|Credit note|Older document) / }, T);
const reissues = () => docsSent.filter((x) => x.route === 'reissue');

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: the document drawer', { timeout: 90_000 }, () => {
  it('a credit note stored with a negative total: Total credited is positive, its line is negative, the list shows it positive', async () => {
    await renderPage(page, { path: at(DOC_IDS.credit) });
    const d = await drawer();
    await within(d).findByText(s['doc.totalCredited'], undefined, T);
    expect(within(d).queryByText(s['doc.total'])).toBeNull();
    // Total credited reads $5.00, right under the one item line, which reads −$5.00.
    expect(d.querySelector('[data-ledger-total] dd')).toHaveTextContent(/^\$5\.00$/);
    expect(within(d).getAllByText('−$5.00')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    const row = (await screen.findByText('CN-20261217-000001', undefined, T)).closest('[role="row"], tr') as HTMLElement;
    expect(row.textContent).toContain('$5.00');
    expect(row.textContent).not.toContain('−');
  });

  it('marks all it stands in, up to the page, for the print; closed, the marks are gone', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental) });
    const d = await drawer();
    const sheet = await waitFor(() => d.querySelector('[data-document-paper]') as HTMLElement ?? Promise.reject(new Error('no sheet')), T);
    const holds = [...document.querySelectorAll('*')].filter((el) => el !== sheet && el.contains(sheet));
    expect(holds).toContain(document.body);
    expect([...document.querySelectorAll('[data-paper-way]')]).toEqual(holds);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(document.querySelectorAll('[data-paper-way]')).toHaveLength(0), T);
  });

  it('the payment stands there shortened, never whole; its button copies the whole one', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental) });
    const d = await drawer();
    const copy = await within(d).findByRole('button', { name: paper['payment.copy'] }, T);
    expect(factValues(d, s['doc.f.payment'])).toEqual([expect.stringMatching(/^[0-9a-f]{4}…[0-9a-f]{4}$/)]);
    expect(d.textContent).not.toMatch(/[0-9a-f]{24}/);
    const whole = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    await userEvent.click(copy);
    await waitFor(() => expect(whole).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f]{24}$/)), T);
  });

  it('shows the buyer as issued, not the billing details saved since', async () => {
    await renderPage(page, { path: '/billing?view=documents' });
    // Change the saved city first.
    await screen.findByText('Acme Client Ltd', undefined, T);
    await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T));
    const ed = await screen.findByRole('group', { name: s['doc.edit.title'] }, T);
    const city = within(ed).getByRole('textbox', { name: new RegExp(`^${s['doc.f.city']}`) });
    await userEvent.clear(city);
    await userEvent.type(city, 'Porto');
    await userEvent.click(within(ed).getByRole('button', { name: s['doc.edit.save'] }));
    await waitFor(() => expect(screen.queryByRole('group', { name: s['doc.edit.title'] })).toBeNull(), T);
    // The invoice still shows Lisbon.
    await userEvent.click(await screen.findByText('INV-20261217-000001', undefined, T));
    const d = await drawer();
    await within(d).findByText(/12 Harbour Street, 1100-148 Lisbon/, undefined, T);
    expect(within(d).queryByText(/Porto/)).toBeNull();
  });

  it('a replaced invoice names its replacement and opens it; the replacement links back', async () => {
    await renderPage(page, { path: at(DOC_IDS.replaced) });
    let d = await drawer();
    await within(d).findByText(/It was replaced by INV-20261212-000004/, undefined, T);
    await userEvent.click(within(d).getByRole('button', { name: s['doc.openSuccessor'] }));
    d = await screen.findByRole('dialog', { name: 'Invoice INV-20261212-000004' }, T);
    await userEvent.click(await within(d).findByRole('button', { name: 'Invoice INV-20261208-000003' }, T));
    await screen.findByRole('dialog', { name: 'Invoice INV-20261208-000003' }, T);
  });

  it("a credit note opens its original", async () => {
    await renderPage(page, { path: at(DOC_IDS.credit) });
    const d = await screen.findByRole('dialog', { name: 'Credit note CN-20261217-000001' }, T);
    await userEvent.click(await within(d).findByRole('button', { name: 'Invoice INV-20261217-000001' }, T));
    await screen.findByRole('dialog', { name: 'Invoice INV-20261217-000001' }, T);
  });

  it('says why there is no buyer: issued without details (replaceable), redacted, older', async () => {
    const r = await renderPage(page, { path: at(DOC_IDS.noBuyer) });
    await within(await drawer()).findByText(s['doc.buyer.missingReissue'], undefined, T);
    r.unmount();
    resetDocsFixture();
    const r2 = await renderPage(page, { path: at(DOC_IDS.rental), rules: docRules({ denied: true }) });
    const d = await drawer();
    await within(d).findByText(s['doc.buyer.redacted'], undefined, T);
    expect(within(d).queryByText('Acme Client Ltd')).toBeNull();
    r2.unmount();
    resetDocsFixture();
    await renderPage(page, { path: at(DOC_IDS.legacy) });
    await within(await drawer()).findByText(s['doc.buyer.legacy'], undefined, T);
  });

  it('Request replacement asks first, shows what changes and what does not, sends the revision shown and opens the replacement', async () => {
    await renderPage(page, { path: at(DOC_IDS.noBuyer) });
    const d = await drawer();
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
    const q = await screen.findByRole('alertdialog', { name: 'Replace INV-20261214-000002?' }, T).catch(() => screen.findByRole('dialog', { name: 'Replace INV-20261214-000002?' }, T));
    await within(q).findByText(s['doc.reissue.body'], undefined, T);
    await within(q).findByText('$20.00 (unchanged)', undefined, T);
    await within(q).findByText(s['doc.buyer.missingShort'], undefined, T);
    // The buyer on the replacement in full: name, attention, address, tax ID and invoice email.
    expect(factValues(q, s['doc.reissue.buyerNext'])[0]).toMatch(/^Acme Client Ltd, 12 Harbour Street, 1100-148 Lisbon/);
    expect(factValues(q, s['doc.f.attention'])).toEqual(['Ada Lovelace']);
    expect(factValues(q, s['doc.f.tax_id'])).toEqual(['PT 509 999 990']);
    expect(factValues(q, s['doc.f.invoice_email'])).toEqual(['billing@acme.example']);
    expect(reissues()).toHaveLength(0);
    await userEvent.click(within(q).getByRole('button', { name: s['doc.reissue.confirm'] }));
    await waitFor(() => expect(reissues()).toHaveLength(1), T);
    expect(reissues()[0]!.body).toEqual({ expected_profile_version: 1 });
    const next = await screen.findByRole('dialog', { name: /^Invoice INV-20261217-0001\d\d$/ }, T);
    await within(next).findByText('Acme Client Ltd', undefined, T);
  });

  it('Print prints the sheet, the number has its copy button, and a paid invoice does not say it is open', async () => {
    // The test browser has no print: this one notes the sheet that stands on the page as it is called.
    const printed: string[] = [];
    vi.stubGlobal('print', () => printed.push(Array.from(document.querySelectorAll('[data-document-paper]'), (x) => x.textContent).join(' | ')));
    await renderPage(page, { path: at(DOC_IDS.rental) });
    const d = await drawer();
    expect(await within(d).findByRole('button', { name: new RegExp(paper['number.copy']) }, T)).toBeEnabled();
    expect(within(d).queryByText(/^Not paid/)).toBeNull();
    expect(within(d).queryByRole('link', { name: paper.pay })).toBeNull();
    await userEvent.click(within(d).getByRole('button', { name: paper.print }));
    expect(printed).toHaveLength(1);
    expect(printed[0]).toContain('INV-20261217-000001');
    expect(printed[0]).not.toContain(' | ');
    vi.unstubAllGlobals();
  });

  it('an invoice names its server, its days and the payment, and leads to the server', async () => {
    await renderPage(page, { path: at(SHEET_IDS.server), rules: docRules({ sheets: true }) });
    const d = await drawer();
    await within(d).findByText('Server Swift Otter, Singapore', undefined, T);
    expect(within(d).getByText('Dec 17, 2026 to Jan 16, 2027')).toBeInTheDocument();
    expect(factValues(d, s['doc.f.payment'])[0]).toMatch(/^ac00…003c/);
    expect(within(d).getByRole('link', { name: 'Open Swift Otter' }).getAttribute('href')).toContain('server=a1b2c3d4e5f60718293a4b01');
  });

  it('an unpaid invoice says so, and Pay now leads to the payment of its server', async () => {
    await renderPage(page, { path: at(SHEET_IDS.unpaid), rules: docRules({ sheets: true }) });
    const d = await drawer();
    await within(d).findByText('Not paid · issued Dec 17, 2026', undefined, T);
    const href = within(d).getByRole('link', { name: paper.pay }).getAttribute('href') ?? '';
    expect(href).toContain('checkout=pay');
    expect(href).toContain('sub=a1b2c3d4e5f60718293a4b02');
    expect(within(d).getByRole('button', { name: s['doc.download'] })).toBeEnabled();
  });

  it('with no billing details saved, Request replacement says to add them first', async () => {
    await renderPage(page, { state: 'documents-none', path: at(DOC_IDS.noBuyer) });
    const d = await drawer();
    await within(d).findByText(s['doc.buyer.missing'], undefined, T);
    expect(within(d).queryByRole('button', { name: s['doc.reissue.action'] })).toBeNull();
  });

  it('a sale paid from three balances: Amount paid is its total, never the wallet part, with each part it came from', async () => {
    await renderPage(page, { path: at(EXTRA_IDS.splitSale), rules: docRules({ extra: true }) });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261217-000052' }, T);
    await within(d).findByText(s['doc.settle.paid'], { selector: 'dt' }, T);
    expect(factValues(d, s['doc.settle.paid'])).toEqual(['$34.90']);
    expect(factValues(d, s['doc.settle.from.wallet'])).toEqual(['$20.00']);
    expect(factValues(d, s['doc.settle.from.promo'])).toEqual(['$10.00']);
    expect(factValues(d, s['doc.settle.from.reward'])).toEqual(['$4.90']);
  });

  it('a credit note is no payment: no Paid with or Amount paid, the day it was credited and what went back where', async () => {
    await renderPage(page, { path: at(EXTRA_IDS.splitCredit), rules: docRules({ extra: true }) });
    const d = await screen.findByRole('dialog', { name: 'Credit note CN-20261217-000002' }, T);
    await within(d).findByText(s['doc.settle.creditedOn'], { selector: 'dt' }, T);
    expect(factValues(d, s['doc.settle.creditedOn'])).toEqual(['Dec 15, 2026']);
    expect(factValues(d, s['doc.settle.method'])).toEqual([]);
    expect(factValues(d, s['doc.settle.paid'])).toEqual([]);
    expect(factValues(d, s['doc.settle.to.wallet'])).toEqual(['$2.00']);
    expect(factValues(d, s['doc.settle.to.reward'])).toEqual(['$2.90']);
  });

  it('dates are on the issuer calendar (UTC, as the PDF): issued 00:30 UTC on 17 December reads Dec 17 west of UTC', async () => {
    // The zone is in effect: the local calendar says the 16th.
    expect(new Date('2026-12-17T00:30:00.000Z').getDate()).toBe(16);
    expect(docDate('2026-12-17T00:30:00.000Z')).toBe('Dec 17, 2026');
    await renderPage(page, { path: at(EXTRA_IDS.splitSale), rules: docRules({ extra: true }) });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261217-000052' }, T);
    await within(d).findByText(s['doc.f.issued'], { selector: 'dt' }, T);
    expect(factValues(d, s['doc.f.issued'])).toEqual(['Dec 17, 2026']);
    expect(factValues(d, s['doc.settle.at'])).toEqual(['Dec 17, 2026']);
    expect(within(d).queryByText(/Dec 16, 2026/)).toBeNull();
    await userEvent.keyboard('{Escape}');
    const row = (await screen.findByText('INV-20261217-000052', undefined, T)).closest('[role="row"], tr') as HTMLElement;
    expect(row.textContent).toContain('Dec 17, 2026');
    expect(row.textContent).not.toContain('Dec 16, 2026');
  });

  it('shows the item details, the seller (no role label, as the PDF), its parent company and tax statement, and what was credited', async () => {
    await renderPage(page, { path: at(EXTRA_IDS.splitSale), rules: docRules({ extra: true }) });
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261217-000052' }, T);
    // One item, its lines under each other as the PDF prints them.
    const item = (await within(d).findByText('Dedicated server rental', undefined, T)).closest('dt')!;
    expect(Array.from(item.children, (x) => x.textContent).slice(0, 3)).toEqual(['Dedicated server rental', 'Server amber-falcon, Example City', '16 vCPU, 64 GB memory']);
    expect(item.nextElementSibling).toHaveTextContent('$34.90');
    // The record still carries role_label 'Reseller'; the drawer shows the name alone, as the PDF does.
    expect(factValues(d, s['doc.seller.name'])).toEqual(['Hoody Example Seller']);
    expect(within(d).queryByText(/Reseller|Merchant of record/)).toBeNull();
    expect(s['doc.seller.hq']).toBe('Parent company');
    expect(within(d).queryByText('Headquarters')).toBeNull();
    expect(factValues(d, s['doc.seller.hq'])[0]).toMatch(/^Hoody Example Holdings, Example \(Company no\. 11111111\), 2 Example Square/);
    expect(factValues(d, s['doc.seller.taxStatement'])).toEqual(['No tax is charged on this document (example statement).']);
    expect(factValues(d, s['doc.f.credited'])).toEqual(['$4.90']);
    expect(factValues(d, s['doc.f.remaining'])).toEqual(['$30.00']);
  });

  it('an older void duplicate with no replacement link opens the invoice its record kept', async () => {
    await renderPage(page, { path: at(EXTRA_IDS.legacyDuplicate), rules: docRules({ extra: true }) });
    const d = await drawer();
    await within(d).findByText(s['doc.state.superseded'], undefined, T);
    await userEvent.click(within(d).getByRole('button', { name: s['doc.openKeeper'] }));
    await screen.findByRole('dialog', { name: 'Older document INV-1772442900000-…eeee' }, T);
  });
});
