// Vitest: Billing > Documents, the rules without DOM (documents/logic.ts). Every wire shape the view reads passes one strict
// parser: a well-formed answer reads, each malformed field and each contradiction the API never sends is unknown (null),
// never a fact. The billing-details form sends only what changed, an emptied optional field as null, a clear alone; the
// proofs that free a held change accept only the read that shows that change.
import { describe, expect, it } from 'vitest';
import {
  EMPTY_DRAFT, type Draft, clearBody, compareDraft, displayNumber, docLine, docMoney, docTotal,draftOf, draftProblems, generateProves, isPdf, listQuery, maskTaxId,
  newChangeRef, parseDocDetail, parseDocPage, parseGenerated, parseProfileView, parsePurchasePage, parseReissued, pdfName, reissueProves, saveBody,
  saveProves, settleView, docState, STATUS_FILTERS, DOC_STATUSES, type DocDetail, type Profile, type ProfileView,
} from './documents/logic';

const ID = (n: number) => 'dc' + n.toString(16).padStart(22, '0');
const REF = 'c'.repeat(32);
const PROFILE: Profile = {
  buyer_type: 'company', legal_name: 'Acme Client Ltd', attention: 'Ada Lovelace', address_line1: '12 Harbour Street', address_line2: null,
  city: 'Lisbon', region: null, postal_code: '1100-148', country_code: 'PT', tax_id: 'PT 509 999 990', invoice_email: 'billing@acme.example',
};
const profileWire = (over: Record<string, unknown> = {}) => ({ data: { version: 3, profile: { ...PROFILE }, updated_at: '2026-12-17T10:00:00.000Z', change_ref: REF, ...over } });

const summary = (over: Record<string, unknown> = {}) => ({
  id: ID(1), user_id: 'ad0000000000000000000001', transaction_id: 'ac0000000000000000000001', invoice_number: 'INV-20261217-000001', document_kind: 'invoice',
  document_version: 1, legacy: false, status: 'paid', amount: 34.9, currency: 'USD', issue_date: '2026-12-17T10:00:00.000Z', due_date: null,
  paid_date: '2026-12-17T10:00:00.000Z', voided_at: null, replaces_invoice_id: null, original_invoice_id: null, has_buyer_details: true,
  reissue_eligible: false, created_at: '2026-12-17T10:00:00.000Z', updated_at: '2026-12-17T10:00:00.000Z', ...over,
});
const detailWire = (over: Record<string, unknown> = {}) => ({
  data: {
    ...summary(), buyer_state: 'present', buyer: { ...PROFILE }, buyer_profile_version: 3, seller: null, items: [], settlement: null,
    replaces: null, replaced_by: null, original_invoice: null, credits: [], reissue_reason: 'identified_buyer', ...over,
  },
});
const page = (rows: unknown[], total = rows.length) => ({ data: { invoices: rows, pagination: { total, page: 1, limit: 20, totalPages: 1 } } });

describe('documents logic: billing details', () => {
  it('reads details, and none before the first save', () => {
    expect(parseProfileView(profileWire())?.profile?.legal_name).toBe('Acme Client Ltd');
    expect(parseProfileView({ data: { version: 0, profile: null, updated_at: null, change_ref: null } })).toEqual({ version: 0, profile: null, updatedAt: null, changeRef: null });
  });
  it.each([
    ['version', { version: -1 }], ['version not a whole number', { version: 1.5 }], ['change_ref', { change_ref: 'XYZ' }],
    ['profile missing', { profile: undefined }], ['updated_at', { updated_at: 'yesterday' }],
    ['details at revision 0', { version: 0 }], ['a saved revision with no time', { updated_at: null }],
  ])('a malformed or contradictory answer is unknown: %s', (_, over) => {
    const w = profileWire(over as Record<string, unknown>);
    if ((over as Record<string, unknown>).profile === undefined && 'profile' in over) delete (w.data as Record<string, unknown>).profile;
    expect(parseProfileView(w)).toBeNull();
  });
  it.each([
    ['buyer_type', 'person'], ['legal_name', ''], ['legal_name', 'x'.repeat(161)], ['country_code', 'pt'], ['country_code', 'PRT'],
    ['address_line1', null], ['city', 7], ['tax_id', 'x'.repeat(65)], ['invoice_email', 'x'.repeat(255)],
  ])('a profile field out of shape is unknown: %s = %j', (f, v) => {
    expect(parseProfileView(profileWire({ profile: { ...PROFILE, [f]: v } }))).toBeNull();
  });
});

