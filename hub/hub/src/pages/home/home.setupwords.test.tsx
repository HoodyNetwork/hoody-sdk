// Vitest: the setup panel and the Start something tiles say what to do next. A disabled Redeem says why, a blocked
// setup names where to write, a refused code says what to try, and the Keys tile starts with its verb like the others.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent } from '@app/testing';
import { onboardingStrings as offers } from '../onboarding/fixtures.links';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return { ...kit, usePageLink: (id: string) => ({ kind: 'hub', href: `/${id}` }) };
});

describe('home: the invite code', () => {
  it('stands under the two offers as the other way in: "or", its own title and what it gives, then the field named for it', async () => {
    await renderPage(page, { state: 'invite', realm: 'all' });
    const field = await screen.findByLabelText(strings['setup.invite.field']);
    const order = [document.querySelector('[data-offers]')!, screen.getByText(offers['offer.or'], { exact: true }), screen.getByRole('heading', { name: offers['offer.codeTitle'] }), screen.getByText(offers['offer.code']), field, screen.getByRole('button', { name: strings['setup.invite.redeem'] })];
    for (let i = 1; i < order.length; i++) expect(order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The title stands for the field's drawn label; the name is still the field's own.
    expect(screen.queryByText(strings['setup.invite.field'], { exact: true })).toBeNull();
  });

  it('Redeem with an empty field sends nothing and shows an inline field error; typing clears it', async () => {
    await renderPage(page, { state: 'invite', realm: 'all' });
    const box = await screen.findByLabelText(strings['setup.invite.field']);
    const redeem = () => screen.getByRole('button', { name: strings['setup.invite.redeem'] });
    expect(redeem()).toBeEnabled();
    await userEvent.click(redeem());
    expect(await screen.findByText(strings['setup.invite.typeFirst'])).toBeInTheDocument();
    await userEvent.type(box, 'abc123');
    expect(screen.queryByText(strings['setup.invite.typeFirst'])).toBeNull();
    expect(redeem()).toBeEnabled();
  });
});

describe('home: words with a next step', () => {
  it('a blocked setup names the Support page, and a refused code says what to try', () => {
    expect(strings['setup.blocked.support']).toMatch(/Write to us from the Support page\.$/);
    expect(strings['setup.blocked.code']).toMatch(/Check the code, or ask whoever gave it to you for another\.$/);
    expect(strings['setup.invite.typeFirst']).toBe('Type the code first.');
  });

  it('the Keys tile starts with its verb like the other tiles, and the AI page is named as the menu names it', () => {
    expect(strings['actions.keys']).toBe('Open Keys and tokens');
    expect(strings['actions.ai.page']).toBe(strings['needs.page.ai']);
  });
});
