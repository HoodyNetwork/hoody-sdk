// Vitest: where the Files questions show up. Every tab of the page (Browse, Storage, Transfers, Use from your PC) has them
// behind the "?" of its head: all six, none open, and an opened question shows its answer.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answerLines } from '@kit/layouts/faq.testing';
import { openAnswer, openQuestions } from '@kit/layouts/faq.testkit';
import kitStrings from '@kit/strings.en.json';
import page from './page';
import strings from './strings.en.json';
import pcStrings from './pc/pc.strings.en.json';
import transfersStrings from './transfers/transfers.strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);

const IDS = ['older', 'deleted', 'sameName', 'who', 'mountDevice', 'pcNeeds', 'pcShare', 'storageConnect', 'storageUploadWait', 'limits', 'full'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** Waits for the "?" of the page's head and opens its questions. */
const openClosed = async () => {
  await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
  expect(screen.queryByRole('button', { name: q('limits') })).toBeNull();
  return openQuestions();
};

/** Closes the questions again: open ones would still be open for the next test. */
const closeAgain = async () => {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('button', { name: q('limits') })).toBeNull());
};

describe('files questions', () => {
  it.each([
    [transfersStrings['tab.browse'], '/files?files=old&a=atlas.00a1'],
    [transfersStrings['tab.storage'], '/files?files=old&a=atlas.00a1&tab=storage'],
    [transfersStrings['tab.transfers'], '/files?files=old&a=atlas.00a1&tab=transfers'],
    [pcStrings['tab.pc'], '/files?files=old&a=atlas.00a1&tab=pc'],
  ])('the %s tab, selected, has the eleven questions behind the "?" of its head, the first one open', async (name, path) => {
    await renderPage(page, { path });
    expect(await screen.findByRole('tab', { name, selected: true }, { timeout: 20_000 })).toBeInTheDocument();
    const panel = await openClosed();
    for (const id of IDS) expect(await within(panel).findByRole('button', { name: q(id) })).toBeInTheDocument();
    expect(openAnswer()).toBe(q(IDS[0]));
    await closeAgain();
  }, 60_000);

  it('opening a question shows its answer', async () => {
    await renderPage(page, { path: '/files?files=old&a=atlas.00a1' });
    await openClosed();
    const btn = await screen.findByRole('button', { name: q('limits') }, { timeout: 20_000 });
    await userEvent.click(btn);
    await waitFor(() => expect(btn).toHaveAttribute('aria-expanded', 'true'));
    // Every line of the answer, each its own element.
    for (const line of answerLines(strings['faq.limits.a'])) expect(await screen.findByText((_, el) => /^(P|LI)$/.test(el?.tagName ?? '') && el!.textContent === line)).toBeVisible();
    await closeAgain();
  }, 60_000);
});
