// Beside Plus and Pro, the Bare metal card says what a whole machine adds, in the Compare table's own words: no fixed
// number of computers (only the machine's capacity) and virtual machines inside them. Both are true of every machine,
// so they show before (and without) the market read, as the hardware row does.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const band = () => screen.findByRole('group', { name: strings['plans.bareMetal'] }, { timeout: 15_000 });

describe('the Bare metal card says what a whole machine adds', () => {
  it('privacy, isolation, dedicated hardware, and Compare table confirms computers & VMs', async () => {
    await renderPage(page, { path: '/billing' });
    const b = await band();
    for (const k of ['bare.privacy', 'bare.security', 'bare.own', 'bare.where'] as const) {
      expect(within(b).getByText(strings[k])).toBeInTheDocument();
    }
    expect(within(b).getByText(strings['bare.securityBody'])).toBeInTheDocument();
    const cmp = await screen.findByRole('region', { name: strings['plans.cmp.title'] });
    expect(within(cmp).getByText(strings['plans.cmp.bareComputers'])).toBeInTheDocument();
    expect(within(cmp).getByText(strings['plans.cmp.vmsBare'])).toBeInTheDocument();
  });
});
