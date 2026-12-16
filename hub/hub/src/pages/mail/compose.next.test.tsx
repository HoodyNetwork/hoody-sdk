// Where nothing on screen leads to a bigger plan (no billing page here, or no right to buy one), a plan or limit band says
// the next step in words; and the compose drawer says under its title what it sends.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen, waitFor, within } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

vi.mock('./parts/upgrade', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return { ...m, UpgradeButton: () => null, Upgrade: () => null, UpgradeNear: () => null, useUpgrade: () => null, useCanUpgradePlan: () => false };
});

const WAIT = { timeout: 8000 };
afterEach(() => cleanup());

describe('no way to a bigger plan here', () => {
  it('Compose, sending not in the plan: the band says where the plan changes', async () => {
    await renderPage(page, { state: 'notEntitled', path: '/mail?new=1' });
    const d = await screen.findByRole('dialog', { name: strings['compose.title'] }, WAIT);
    expect(await within(d).findByText(`${strings['compose.offPlan']} ${strings['compose.offPlanNext']}`, undefined, WAIT)).toBeInTheDocument();
  });
  it('a feature not in the plan: the screen says it as a state, then where the plan changes', async () => {
    await renderPage(page, { state: 'notEntitled', path: '/mail/domains' });
    expect(await screen.findByText(`${strings['ent.custom_domains_allowed.off']} ${strings['ent.next']}`, undefined, WAIT)).toBeInTheDocument();
  });
  it('every mailbox used: the limit band says what to do next', async () => {
    await renderPage(page, { state: 'limitMailboxes', path: '/mail/addresses' });
    await waitFor(() => expect(screen.getAllByText((_, el) => el?.children.length === 0 && el.textContent?.endsWith(` ${strings['limit.nextFull']}`) === true).length).toBeGreaterThan(0), WAIT);
  });
});

describe('the compose drawer\'s subtitle', () => {
  const cases = [
    { path: '/mail?new=1', title: strings['compose.title'], sub: strings['compose.sub.new'] },
    { path: `/mail?reply=${MB_MAIN}/m0001`, title: strings['compose.replyTitle'], sub: strings['compose.sub.reply'] },
    { path: `/mail?reply=${MB_MAIN}/m0001/all`, title: strings['compose.replyAllTitle'], sub: strings['compose.sub.replyAll'] },
    { path: `/mail?fwd=${MB_MAIN}/m0001`, title: strings['compose.forwardTitle'], sub: strings['compose.sub.forward'] },
  ];
  for (const c of cases) {
    it(`${c.title}: says what it sends`, async () => {
      await renderPage(page, { path: c.path });
      const d = await screen.findByRole('dialog', { name: c.title }, WAIT);
      await waitFor(() => expect(d).toHaveAccessibleDescription(c.sub), WAIT);
    });
  }
});
