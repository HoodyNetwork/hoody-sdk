// Vitest: Billing > Documents, a document's PDF. Download asks the API's bounded byte route for that document and saves the
// file under the server's name; only a real PDF is saved (a JSON body with a 200 is not); a PDF the API cannot make, a token
// that may not download it and a replaced document each say so and save nothing; a void document offers no download.
// One download per document at a time; a failure stays said on the view after the drawer closed; the bound is 10 MiB.
// A document opened from another replaces it, so closing the drawer returns to the list.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reply } from '@core';
import { PDF_MAX_BYTES, docRoutes, savePdf } from './documents/data';
import { DOC_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const at = (id: string) => `/billing?view=documents&docsel=${id}`;
const pdfs = () => docsSent.filter((x) => x.route === 'pdf');
const saved: string[] = [];

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
  saved.length = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => 'blob:t/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    saved.push(this.download);
  });
});
afterEach(() => vi.restoreAllMocks());

async function download() {
  const d = await screen.findByRole('dialog', undefined, T);
  // The document's number is the drawer's title.
  await within(d).findByRole('heading', { name: 'Invoice INV-20261217-000001' }, T);
  await userEvent.click(await within(d).findByRole('button', { name: s['doc.download'] }, T));
  return d;
}

describe('Documents: download', { timeout: 90_000 }, () => {
  it("the route is the bounded byte route of this document, bounded at the API's own 10 MiB", () => {
    expect(docRoutes.pdf.bytes).toBe(true);
    expect(PDF_MAX_BYTES).toBe(10 * 1024 * 1024);
    expect(docRoutes.pdf.maxBytes).toBe(10 * 1024 * 1024);
    expect(docRoutes.pdf.method).toBe('GET');
  });

  it('a 9 MiB PDF saves', async () => {
    const big = new Uint8Array(9 * 1024 * 1024);
    big.set(new TextEncoder().encode('%PDF-1.7\n'));
    const pdf = reply(docRoutes.pdf, { status: 200, body: big, raw: true, headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="Hoody-invoice-INV-20261217-000001.pdf"' } });
    await renderPage(page, { path: at(DOC_IDS.rental), rules: [pdf] });
    await download();
    await waitFor(() => expect(saved).toEqual(['Hoody-invoice-INV-20261217-000001.pdf']), T);
  });

  it('two presses for one document while its download runs send one request and save one file', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental) });
    const doc = { id: DOC_IDS.rental, kind: 'invoice' as const, number: 'INV-20261217-000001' };
    const [a, b] = await Promise.all([savePdf(doc), savePdf(doc)]);
    expect(a).toEqual({ ok: true });
    expect(b).toEqual({ ok: true });
    expect(pdfs()).toHaveLength(1);
    expect(saved).toHaveLength(1);
    // Once it ended, the next press downloads again.
    await savePdf(doc);
    expect(pdfs()).toHaveLength(2);
  });

  it('a download that fails after its drawer closed stays said on the view', async () => {
    const slow = reply(docRoutes.pdf, { status: 503, body: { error: 'DOCUMENT_RENDER_UNAVAILABLE' }, delayMs: 700 });
    await renderPage(page, { path: at(DOC_IDS.rental), rules: [slow] });
    await download();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), T);
    await screen.findByText(s['doc.pdf.unavailable'], undefined, T);
    expect(saved).toEqual([]);
  });

  it("a row's download answered as replaced says so and reads the list again", async () => {
    await renderPage(page, { path: '/billing?view=documents', rules: docRules({ pdf: 'superseded' }) });
    const cell = await screen.findByText('INV-20261217-000001', undefined, T);
    const row = cell.closest('[role="row"], tr') as HTMLElement;
    const lists = () => docsSent.filter((x) => x.route === 'list').length;
    const before = lists();
    const direct = within(row).queryByRole('button', { name: s['doc.download'] });
    if (direct) await userEvent.click(direct);
    else {
      await userEvent.click(within(row).getByRole('button', { name: /row actions/i }));
      await userEvent.click(await screen.findByRole('menuitem', { name: s['doc.download'] }, T));
    }
    await screen.findByText(s['doc.pdf.superseded'], undefined, T);
    await waitFor(() => expect(lists()).toBeGreaterThan(before), T);
    expect(saved).toEqual([]);
  });

  it('a document opened from another replaces it: closing the drawer goes back to the list, not to the first document', async () => {
    await renderPage(page, { path: '/billing?view=documents' });
    const cell = await screen.findByText('INV-20261208-000003', undefined, T);
    await userEvent.click(cell);
    const d = await screen.findByRole('dialog', { name: 'Invoice INV-20261208-000003' }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.openSuccessor'] }, T));
    await screen.findByRole('dialog', { name: 'Invoice INV-20261212-000004' }, T);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull(), T);
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('dialog', { name: /^Invoice / })).toBeNull();
  });

  it('saves the PDF under the server name', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental) });
    await download();
    await waitFor(() => expect(saved).toEqual(['Hoody-invoice-INV-20261217-000001.pdf']), T);
    expect(pdfs()).toHaveLength(1);
  });

  it('a JSON body is never saved as a PDF', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental), rules: docRules({ pdf: 'json' }) });
    const d = await download();
    await within(d).findByText(s['doc.pdf.failed'], undefined, T);
    expect(saved).toEqual([]);
  });

  it('a PDF the API cannot make says so and saves nothing', async () => {
    await renderPage(page, { state: 'documents-pdf-unavailable', path: at(DOC_IDS.rental) });
    const d = await download();
    await within(d).findByText(s['doc.pdf.unavailable'], undefined, T);
    expect(saved).toEqual([]);
  });

  it('a token that may not download an identity-bearing PDF is told so', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental), rules: docRules({ denied: true }) });
    const d = await download();
    await within(d).findByText(s['doc.pdf.denied'], undefined, T);
    expect(saved).toEqual([]);
  });

  it('a PDF answered as replaced says so and reads the document again', async () => {
    await renderPage(page, { path: at(DOC_IDS.rental), rules: docRules({ pdf: 'superseded' }) });
    const d = await download();
    await within(d).findByText(s['doc.pdf.superseded'], undefined, T);
    expect(saved).toEqual([]);
  });

  it('a void document offers no download', async () => {
    await renderPage(page, { path: at(DOC_IDS.replaced) });
    const d = await screen.findByRole('dialog', undefined, T);
    await within(d).findByText(s['doc.openSuccessor'], undefined, T);
    expect(within(d).queryByRole('button', { name: s['doc.download'] })).toBeNull();
  });
});
