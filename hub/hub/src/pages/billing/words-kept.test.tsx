// Vitest: Billing's forms (Add funds, a checkout, the billing details) ask before an address of this page without them
// takes what was typed or agreed to; an untouched one goes at once. Add funds' own Cancel asks too. Details that saved
// close without a question, and while they are being saved the page is free to leave.
import { afterEach, beforeEach, expect, it } from 'vitest';
import { answer, asks, asksNothing, formGone, formOf, keepsWords, LONG, pressed, step, typed, WAIT } from '@app/testing.kept';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply } from '@core';
import { resetChanges } from '@core/changes';
import overlayStrings from '@kit/overlays/strings.en.json';
import { resetUnknownCheckouts } from './data';
import { docRoutes } from './documents/data';
import { docsSent, resetDocsFixture } from './documents/fixtures';
import page from './page';
import strings from './strings.en.json';

beforeEach(() => {
  resetChanges();
  resetDocsFixture();
  resetUnknownCheckouts();
});
afterEach(() => cleanup());

const DOCS = '/billing?view=documents';
const DETAILS = strings['doc.edit.title'];
const city = typed(new RegExp(`^${strings['doc.f.city']}`));

keepsWords(page, [
  { what: 'Add funds', at: '/billing?sheet=funds', without: '/billing', title: strings['top.title'], ...typed(strings['top.amount'], '37', true) },
  { what: 'a plan being bought', at: '/billing?checkout=buy&plan=fam-plus', without: '/billing', title: strings['co.title.buy'], ...pressed('checkbox', /^I understand/) },
  { what: 'the billing details', at: `${DOCS}&details=edit`, without: DOCS, title: DETAILS, ...city },
]);

it("Add funds' own Cancel asks when an amount was typed, and closes at once when none was", LONG, async () => {
  const title = strings['top.title'];
  const cancel = async () => userEvent.click(await within(await formOf(title)).findByRole('button', { name: overlayStrings.cancel }, WAIT));
  const first = await renderPage(page, { path: '/billing?sheet=funds' });
  await typed(strings['top.amount'], '37', true).fill(await formOf(title));
  await cancel();
  await asks();
  await answer('discard');
  await formGone(title);
  first.unmount();
  await renderPage(page, { path: '/billing?sheet=funds' });
  await formOf(title);
  await cancel();
  await formGone(title);
  asksNothing();
});

it('saved details close without a question', LONG, async () => {
  await renderPage(page, { path: `${DOCS}&details=edit` });
  await city.fill(await formOf(DETAILS));
  await userEvent.click(within(await formOf(DETAILS)).getByRole('button', { name: strings['doc.edit.save'] }));
  await formGone(DETAILS);
  asksNothing();
  expect(docsSent.filter((x) => x.route === 'saveProfile')).toHaveLength(1);
});

it('while the details are being saved the page is free to leave', LONG, async () => {
  let sent = 0;
  const slow = reply(docRoutes.saveProfile, () => {
    sent += 1;
    return answers.slow({}, 3000);
  });
  const r = await renderPage(page, { path: `${DOCS}&details=edit`, rules: [slow] });
  await city.fill(await formOf(DETAILS));
  await userEvent.click(within(await formOf(DETAILS)).getByRole('button', { name: strings['doc.edit.save'] }));
  await waitFor(() => expect(sent).toBe(1), WAIT);
  await step(r, DOCS);
  await formGone(DETAILS);
  asksNothing();
  expect(screen.queryByText(overlayStrings.busyLeave)).toBeNull();
});
