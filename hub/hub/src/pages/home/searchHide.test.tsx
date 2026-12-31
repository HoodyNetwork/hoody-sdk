// Jump to offers the overview's questions only where the page draws them: not without a server (the page about Bots, agents
// and the plans has none) and not in a terminal. Read against the real deep index, through the reader the shell loads
// (manifest searchHide), and against the page itself in the same state.
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { FIXTURE_REALM } from '@core';
import { hidesTail } from '@kit';
import { DEEP } from 'virtual:hub-search-index';
import { plansRule } from '../onboarding/fixtures.links';
import { resetActionHolds } from './data';
import page from './page';
import useHomeSearchHide, { homeHide } from './searchHide';
import './testWaits';

beforeEach(resetActionHolds);

const mine = DEEP.filter((e) => e.page === 'home');
const NO_QUESTIONS = JSON.stringify({ hide: ['#faq-'] });

const Probe = () => <output>{JSON.stringify(useHomeSearchHide())}</output>;
const probe = { ...page, load: async () => ({ default: Probe }) };
const open = (p: typeof page, state: string, realm: string) => renderPage(p, {
  path: '/overview', state, rules: [plansRule()], computer: false, shell: { realms: [], realmId: realm, computers: [] }, realm,
});

describe('the overview in Jump to', () => {
  it('its questions go without a server and in a terminal, every other place stays', () => {
    const questions = mine.filter((e) => e.to.startsWith('#faq-'));
    expect(questions).toHaveLength(10);
    for (const s of [{ web: true, noServer: true }, { web: false, noServer: false }, { web: false, noServer: true }]) {
      expect(mine.filter((e) => hidesTail(homeHide(s), e.to)), JSON.stringify(s)).toEqual(questions);
    }
    expect(homeHide({ web: true, noServer: false })).toBeNull();
  });

  it('the manifest names the reader', async () => {
    expect((await page.searchHide?.load())?.default).toBe(useHomeSearchHide);
  });

  it('with computers: every question', async () => {
    await renderPage(probe);
    expect(await screen.findByText('null', {}, { timeout: 8000 })).toBeInTheDocument();
  });
});

const NO_SERVER = ['waiting', 'capacity', 'invite', 'mailbox', 'review', 'held', 'heldClaim', 'emailChange', 'checkRequired', 'checkPhone', 'checkPassed', 'checkRefused', 'claimReady', 'buyer', 'eligible'];
describe.each([['all realms', 'all'], ['one realm', FIXTURE_REALM]])('%s', (_name, realm) => {
  it.each(NO_SERVER)('%s: the page draws the part about the plans, and the reader leaves its questions out', async (state) => {
    const r = await open(page, state, realm);
    await waitFor(() => expect(document.querySelector('[data-server-pitch]')).not.toBeNull());
    r.unmount();
    await open(probe, state, realm);
    expect(await screen.findByText(NO_QUESTIONS, {}, { timeout: 8000 })).toBeInTheDocument();
  });

  it.each(['expired', 'reinstalled'])('%s: the overview is drawn, and its questions stay', async (state) => {
    await open(probe, state, realm);
    await new Promise((done) => setTimeout(done, 300));
    expect(screen.getByText('null')).toBeInTheDocument();
  });
});
