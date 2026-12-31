// Vitest: Account's forms (`?sheet=…`) ask before an address of this page without them takes what was typed; an untouched
// one goes at once, and one that saved closes without a question.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { asksNothing, formGone, formOf, keepsWords, LONG, typed, type KeptForm } from '@app/testing.kept';
import { cleanup, renderPage, userEvent, within } from '@app/testing';
import type * as Core from '@core';
import page from './page';
import { locks } from './parts/locks';
import strings from './strings.en.json';

// A passcode needs the browser's own crypto and tab locks, which the test browser has not: the form only has to open.
vi.mock('@core', async (orig) => ({ ...(await orig<typeof Core>()), lockSupport: () => true }));

beforeEach(() => locks.clear());
afterEach(() => cleanup());

const sheet = (what: string, value: string, title: string, field: string, state?: string): KeptForm => ({
  what, at: `/account?sheet=${value}`, without: '/account', title, ...typed(field), ...(state ? { open: { state } } : {}),
});

keepsWords(page, [
  sheet('the display name', 'name', strings['p.renameTitle'], strings['p.alias']),
  sheet('another email', 'email', strings['e.title'], strings['e.new']),
  sheet('the password', 'password', strings['pw.change'], strings['pw.current']),
  sheet('two-step sign-in turned on', 'setup', strings['2fa.setupTitle'], strings['pw.current'], 'twofa-off'),
  sheet('two-step sign-in turned off', 'off', strings['2fa.offTitle'], strings['pw.current']),
  sheet('new backup codes', 'codes', strings['2fa.newCodes'], strings['pw.current']),
  sheet('no more code for a change', 'gate-off', strings['2fa.gateOffTitle'], strings['pw.current']),
  sheet('a passcode', 'lock-set', strings['lock.setTitle'], strings['lock.field']),
]);

it('a saved name closes its form without a question', LONG, async () => {
  const title = strings['p.renameTitle'];
  await renderPage(page, { path: '/account?sheet=name' });
  await typed(strings['p.alias']).fill(await formOf(title));
  await userEvent.click(within(await formOf(title)).getByRole('button', { name: strings['p.save'] }));
  await formGone(title);
  asksNothing();
  expect(document.querySelector('[role="alertdialog"]')).toBeNull();
});
