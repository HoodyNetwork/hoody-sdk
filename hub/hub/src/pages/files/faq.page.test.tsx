// Vitest: where the Files questions show up. Every tab of the page (Browse, Storage, Transfers, Use from your PC) has one
// closed "Questions" row; opened, it lists all six, each closed, and an opened question shows its answer.
import { beforeAll, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import kitStrings from '@kit/strings.en.json';
import { openQuestions } from '@kit/layouts/faq.testkit';
import page from './page';
import strings from './strings.en.json';
import pcStrings from './pc/pc.strings.en.json';
import transfersStrings from './transfers/transfers.strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);

const IDS = ['mountDevice', 'pcNeeds', 'pcShare', 'storageConnect', 'storageUploadWait', 'limits'] as const;
const q = (id: (typeof IDS)[number]) => strings[`faq.${id}.q` as const];
/** Waits for the one closed "Questions" row and opens it. */
const openClosed = async () => {
  const row = await screen.findByRole('button', { name: kitStrings['faq.title'] }, { timeout: 20_000 });
  expect(row).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('button', { name: q('limits') })).toBeNull();
  openQuestions();
};

describe('files questions', () => {
  it.each([
    [transfersStrings['tab.browse'], '/files?files=old&a=atlas.00a1'],
    [transfersStrings['tab.storage'], '/files?files=old&a=atlas.00a1&tab=storage'],
    [transfersStrings['tab.transfers'], '/files?files=old&a=atlas.00a1&tab=transfers'],
    [pcStrings['tab.pc'], '/files?files=old&a=atlas.00a1&tab=pc'],
  ])('the %s tab, selected, has one closed "Questions" row; opened, it lists the six questions, each closed', async (name, path) => {
    await renderPage(page, { path });
    expect(await screen.findByRole('tab', { name, selected: true }, { timeout: 20_000 })).toBeInTheDocument();
    await openClosed();
    for (const id of IDS) expect(await screen.findByRole('button', { name: q(id) })).toHaveAttribute('aria-expanded', 'false');
  }, 60_000);

  it('opening a question shows its answer', async () => {
    await renderPage(page, { path: '/files?files=old&a=atlas.00a1' });
    await openClosed();
    const btn = await screen.findByRole('button', { name: q('limits') }, { timeout: 20_000 });
    await userEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    // Every line of the answer, each its own element.
    for (const line of strings['faq.limits.a'].split(/\n+/)) expect(await screen.findByText(line.replace(/^- /, ''))).toBeVisible();
  }, 60_000);
});