describe('documents logic: documents', () => {
  it('reads a page of summaries with its server total', () => {
    const p = parseDocPage(page([summary(), summary({ id: ID(2), invoice_number: 'RCPT-20261210-000004', document_kind: 'wallet_receipt', has_buyer_details: false })], 30));
    expect(p?.rows.map((r) => r.kind)).toEqual(['invoice', 'wallet_receipt']);
    expect(p?.total).toBe(30);
  });
  it.each([
    ['id', { id: 'nope' }], ['number', { invoice_number: 'inv 1' }], ['kind', { document_kind: 'receipt' }], ['status', { status: 'open' }],
    ['amount', { amount: '34.90' }], ['amount precision', { amount: 34.901 }], ['currency', { currency: 'usd' }], ['issue date', { issue_date: 'today' }],
    ['legacy flag', { legacy: 'no' }], ['version', { document_version: 2 }],
    ['legacy with a current version', { legacy: true }], ['the unclassified kind on a current document', { document_kind: 'legacy' }],
    ['void with no void time', { status: 'void' }], ['a void time on a live document', { voided_at: '2026-12-17T10:00:00.000Z' }],
    ['replaceable while it names its buyer', { reissue_eligible: true }],
  ])('a malformed or contradictory summary fails the whole page: %s', (_, over) => {
    expect(parseDocPage(page([summary(over)]))).toBeNull();
  });
  it('an older document may be void without a void time and keeps its classified kind', () => {
    const p = parseDocPage(page([summary({ legacy: true, document_version: null, status: 'void', invoice_number: 'INV-1734400000000-A1B2C3D4' })]));
    expect(p?.rows[0]?.legacy).toBe(true);
  });
  it('more rows than the total, or one id twice, is not a page', () => {
    expect(parseDocPage(page([summary()], 0))).toBeNull();
    expect(parseDocPage(page([summary(), summary()]))).toBeNull();
  });

  it('reads a detail with the buyer as issued', () => {
    const d = parseDocDetail(detailWire(), ID(1));
    expect(d?.buyer?.legal_name).toBe('Acme Client Ltd');
    expect(d?.buyerVersion).toBe(3);
  });
  it('reads what a document is about, and leaves an unknown kind or id out without failing the document', () => {
    const about = (service: unknown) => { const d = parseDocDetail(detailWire({ service }), ID(1)); expect(d).not.toBeNull(); return d!.belongsTo; };
    expect(about({ subject: { name: 'Swift Otter' }, reference: { type: 'subscription', id: ID(7) } })).toEqual({ type: 'subscription', id: ID(7), name: 'Swift Otter' });
    expect(about({ subject: null, reference: { type: 'rental', id: ID(7) } })).toEqual({ type: 'rental', id: ID(7), name: null });
    for (const none of [null, undefined, 'x', {}, { reference: null }, { reference: { type: 'something new', id: ID(7) } }, { reference: { type: 'rental', id: 7 } }, { reference: { type: 'rental', id: 'a/b?c' } }]) expect(about(none)).toBeNull();
  });
  it('a detail of another document than the one asked for is unknown', () => {
    expect(parseDocDetail(detailWire(), ID(9))).toBeNull();
  });
  it.each([
    ['present without a buyer', { buyer: null }],
    ['redacted with a buyer', { buyer_state: 'redacted' }],
    ['missing while the summary says details', { buyer_state: 'missing', buyer: null }],
    ['present while the summary says none', { has_buyer_details: false }],
    ['a successor on a live document', { replaced_by: { id: ID(4), invoice_number: 'INV-20261217-000004', document_kind: 'invoice', status: 'paid' } }],
    ['replaceable with a reason that is not eligible', { has_buyer_details: false, buyer_state: 'missing', buyer: null, buyer_profile_version: null, reissue_eligible: true, reissue_reason: 'profile_required' }],
    ['a predecessor out of step with the summary', { replaces: { id: ID(3), invoice_number: 'INV-20261208-000003', document_kind: 'invoice', status: 'void' } }],
    ['a buyer state the API never sends', { buyer_state: 'unknown' }],
    ['a reason the API never sends', { reissue_reason: 'maybe' }],
    ['four detail lines', { items: [{ description: 'x', details: ['a', 'b', 'c', 'd'], amount: 1 }] }],
  ])('a contradictory or malformed detail is unknown: %s', (_, over) => {
    expect(parseDocDetail(detailWire(over), ID(1))).toBeNull();
  });
  it('an eligible document a credential may not replace reads: the eligible reason without the action (a token)', () => {
    const d = parseDocDetail(detailWire({ has_buyer_details: false, buyer_state: 'missing', buyer: null, buyer_profile_version: null, reissue_eligible: false, reissue_reason: 'eligible' }), ID(1));
    expect(d).not.toBeNull();
    expect(d?.reissueEligible).toBe(false);
    expect(d?.reissueReason).toBe('eligible');
  });
  it('an older number as the API once issued it (milliseconds, a lowercase hex ending) reads, in a page and a detail', () => {
    const n = 'INV-1772442900000-eeeeeeeeeeeeeeeeeeeeeeee';
    const row = summary({ id: ID(2), legacy: true, document_version: null, document_kind: 'legacy', invoice_number: n, has_buyer_details: false });
    expect(parseDocPage(page([summary(), row]))?.rows[1]?.number).toBe(n);
    expect(parseDocDetail({ data: { ...detailWire().data, ...row, buyer_state: 'legacy_unknown', buyer: null, buyer_profile_version: null, reissue_reason: 'insufficient_evidence' } }, ID(2))?.number).toBe(n);
    expect(displayNumber(n)).toBe('INV-1772442900000-…eeee');
    // The server's own name is kept (not rebuilt: the built one would read "receipt" here).
    expect(pdfName(`Hoody-invoice-${n}.pdf`, 'wallet_receipt', n)).toBe(`Hoody-invoice-${n}.pdf`);
    expect(pdfName(null, 'legacy', n)).toBe(`Hoody-invoice-${n}.pdf`);
  });
  it('the sold parts of a detail read: seller tax statement, credited and remaining amounts, a recorded keeper', () => {
    const seller = { legal_name: 'S', role_label: 'Reseller', address: null, tax_statement: 'No tax is charged.', headquarters: { legal_name: 'HQ', registration_number: '1', address: null } };
    const d = parseDocDetail(detailWire({ seller, credited_amount: 4.9, remaining_amount: 30 }), ID(1));
    expect(d?.seller).toMatchObject({ roleLabel: 'Reseller', taxStatement: 'No tax is charged.', headquarters: { legalName: 'HQ' } });
    expect([d?.creditedAmount, d?.remainingAmount]).toEqual([4.9, 30]);
    expect(d?.supersededBy).toBeNull();
    const old = { legacy: true, document_version: null, document_kind: 'legacy', status: 'void', invoice_number: 'INV-1772000000000-ffffffffffffffffffffffff', has_buyer_details: false, paid_date: null };
    const keeper = ID(50).toUpperCase();
    const dup = parseDocDetail(detailWire({ ...old, buyer_state: 'legacy_unknown', buyer: null, buyer_profile_version: null, reissue_reason: 'superseded', billing_details: { superseded_by: keeper } }), ID(1));
    expect(dup?.supersededBy).toBe(ID(50));
    expect(dup && docState(dup)).toBe('superseded');
    // Only a void document has a keeper; a value that is no id is no link.
    expect(parseDocDetail(detailWire({ billing_details: { superseded_by: ID(50) } }), ID(1))?.supersededBy).toBeNull();
    expect(parseDocDetail(detailWire({ ...old, buyer_state: 'legacy_unknown', buyer: null, buyer_profile_version: null, reissue_reason: 'superseded', billing_details: { superseded_by: 'INV-1' } }), ID(1))?.supersededBy).toBeNull();
  });
  it('a credential that may not read the buyer gets a redacted detail, which reads', () => {
    const d = parseDocDetail(detailWire({ buyer_state: 'redacted', buyer: null, buyer_profile_version: null }), ID(1));
    expect(d?.buyerState).toBe('redacted');
    expect(d?.buyer).toBeNull();
  });
});

