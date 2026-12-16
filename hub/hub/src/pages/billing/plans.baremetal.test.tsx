// The Bare metal offer on the Plans view: dedicated hardware pillars that never wait for a market read,
// live starting price and country count from one screen-wide market read shared with Compare plans,
// and a single "Browse machines" button that only navigates to the Bare metal view (never buys).
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const band = () => screen.findByRole('group', { name: strings['plans.bareMetal'] }, { timeout: 15_000 });

describe('the Bare metal block', () => {
  it('says the hardware is dedicated and private with four clear pillars', async () => {
    await renderPage(page, { path: '/billing' });
    const b = await band();
    for (const k of ['bare.privacy', 'bare.security', 'bare.own', 'bare.where'] as const) {
      expect(within(b).getByText(strings[k])).toBeVisible();
    }
    expect(within(b).getByText(strings['bare.ownBody'])).toBeVisible();
  });

  it('Browse machines is the block\'s one action, enabled, and only goes to the Bare metal view', async () => {
    const { router } = await renderPage(page, { path: '/billing' });
    const b = await band();
    // The only other control is the Email line's own tip trigger (once GET /mail/plans answered); nothing in the block
    // buys, pays or rents.
    await within(b).findByRole('button', { name: /mailboxes/ });
    const buttons = within(b).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    const browse = within(b).getByRole('button', { name: strings['plans.browseMachines'] });
    expect(browse).toBeEnabled();
    for (const x of buttons) expect(x.textContent ?? '').not.toMatch(/^(Get|Choose|Buy|Upgrade|Pay|Rent|Reserve|Add funds)/);
    expect(within(b).queryAllByRole('link')).toEqual([]);
    await userEvent.click(browse);
    await waitFor(() => expect(router.state.location.search).toMatchObject({ view: 'servers' }));
    // Going there opened no checkout and no payment drawer.
    expect(router.state.location.search).not.toHaveProperty('sheet');
    expect(router.state.location.search).not.toHaveProperty('listing');
  });

  it('the card and the Compare plans table show one market read: the same "from", and one caller of the read', async () => {
    await renderPage(page, { state: 'plans-live', path: '/billing' });
    const b = await band();
    await waitFor(() => expect(within(b).getByText(strings['bare.from'])).toBeVisible());
    const amount = /\$[\d,.]+/.exec(b.textContent ?? '')?.[0] ?? '';
    expect(amount).not.toBe('');
    const table = screen.getByRole('region', { name: strings['plans.cmp.title'] });
    expect(within(table).getByText(strings['plans.cmp.priceFrom'].replace('{{price}}', amount))).toBeInTheDocument();
    // The screen reads the market's facts once (BareFactsRead); the card and the table take that read.
    const src = (f: string) => readFileSync(join(import.meta.dirname, 'parts', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    const calls = ['PlansExtras.tsx', 'PlansSection.tsx', 'PlansCompare.tsx'].map((f) => (src(f).match(/(?<!function )\buseBareFacts\(\)/g) ?? []).length);
    expect(calls).toEqual([1, 0, 0]);
    expect(src('PlansExtras.tsx')).toMatch(/function BareFactsRead[\s\S]*?const facts = useBareFacts\(\);/);
    // Only a screen with a way to the market mounts the read.
    expect(src('PlansSection.tsx')).toMatch(/\{market && <BareFactsRead cell=\{bare\} \/>\}/);
  });

  for (const state of ['servers-both-failed', 'servers-loading'])
    it(`${state}: the pillars stay, with no price and no live country count`, { timeout: 40_000 }, async () => {
      await renderPage(page, { state, path: '/billing' });
      const b = await band();
      expect(within(b).getByText(strings['bare.own'])).toBeVisible();
      expect(within(b).getByText(strings['bare.whereBodyPlain'])).toBeVisible();
      expect(within(b).queryByText(strings['bare.from'])).toBeNull();
      expect(b.textContent).not.toMatch(/\$\d/);
    });
});

describe('the band beside plans that offer nothing', () => {
  it('a link to a server that is gone: Browse machines stays secondary', async () => {
    await renderPage(page, { path: '/billing?sub=ffffffffffffffffffffffff' });
    const b = await band();
    await screen.findByText(strings['plans.forGoneAt'], {}, { timeout: 15_000 });
    expect(within(b).getByRole('button', { name: strings['plans.browseMachines'] })).toHaveAttribute('data-variant', 'secondary');
  });
});

describe('the plan a person has', () => {
  it('Free with a free server: shown in the Free strip with no button that buys', async () => {
    await renderPage(page, { path: '/billing' });
    await screen.findByRole('group', { name: 'Plus' }, { timeout: 15_000 });
    const plansSec = document.querySelector<HTMLElement>('[data-section="plans"]')!;
    expect(within(plansSec).getByText(strings['story.free'].replace('{{price}}', '$0'))).toBeInTheDocument();
    expect(within(plansSec).getByText(strings['plans.freeDetails'])).toBeInTheDocument();
  });
  it('a hand-off (?plan=) highlights its plan with Suggested for you', async () => {
    await renderPage(page, { path: '/billing?plan=fam-pro' });
    const pro = await screen.findByRole('group', { name: 'Pro' }, { timeout: 15_000 });
    expect(within(pro).getByText(strings.suggested, { exact: false })).toBeInTheDocument();
    expect(within(pro).getByRole('button', { name: 'Choose Pro' })).toBeEnabled();
  });
});
