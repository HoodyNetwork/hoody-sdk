// Vitest: buying or upgrading a plan, everything in it can be read before paying: that plan's own column of the comparison on
// Plans, one row for each thing, also what it does not have. Paying for a server you already have recaps nothing new.
import { describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { formatStorage } from '@kit/format';
import { MORE, PAY, planSays, findPriced } from './order/order.testing';
import order from './order/strings.en.json';
import page from './page';
import strings from './strings.en.json';

// The first window of a file loads its parts: 8 s were measured on a test computer, later ones 1 to 2 s.
vi.setConfig({ testTimeout: 60000 });

const open = async (path: string, confirm: string | RegExp) => {
  await renderPage(page, { state: 'many', path: `/billing${path}` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  await findPriced(dialog, confirm);
  return dialog;
};

const openFacts = async (dialog: HTMLElement) => {
  const trigger = within(dialog).getByRole('button', { name: MORE });
  await userEvent.click(trigger);
  return { trigger, facts: dialog.querySelector<HTMLElement>('[data-disclosure-panel]')! };
};

describe('Everything in the plan, in the plan checkout', () => {
  it('Buy a plan lists the plan with its values before paying', async () => {
    const dialog = await open('?checkout=buy&plan=fam-plus', PAY.buy);
    const { trigger, facts } = await openFacts(dialog);
    expect(planSays(facts, 'computers')).toBe('12');
    expect(planSays(facts, 'cores')).toContain('3');
    expect(planSays(facts, 'ram')).toBe(formatStorage(6));
    expect(planSays(facts, 'disk')).toBe(formatStorage(75));
    expect(planSays(facts, 'net')).toBe('50 Mbit/s');
    expect(planSays(facts, 'snapshots')).toContain('25');
    expect(planSays(facts, 'aliases')).toBe('50');
    expect(planSays(facts, 'boturls')).toBe('25');
    // The multiple in the cards' words (plans.aiMultStandard), never a hard-coded "×2".
    expect(planSays(facts, 'ai')).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '2'));
    // The price stands in the order already.
    expect(planSays(facts, 'price')).toBeNull();
    // The fold is the last row of the frame, under what you get and what you pay, and stands before the agreement.
    const total = within(dialog).getByText(order.today);
    expect(total.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(dialog.querySelector('[data-window-broad]')!.lastElementChild!.contains(trigger)).toBe(true);
    expect(trigger.compareDocumentPosition(within(dialog).getByRole('checkbox', { name: /^I understand/ })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an upgrade lists the plan it moves to', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', PAY.upgrade);
    const { facts } = await openFacts(dialog);
    expect(planSays(facts, 'computers')).toBe('30');
    expect(planSays(facts, 'cores')).toContain('6');
    expect(planSays(facts, 'ram')).toBe(formatStorage(16));
    expect(planSays(facts, 'ai')).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '5'));
  });

  it('paying for a server you have recaps nothing new', async () => {
    const dialog = await open('?checkout=pay&sub=a1b2c3d4e5f60718293a4b02', PAY.pay);
    expect(within(dialog).queryByRole('button', { name: MORE })).toBeNull();
  });
});