describe('documents logic: purchases and change answers', () => {
  const tx = (over: Record<string, unknown> = {}) => ({ id: 'ac0000000000000000000040', amount: -34.9, currency: 'USD', created_at: '2026-12-13T10:00:00.000Z', product_label: 'Dedicated server rental', document_eligibility: 'missing', document: null, ...over });
  const txPage = (rows: unknown[]) => ({ data: { transactions: rows, pagination: { total: rows.length, page: 1, limit: 20, totalPages: 1 } } });
  it('Past purchases: a missing row reads with what was paid', () => {
    expect(parsePurchasePage(txPage([tx()]))?.rows[0]).toMatchObject({ amount: 34.9, label: 'Dedicated server rental', eligibility: 'missing' });
  });
  it('Past purchases: a row that is not missing its document fails the list (only eligible missing rows are this list)', () => {
    expect(parsePurchasePage(txPage([tx(), tx({ id: 'ac0000000000000000000041', document_eligibility: 'not_eligible' })]))).toBeNull();
    expect(parsePurchasePage(txPage([tx({ document_eligibility: 'issued', document: { id: ID(1), invoice_number: 'INV-20261217-000001', document_kind: 'invoice', status: 'paid' } })]))).toBeNull();
  });
  it('an issued purchase must name its document, and a missing one none', () => {
    expect(parsePurchasePage(txPage([tx({ document_eligibility: 'issued' })]), null)).toBeNull();
    expect(parsePurchasePage(txPage([tx({ document: { id: ID(1), invoice_number: 'INV-20261217-000001', document_kind: 'invoice', status: 'paid' } })]), null)).toBeNull();
  });
  it('a generation answer reads; the legacy kind is not one', () => {
    expect(parseGenerated({ data: { invoice_id: ID(9), invoice_number: 'INV-20261217-000009', document_kind: 'invoice', replayed: true } })?.replayed).toBe(true);
    expect(parseGenerated({ data: { invoice_id: ID(9), invoice_number: 'INV-20261217-000009', document_kind: 'legacy', replayed: false } })).toBeNull();
  });
  it('a replacement answer must name the document replaced and a new invoice', () => {
    const ok = { data: { invoice_id: ID(9), invoice_number: 'INV-20261217-000009', document_kind: 'invoice', replayed: false, replaces_invoice_id: ID(2) } };
    expect(parseReissued(ok, ID(2))?.replacesId).toBe(ID(2));
    expect(parseReissued(ok, ID(3))).toBeNull();
    expect(parseReissued({ data: { ...ok.data, invoice_id: ID(2) } }, ID(2))).toBeNull();
  });
});

