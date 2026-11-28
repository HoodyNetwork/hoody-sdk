// Vitest: the Computers zero state of an account in the free-server check (core setup kinds checkWaiting …
// checkRefused). Each says its state in the words Home uses and sends the person to Home, which starts the check and
// holds the way to Support. Go to Home is the main way when the check is the next step. Never the "could not check"
// state, and nothing is sent from here.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, claimNoPhoneRoute, claimPollRoute, claimStartRoute, redeemRoute, reply, retrySetupRoute, type FixtureRule } from '@core';
import { links as home } from '../home/links';
import page from './page';
import strings from './strings.en.json';

const posts = { retry: 0, redeem: 0, check: 0 };
const counting: FixtureRule[] = [
  reply(retrySetupRoute, () => { posts.retry += 1; return answers.ok({ data: {} }); }),
  reply(redeemRoute, () => { posts.redeem += 1; return answers.ok({ data: {} }); }),
  ...[claimStartRoute, claimPollRoute, claimNoPhoneRoute].map((r) => reply(r, () => { posts.check += 1; return answers.refused(503, 'CLAIM_CHECK_UNAVAILABLE'); })),
];
afterEach(() => { posts.retry = 0; posts.redeem = 0; posts.check = 0; });

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const button = (name: string) => screen.queryByRole('button', { name });

describe('computers zero state: the free-server check', () => {
  it.each([
    ['emptyCheckWaiting', 'checkWaiting', false],
    ['emptyCheckRequired', 'checkRequired', true],
    ['emptyCheckAhead', 'checkAhead', true],
    ['emptyCheckPhone', 'checkPhone', true],
    ['emptyCheckPassed', 'checkPassed', false],
    ['emptyCheckReview', 'checkReview', false],
    ['emptyCheckRefused', 'checkRefused', false],
  ] as const)('%s: its title and words, Go to Home, nothing sent', async (state, kind, main) => {
    for (const realm of [R1, 'all']) {
      const r = await renderPage(page, { state, realm, rules: counting });
      expect(await screen.findByText(strings[`zero.${kind}.title`], undefined, { timeout: 8000 })).toBeInTheDocument();
      expect(screen.getByText(strings[`zero.${kind}.body`])).toBeInTheDocument();
      expect(screen.queryByText(strings['zero.unknown.title'])).toBeNull();
      const go = button(strings['zero.home']);
      expect(go).not.toBeNull();
      expect(go!.getAttribute('data-variant')).toBe(main ? 'primary' : 'secondary');
      for (const k of ['zero.retry', 'zero.empty.create', 'zero.invite.go'] as const) expect(button(strings[k])).toBeNull();
      expect(posts).toEqual({ retry: 0, redeem: 0, check: 0 });
      r.unmount();
    }
  }, 60000);

  it('Go to Home opens Home with the free-server panel asked for', async () => {
    const r = await renderPage(page, { state: 'emptyCheckRequired', realm: R1, rules: counting });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.home'] }, { timeout: 8000 }));
    await waitFor(() => expect(r.router.state.location.href).toBe(home.setup));
  }, 30000);
});
