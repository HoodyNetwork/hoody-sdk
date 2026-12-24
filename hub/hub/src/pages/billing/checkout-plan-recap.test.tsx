// Vitest: buying or upgrading a plan, the Checkout drawer recaps what is bought before paying: a "What you
// get" list of the chosen plan's specs, the same rows and labels the Plans comparison shows (logic.ts planRows over
// core's planFacts), each next to its value. Paying for a server you already have recaps nothing new.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { formatStorage } from '@kit/format';
import page from './page';
import strings from './strings.en.json';

const open = async (path: string, confirm: string | RegExp) => {
  await renderPage(page, { path: `/billing${path}` });
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('button', { name: confirm }, { timeout: 20000 });
  return dialog;
};

// One label/value pair of the recap, as the kit's Facts lays it out (dt + dd in one row).
const valueOf = (facts: HTMLElement, label: string) => {
  const dt = within(facts).getByText(label);
  return dt.parentElement?.querySelector('dd')?.textContent ?? null;
};

const openFacts = async (dialog: HTMLElement) => {
  const trigger = within(dialog).getByRole('button', { name: strings['co.whatYouGet'] });
  await userEvent.click(trigger);
  return { trigger, facts: dialog.querySelector<HTMLElement>('[data-disclosure-panel]')! };
};

describe('What you get, in the plan checkout', () => {
  it('Buy a plan lists the plan specs with their values before paying', async () => {
    const dialog = await open('?checkout=buy&plan=fam-plus', /^Buy Plus/);
    // Buy a plan's recap is the What you get fold (a calm spec list), as the upgrade's.
    const { trigger, facts } = await openFacts(dialog);
    // The cards' order: Computers first, as a spec list.
    expect(facts.querySelector('dt')?.textContent).toBe(strings['buy.resComputers']);
    expect(facts.querySelector('[class*="spec"]')).not.toBeNull();
    expect(valueOf(facts, strings['buy.resCpu'])).toBe('3');
    expect(valueOf(facts, strings['buy.resRam'])).toBe(formatStorage(6));
    expect(valueOf(facts, strings['buy.resDisk'])).toBe(formatStorage(75));
    expect(valueOf(facts, strings['buy.resComputers'])).toBe('12');
    expect(valueOf(facts, strings['buy.resDiskIo'])).toBe('400 MiB/s');
    expect(valueOf(facts, strings['buy.resNetwork'])).toBe('50 Mbps');
    expect(valueOf(facts, strings['buy.resSnapshots'])).toBe('25');
    expect(valueOf(facts, strings['buy.resAliases'])).toBe('50');
    expect(valueOf(facts, strings['buy.resBotUrls'])).toBe('25');
    // The multiple in the cards' words (plans.aiMultStandard), never a hard-coded "×2".
    expect(valueOf(facts, strings['buy.includedAi'])).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '2'));
    // Buy a plan: what you pay sits right under the term, above What you get (the shortfall stays above the fold).
    const summary = within(dialog).getByRole('group', { name: 'You pay now' });
    expect(summary.compareDocumentPosition(trigger) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an upgrade lists the plan it moves to', async () => {
    const dialog = await open('?checkout=upgrade&sub=a1b2c3d4e5f60718293a4b01&plan=fam-pro', strings['up.confirm']);
    const { facts } = await openFacts(dialog);
    expect(valueOf(facts, strings['buy.resCpu'])).toBe('6');
    expect(valueOf(facts, strings['buy.resRam'])).toBe(formatStorage(16));
    expect(valueOf(facts, strings['buy.resComputers'])).toBe('30');
    expect(valueOf(facts, strings['buy.includedAi'])).toBe(strings['plans.aiMultStandard'].replace('{{n}}', '5'));
    // The same calm spec list as Buy a plan, Computers first.
    expect(facts.querySelector('[class*="spec"]')).not.toBeNull();
    expect(facts.querySelector('dt')?.textContent).toBe(strings['buy.resComputers']);
  });

  it('paying for a server you have recaps nothing new', async () => {
    const dialog = await open('?checkout=pay&sub=a1b2c3d4e5f60718293a4b02', strings['subs.payConfirm']);
    expect(within(dialog).queryByRole('button', { name: strings['co.whatYouGet'] })).toBeNull();
  });
});