describe('documents logic: the form', () => {
  const view: ProfileView = { version: 3, profile: PROFILE, updatedAt: '2026-12-17T10:00:00.000Z', changeRef: REF };
  it('a save sends only what changed, against the revision read, with its own reference', () => {
    const d: Draft = { ...draftOf(PROFILE), city: '  Porto ' };
    expect(saveBody(view, d, 'd'.repeat(32))).toEqual({ expected_version: 3, change_ref: 'd'.repeat(32), city: 'Porto' });
  });
  it('an emptied optional field is sent as null (removed); a required one is refused before sending', () => {
    expect(saveBody(view, { ...draftOf(PROFILE), attention: ' ' }, REF)).toEqual({ expected_version: 3, change_ref: REF, attention: null });
    expect(saveBody(view, { ...draftOf(PROFILE), city: '' }, REF)).toBeNull();
    expect(draftProblems({ ...draftOf(PROFILE), city: '' }).city).toBe('required');
  });
  it('nothing changed: nothing to send', () => {
    expect(saveBody(view, draftOf(PROFILE), REF)).toBeNull();
  });
  it('a first save sends every filled field and no empty one', () => {
    const first: ProfileView = { version: 0, profile: null, updatedAt: null, changeRef: null };
    const d: Draft = { ...EMPTY_DRAFT, legal_name: 'Ada Lovelace', buyer_type: 'individual', address_line1: '1 Rua', city: 'Lisboa', country_code: 'PT' };
    expect(saveBody(first, d, REF)).toEqual({ expected_version: 0, change_ref: REF, legal_name: 'Ada Lovelace', buyer_type: 'individual', address_line1: '1 Rua', city: 'Lisboa', country_code: 'PT' });
  });
  it('international input is kept: letters of any script in names, tax IDs and postal codes', () => {
    const d: Draft = { ...draftOf(PROFILE), legal_name: '株式会社エイダ', city: 'Zürich', tax_id: 'CHE-123.456.789', postal_code: 'SW1A 1AA' };
    expect(draftProblems(d)).toEqual({});
  });
  it.each([
    ['tax_id', 'A'], ['tax_id', '-12'], ['postal_code', '12_34'], ['invoice_email', 'not an email'], ['country_code', 'XX'], ['legal_name', 'Ada\u0007'],
    ['legal_name', 'Ada' + String.fromCharCode(0x2028) + 'Corp'],
  ])('a value the API would refuse is named before sending: %s = %j', (f, v) => {
    expect(draftProblems({ ...draftOf(PROFILE), [f]: v })[f as keyof Draft]).toBe('invalid');
  });
  it('a value over its limit is too long', () => {
    expect(draftProblems({ ...draftOf(PROFILE), city: 'x'.repeat(101) }).city).toBe('tooLong');
  });
  it('clear is sent alone, and only when there are details', () => {
    expect(clearBody(view, REF)).toEqual({ expected_version: 3, change_ref: REF, clear: true });
    expect(clearBody({ ...view, profile: null }, REF)).toBeNull();
  });
  it('a conflict compares the details saved now with the draft, field by field', () => {
    const now: Profile = { ...PROFILE, city: 'Porto' };
    expect(compareDraft(now, { ...draftOf(PROFILE), attention: '' })).toEqual([
      { field: 'attention', saved: 'Ada Lovelace', yours: '' },
      { field: 'city', saved: 'Porto', yours: 'Lisbon' },
    ]);
  });
  it('a change reference is 32 lowercase hex characters', () => {
    expect(newChangeRef()).toMatch(/^[0-9a-f]{32}$/);
    expect(newChangeRef((n) => n.fill(255))).toBe('f'.repeat(32));
  });
});

