// Vitest: Billing > Documents when an answer does not come back (C9). A save, an invoice made for a purchase and a
// replacement each stay on the view as "may have gone through" with Check again (reads only: never a second send) and a
// warned Stop tracking that frees exactly that send; while one is held its action is off with the reason. A read that
// shows the change frees it: the details at the next revision with this save's reference, the purchase naming its
// invoice, the replaced invoice void with a successor that names it and the revision asked for. Nothing else frees it.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import { beforeEach, describe, expect, it } from 'vitest';
import { DOC_IDS, docRules, docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import s from './strings.en.json';

const T = { timeout: 20000 };
const PATH = '/billing?view=documents';
const sent = (route: string) => docsSent.filter((x) => x.route === route);
const held = () => document.querySelector('[data-docs-held]');

async function saveCity(city: string) {
  await screen.findByText('Acme Client Ltd', undefined, T);
  await userEvent.click(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T));
  const d = await screen.findByRole('dialog', { name: s['doc.edit.title'] }, T);
  const f = within(d).getByRole('textbox', { name: new RegExp(`^${s['doc.f.city']}`) });
  await userEvent.clear(f);
  await userEvent.type(f, city);
  await userEvent.click(within(d).getByRole('button', { name: s['doc.edit.save'] }));
}
async function createFor(label: string) {
  const g = await screen.findByRole('grid', { name: s['doc.buy.title'] }, T).catch(() => screen.findByRole('table', { name: s['doc.buy.title'] }, T));
  const row = (await within(g).findAllByText(label, undefined, T))[0]!.closest('[role="row"], tr') as HTMLElement;
  await userEvent.click(within(row).getByRole('button', { name: s['doc.gen.action'] }));
  const q = await screen.findByRole('alertdialog', { name: s['doc.gen.title'] }, T).catch(() => screen.findByRole('dialog', { name: s['doc.gen.title'] }, T));
  await userEvent.click(within(q).getByRole('button', { name: s['doc.gen.confirm'] }));
  return g;
}
async function checkAgain(text: string) {
  const band = (await screen.findByText(text, undefined, T)).closest('[data-docs-held] > *, [data-docs-held]') as HTMLElement;
  await userEvent.click(within(band).getByRole('button', { name: /check again/i }));
}
async function stopTracking(text: string) {
  const band = (await screen.findByText(text, undefined, T)).closest('[data-docs-held]') as HTMLElement;
  await userEvent.click(within(band).getAllByRole('button', { name: /stop tracking/i })[0]!);
  const q = await screen.findByRole('alertdialog', undefined, T).catch(() => screen.findByRole('dialog', undefined, T));
  await userEvent.click(within(q).getAllByRole('button').find((b) => /stop tracking/i.test(b.textContent ?? ''))!);
}

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
});

