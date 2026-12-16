// The lower section of the Plans view (Included on every plan) and closing links:
// six concise tiles in a kit Section under Compare plans, plus external documentation/policy links.
// Nothing here buys or sends anything.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const region = (name: string) => screen.findByRole('region', { name }, { timeout: 15_000 });

describe('the lower Plans section', () => {
  it('sits above the Compare plans table as a kit section with six included tiles', async () => {
    await renderPage(page, { path: '/billing' });
    const cmp = await region(strings['plans.cmp.title']);
    const inc = await region(strings['plans.more.all.title']);
    expect(inc.compareDocumentPosition(cmp) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(inc.tagName).toBe('SECTION');
    for (const k of ['inc.computers', 'plans.more.infra.kit', 'inc.bots', 'plans.more.ssh.title', 'plans.more.infra.sites', 'plans.more.trust.encryption'] as const) {
      expect(within(inc).getByText(strings[k])).toBeVisible();
    }
  });

  it('closing external links go to hoody.com over https in a new tab: no story page, no sign-up link', async () => {
    await renderPage(page, { path: '/billing' });
    await region(strings['plans.more.all.title']);
    const links = [...document.querySelectorAll('a')].filter((a) => /^https:\/\//.test(a.getAttribute('href') ?? ''));
    expect(links.length).toBeGreaterThanOrEqual(6);
    for (const a of links) {
      const href = a.getAttribute('href') ?? '';
      expect(href).toMatch(/^https:\/\/(?:docs\.)?hoody\.com\//);
      expect(href).not.toMatch(/story|signup|os\.hoody\.com|api\.hoody\.com/);
      expect(a.getAttribute('target')).toBe('_blank');
    }
    const hrefs = links.map((a) => a.getAttribute('href'));
    for (const want of ['https://hoody.com/infrastructure/', 'https://hoody.com/terms-of-service/', 'https://hoody.com/privacy-policy/', 'https://hoody.com/aup/', 'https://hoody.com/subprocessors/']) expect(hrefs).toContain(want);
  });

  it('nothing here buys or sends: no buy buttons, no developer examples or internal terms', async () => {
    await renderPage(page, { path: '/billing' });
    const inc = await region(strings['plans.more.all.title']);
    expect(within(inc).queryAllByRole('button')).toEqual([]);
    expect(inc.textContent ?? '').not.toMatch(/containers?|promo|curl|npm install|HOODY_TOKEN|Bearer|\{p\}|\{c\}|api\/v1/i);
    expect([...inc.querySelectorAll('pre, code')]).toEqual([]);
  });
});