describe('documents logic: the proofs of a held change', () => {
  it('a save is proved only by a later revision carrying its own reference', () => {
    const id = { expected: 3, ref: REF, clear: false };
    expect(saveProves(id, [[{ version: 4, profile: PROFILE, updatedAt: 'x', changeRef: REF }]])).toBe('applied');
    expect(saveProves(id, [[{ version: 4, profile: PROFILE, updatedAt: 'x', changeRef: 'e'.repeat(32) }]])).toBeUndefined();
    expect(saveProves(id, [[{ version: 3, profile: PROFILE, updatedAt: 'x', changeRef: REF }]])).toBeUndefined();
    expect(saveProves({ ...id, clear: true }, [[{ version: 4, profile: PROFILE, updatedAt: 'x', changeRef: REF }]])).toBeUndefined();
    expect(saveProves({ ...id, clear: true }, [[{ version: 4, profile: null, updatedAt: 'x', changeRef: REF }]])).toBe('applied');
  });
  it('a generation is proved by its own purchase naming a live document', () => {
    const doc = { id: ID(9), number: 'INV-20261217-000009', kind: 'invoice', status: 'paid' };
    expect(generateProves({ tx: 't1' }, [[{ id: 't1', eligibility: 'issued', document: doc }]])).toBe('applied');
    expect(generateProves({ tx: 't1' }, [[{ id: 't2', eligibility: 'issued', document: doc }]])).toBeUndefined();
    expect(generateProves({ tx: 't1' }, [[{ id: 't1', eligibility: 'missing', document: null }]])).toBeUndefined();
    expect(generateProves({ tx: 't1' }, [[{ id: 't1', eligibility: 'issued', document: { ...doc, status: 'void' } }]])).toBeUndefined();
  });
  it('a replacement is proved by the void predecessor and a successor that names it with the revision asked for', () => {
    const pred = { id: ID(2), status: 'void', replacedBy: { id: ID(9) } } as unknown as DocDetail;
    const succ = { id: ID(9), status: 'paid', replaces: { id: ID(2) }, buyerVersion: 4 } as unknown as DocDetail;
    expect(reissueProves({ id: ID(2), version: 4 }, [[pred, succ]])).toBe('applied');
    expect(reissueProves({ id: ID(2), version: 5 }, [[pred, succ]])).toBeUndefined();
    expect(reissueProves({ id: ID(2), version: 4 }, [[pred]])).toBeUndefined();
    expect(reissueProves({ id: ID(2), version: 4 }, [[{ ...pred, status: 'paid' }, succ]])).toBeUndefined();
    expect(reissueProves({ id: ID(2), version: 4 }, [[pred, { ...succ, replaces: { id: ID(3) } }]])).toBeUndefined();
  });
});