describe('Documents: recovery', { timeout: 120_000 }, () => {
  it('a save whose answer is lost before the server acted: held, Check again only reads, Edit is off, Stop tracking frees it', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ save: 'pending' }) });
    await saveCity('Porto');
    await screen.findByText(s['doc.held.save'], undefined, T);
    expect(await screen.findByRole('button', { name: s['doc.profile.edit'] }, T)).toHaveAttribute('aria-disabled', 'true');
    // The read-back sent at once has settled: Check again reads the details once more and sends nothing.
    await new Promise((r) => setTimeout(r, 500));
    const reads = sent('profile').length;
    await checkAgain(s['doc.held.save']);
    await waitFor(() => expect(sent('profile').length).toBe(reads + 1), T);
    expect(sent('saveProfile')).toHaveLength(1);
    // Not proved: still held.
    await screen.findByText(s['doc.held.save'], undefined, T);
    await stopTracking(s['doc.held.save']);
    await waitFor(() => expect(screen.queryByText(s['doc.held.save'])).toBeNull(), T);
    expect(sent('saveProfile')).toHaveLength(1);
  });

  it('a save whose answer is lost after the server acted is proved by the read (its own reference): no band stays', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ save: 'lostApplied' }) });
    await saveCity('Porto');
    await waitFor(() => expect(sent('saveProfile')).toHaveLength(1), T);
    await new Promise((r) => setTimeout(r, 800));
    if (screen.queryByText(s['doc.held.save'])) await checkAgain(s['doc.held.save']);
    await waitFor(() => expect(screen.queryByText(s['doc.held.save'])).toBeNull(), T);
    expect(sent('saveProfile')).toHaveLength(1);
  });

  it('an invoice made with its answer lost before the server acted: held, Create is off for that purchase, Check again sends nothing', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ generate: 'pending' }) });
    const g = await createFor('AI balance');
    await screen.findByText(s['doc.held.generate'], undefined, T);
    const row = within(g).getAllByText('AI balance')[0]!.closest('[role="row"], tr') as HTMLElement;
    expect(within(row).getByRole('button', { name: s['doc.gen.action'] })).toHaveAttribute('aria-disabled', 'true');
    await checkAgain(s['doc.held.generate']);
    await new Promise((r) => setTimeout(r, 400));
    expect(sent('generate')).toHaveLength(1);
    await screen.findByText(s['doc.held.generate'], undefined, T);
  });

  it('an invoice made with its answer lost after the server acted is proved by its purchase naming it', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ generate: 'lostApplied' }) });
    const g = await createFor('AI balance');
    await waitFor(() => expect(sent('generate')).toHaveLength(1), T);
    // Freed by the read-back of its own purchase, which names the invoice now (no band stays, nothing is sent again).
    await waitFor(() => expect(screen.queryByText(s['doc.held.generate'])).toBeNull(), T);
    await waitFor(() => expect(sent('purchase').length).toBeGreaterThan(0), T);
    await waitFor(() => expect(within(g).queryByText('AI balance')).toBeNull(), T);
    expect(sent('generate')).toHaveLength(1);
  });

  it('an invoice made with its answer lost is proved by its purchase alone, even while the documents list fails', async () => {
    await renderPage(page, { path: PATH, rules: docRules({ listFails: true, generate: 'lostApplied' }) });
    await createFor('AI balance');
    await waitFor(() => expect(sent('generate')).toHaveLength(1), T);
    await new Promise((r) => setTimeout(r, 800));
    if (screen.queryByText(s['doc.held.generate'])) await checkAgain(s['doc.held.generate']);
    await waitFor(() => expect(screen.queryByText(s['doc.held.generate'])).toBeNull(), T);
    expect(sent('purchase').length).toBeGreaterThan(0);
    expect(sent('generate')).toHaveLength(1);
  });

  it('a replacement whose answer is lost after the server acted is proved by the void original and its successor', async () => {
    await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.noBuyer}`, rules: docRules({ reissue: 'lostApplied' }) });
    const d = await screen.findByRole('dialog', { name: /^Invoice / }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
    const q = await screen.findByRole('alertdialog', { name: /^Replace / }, T).catch(() => screen.findByRole('dialog', { name: /^Replace / }, T));
    await userEvent.click(within(q).getByRole('button', { name: s['doc.reissue.confirm'] }));
    await waitFor(() => expect(sent('reissue')).toHaveLength(1), T);
    // Held until the original reads void with a successor and that successor is read naming it. The band is in the
    // drawer too, so Check again needs no closing first.
    await within(d).findByText(s['doc.held.reissue'], undefined, T);
    await waitFor(() => expect(sent('detail').some((x) => x.query.id !== DOC_IDS.noBuyer)).toBe(true), T);
    await userEvent.click(await within(d).findByRole('button', { name: /check again/i }, T));
    await waitFor(() => expect(screen.queryByText(s['doc.held.reissue'])).toBeNull(), T);
    expect(sent('reissue')).toHaveLength(1);
  });

  it('a replacement whose answer is lost before the server acted stays held, and Request replacement is off for that invoice', async () => {
    await renderPage(page, { path: `${PATH}&docsel=${DOC_IDS.noBuyer}`, rules: docRules({ reissue: 'pending' }) });
    const d = await screen.findByRole('dialog', { name: /^Invoice / }, T);
    await userEvent.click(await within(d).findByRole('button', { name: s['doc.reissue.action'] }, T));
    const q = await screen.findByRole('alertdialog', { name: /^Replace / }, T).catch(() => screen.findByRole('dialog', { name: /^Replace / }, T));
    await userEvent.click(within(q).getByRole('button', { name: s['doc.reissue.confirm'] }));
    // Said in the drawer and on the view behind it.
    await within(d).findByText(s['doc.held.reissue'], undefined, T);
    expect(within(d).getByRole('button', { name: s['doc.reissue.action'] })).toHaveAttribute('aria-disabled', 'true');
    expect(held()).not.toBeNull();
    expect(sent('reissue')).toHaveLength(1);
  });
});
