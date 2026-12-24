// Vitest: the Computers zero state of an account whose free server is under review, on hold, or waiting on a recent
// email change (core setup kinds 'review', 'held', 'emailChange'). Each says what it is in its own words and sends the
// person to Home, which holds the claim. Beside it, the way out each has in place: Check again on a hold or an email
// change (a read again, as Home's), Support under review, the code's field here once declined. Never the "could not
// check" state, and nothing is claimed or sent by itself.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, redeemRoute, reply, retrySetupRoute, type FixtureRule } from '@core';
import { links as home } from '../home/links';
import page from './page';
import strings from './strings.en.json';

const posts = { retry: 0, redeem: 0 };
const counting: FixtureRule[] = [
  reply(retrySetupRoute, () => { posts.retry += 1; return answers.ok({ data: {} }); }),
  reply(redeemRoute, () => { posts.redeem += 1; return answers.ok({ data: {} }); }),
];
afterEach(() => {
  posts.retry = 0;
  posts.redeem = 0;
});

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const button = (name: string) => screen.queryByRole('button', { name });

describe('computers zero state: a free server on hold or under review', () => {
  it.each([
    ['emptyReview', 'review'],
    ['emptyReviewDenied', 'reviewDenied'],
    ['emptyHeld', 'held'],
    ['emptyHeldClaim', 'heldClaim'],
    ['emptyEmailChange', 'emailChange'],
  ] as const)('%s: its own title and words, its way out, nothing sent', async (state, kind) => {
    for (const realm of [R1, 'all']) {
      const r = await renderPage(page, { state, realm, rules: counting });
      expect(await screen.findByText(strings[`zero.${kind}.title`], undefined, { timeout: 8000 })).toBeInTheDocument();
      expect(screen.getByText(strings[`zero.${kind}.body`])).toBeInTheDocument();
      expect(screen.queryByText(strings['zero.unknown.title'])).toBeNull();
      // Every one goes on at Home. Declined: Home has the team's written reason, and a code is a way in, its field here.
      expect({ kind, home: button(strings['zero.home']) !== null }).toEqual({ kind, home: true });
      expect({ kind, code: button(strings['zero.invite.go']) !== null }).toEqual({ kind, code: kind === 'reviewDenied' });
      expect(button(strings['zero.empty.create'])).toBeNull();
      // Check again only reads again: on a hold or an email change.
      const again = button(strings['zero.retry']);
      expect({ kind, again: again !== null }).toEqual({ kind, again: kind === 'held' || kind === 'emailChange' });
      if (again) await userEvent.click(again);
      expect({ kind, support: button(strings['zero.support']) !== null }).toEqual({ kind, support: kind === 'review' });
      expect(posts).toEqual({ retry: 0, redeem: 0 });
      r.unmount();
    }
  }, 60000);

  it.each(['emptyHeldClaim', 'emptyReviewDenied'])('%s: Go to Home opens Home with the free-server panel asked for', async (state) => {
    const r = await renderPage(page, { state, realm: R1, rules: counting });
    await userEvent.click(await screen.findByRole('button', { name: strings['zero.home'] }, { timeout: 8000 }));
    // The account's free-server panel on Home, whatever realm is shown (Home's own test renders it there).
    await waitFor(() => expect(r.router.state.location.href).toBe(home.setup));
  }, 30000);
});