describe('documents logic: what the view shows', () => {
  it('a current number shows whole; an older one keeps its prefix and masks its ending', () => {
    expect(displayNumber('INV-20261217-000001')).toBe('INV-20261217-000001');
    expect(displayNumber('HOODY-RCPT-20261217-000001')).toBe('HOODY-RCPT-20261217-000001');
    // A one-letter series prefix (T-) is a current number too: shown whole, and it parses.
    expect(displayNumber('T-INV-20261218-000001')).toBe('T-INV-20261218-000001');
    expect(displayNumber('T-CN-20261218-1234567')).toBe('T-CN-20261218-1234567');
    expect(parseDocPage(page([summary({ invoice_number: 'T-INV-20261218-000001' })]))?.rows[0]?.number).toBe('T-INV-20261218-000001');
    expect(displayNumber('INV-1734400000000-A1B2C3D4')).toBe('INV-1734400000000-…C3D4');
    expect(displayNumber('INV-1734400000000-A1B2C3D4')).not.toContain('A1B2');
  });
  it('money is signed USD', () => {
    expect(docMoney(34.9)).toBe('$34.90');
    expect(docMoney(-5)).toBe('−$5.00');
  });

  it('credits follow the PDFs whatever sign is stored: totals never negative, only credit-note lines are', () => {
    for (const v of [5, -5]) {
      expect(docTotal(v)).toBe('$5.00');
      expect(docLine('credit_note', v)).toBe('−$5.00');
      expect(docLine('credit_advice', v)).toBe('$5.00');
    }
    expect(docLine('invoice', 34.9)).toBe('$34.90');
    expect(docLine('invoice', -2)).toBe('−$2.00');
    expect(docMoney(1234.5)).toBe('$1,234.50');
  });
  it('a tax ID shows its last four characters only', () => {
    expect(maskTaxId('PT 509 999 990')).toBe('••••9990');
    expect(maskTaxId(null)).toBeNull();
  });
  it('a PDF is saved under the server name when safe, else a built one; only a real PDF is a PDF', () => {
    expect(pdfName('Hoody-invoice-INV-20261217-000001.pdf', 'invoice', 'INV-20261217-000001')).toBe('Hoody-invoice-INV-20261217-000001.pdf');
    expect(pdfName('../../evil.pdf', 'wallet_receipt', 'RCPT-20261217-000001')).toBe('Hoody-receipt-RCPT-20261217-000001.pdf');
    expect(isPdf('application/pdf', new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(isPdf('application/pdf', new TextEncoder().encode('{"error"'))).toBe(false);
    expect(isPdf('application/json', new TextEncoder().encode('%PDF-1.7'))).toBe(false);
  });
  it('the list query: server paging, sort, kind, status and a number search that only the request carries', () => {
    expect(listQuery({ q: '', page: 1, pageSize: 20 })).toEqual({ page: '1', limit: '20', sort_by: 'issue_date', sort_order: 'desc' });
    expect(listQuery({ q: 'inv-2026%', page: 2, pageSize: 20, sort: 'amount', kind: 'invoice', status: 'void' })).toEqual({
      page: '2', limit: '20', sort_by: 'amount', sort_order: 'asc', document_kind: 'invoice', filter: JSON.stringify({ invoice_number: { like: 'INV-2026' }, status: 'void' }),
    });
    expect(listQuery({ q: '', page: 1, pageSize: 20, kind: 'bogus', status: 'bogus' })).toEqual({ page: '1', limit: '20', sort_by: 'issue_date', sort_order: 'desc' });
  });
  it('every stored status can be filtered on, draft and sent included', () => {
    expect([...STATUS_FILTERS].sort()).toEqual([...DOC_STATUSES].sort());
    for (const status of ['draft', 'sent']) {
      expect(JSON.parse(listQuery({ q: '', page: 1, pageSize: 20, status }).filter ?? '{}')).toEqual({ status });
    }
  });
});

describe('documents logic: how a document was settled (as its PDF says)', () => {
  const settled = (over: Record<string, unknown>, kind = 'invoice') => {
    const d = parseDocDetail(detailWire({
      document_kind: kind,
      settlement: { method: 'wallet', direction: 'debit', total: 34.9, paid: null, promo: null, reward: null, general: null, reward_restored: null, reward_debt_reduced: null, combined: false, settled_at: '2026-12-17T00:30:00.000Z', effective_at: null, transaction_ref: null, funded_by: null, ...over },
      ...(kind === 'invoice' ? {} : { reissue_reason: 'not_a_sale' }),
    }), ID(1));
    expect(d).not.toBeNull();
    return settleView(d!)!;
  };
  it('a sale paid from three balances: the amount paid is the total, never the wallet part, and each part is named', () => {
    const v = settled({ paid: 20, promo: 10, reward: 4.9 });
    expect(v.amountPaid).toBe(34.9);
    expect(v.parts).toEqual([{ part: 'wallet', amount: 20 }, { part: 'promo', amount: 10 }, { part: 'reward', amount: 4.9 }]);
    // Paid by credits alone: still the total, never $0.00.
    expect(settled({ paid: 0, promo: 10, reward: 24.9 }).amountPaid).toBe(34.9);
    // The wallet balance alone: no breakdown to show.
    expect(settled({ paid: 34.9 }).parts).toEqual([]);
    // A historical combined settlement names its general balance, never paid or promo.
    expect(settled({ combined: true, paid: 30, promo: 5, general: 30, reward: 4.9 }).parts).toEqual([{ part: 'wallet', amount: 30 }, { part: 'reward', amount: 4.9 }]);
    // Not settled: no amount paid.
    expect(settled({ settled_at: null }).amountPaid).toBeNull();
  });
  it('a credit note is no payment: the day it was credited and what went back where', () => {
    const v = settled({ method: 'refund', direction: 'credit', total: 4.9, paid: 2, reward_restored: 2.9, reward_debt_reduced: 1, settled_at: null, effective_at: '2026-12-15T12:00:00.000Z' }, 'credit_note');
    expect(v).toMatchObject({ credit: true, amountPaid: null, at: '2026-12-15T12:00:00.000Z', refunded: null });
    expect(v.parts).toEqual([{ part: 'wallet', amount: 2 }, { part: 'reward', amount: 2.9 }, { part: 'rewardDebt', amount: 1 }]);
    // No recorded split: only the total refunded, never one balance implied.
    expect(settled({ method: 'refund', direction: 'credit', total: -4.9, settled_at: null, effective_at: null }, 'credit_note')).toMatchObject({ parts: [], refunded: 4.9, at: '2026-12-17T10:00:00.000Z' });
    // A credit advice: the day only.
    expect(settled({ method: 'credit', direction: 'credit', total: 5, paid: 5, settled_at: null, effective_at: '2026-12-16T00:00:00.000Z' }, 'credit_advice')).toMatchObject({ credit: true, amountPaid: null, parts: [], refunded: null });
  });
  it('a direction the API never sends is unknown', () => {
    expect(parseDocDetail(detailWire({ settlement: { method: 'wallet', direction: 'in', total: 1, settled_at: null } }), ID(1))).toBeNull();
  });
});
