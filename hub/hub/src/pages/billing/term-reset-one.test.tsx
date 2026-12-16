// Vitest: back from Add funds with a billing term the plan no longer sells, on a plan left with one term. There is no
// term field to say it under, so the drawer says the reset on its own (buy.termReset_*). A plan with several terms
// says it under its field.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from './page';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ resume: null as number | null, forgot: 0 }));
vi.mock('./data', async (orig) => {
  const a: Record<string, any> = await orig();
  return {
    ...a,
    resumeTerm: (family: string | null) => (family ? fx.resume : null),
    forgetResumeTerm: () => {
      fx.forgot += 1;
      fx.resume = null;
    },
  };
});

afterEach(() => {
  fx.resume = null;
  fx.forgot = 0;
});

async function open(plan: string, state = 'plans-terms') {
  await renderPage(page, { state, path: `/billing?checkout=buy&plan=${plan}` });
  return screen.findByRole('dialog', undefined, { timeout: 20000 });
}

describe('a kept term the plan no longer sells', () => {
  const resetToYearly = strings['buy.termReset_other'].replace('{{count}}', '12');
  it('a plan with one term left: the reset is its own notice, and no term field is drawn', async () => {
    fx.resume = 3;
    const dialog = await open('fam-plus', 'plans-one-term');
    expect(await within(dialog).findByText(resetToYearly, undefined, { timeout: 20000 })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radiogroup', { name: strings['buy.termLabel'] })).toBeNull();
    expect(fx.forgot).toBe(1);
  });
  it('nothing kept: no reset is said', async () => {
    const dialog = await open('fam-plus', 'plans-one-term');
    await within(dialog).findByRole('checkbox', undefined, { timeout: 20000 });
    expect(within(dialog).queryByText(resetToYearly)).toBeNull();
  });
  it('a plan with several terms says it under its field, once', async () => {
    fx.resume = 6;
    const dialog = await open('fam-pro');
    const field = await within(dialog).findByRole('radiogroup', { name: strings['buy.termLabel'] }, { timeout: 20000 });
    expect(await within(dialog).findAllByText(strings['buy.termReset_one'])).toHaveLength(1);
    expect(field).toBeInTheDocument();
  });
});
