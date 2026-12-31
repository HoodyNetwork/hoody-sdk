// Test helpers for the Link tab's first card: it shows the address of one use at a time, the use picked in its choice.
import { screen, userEvent, within } from '@app/testing';
import strings from './strings.en.json';

export type UseKind = 'chat' | 'openai' | 'anthropic' | 'mcp' | 'skill';

/** The card "Access by link". */
export async function linkCard(): Promise<HTMLElement> {
  const head = await screen.findByRole('heading', { name: strings['linkGlance.title'] });
  return head.closest('section') as HTMLElement;
}

/** The card's head: Limits and websites, and the link's own menu. */
export async function linkHead(): Promise<HTMLElement> {
  return (await linkCard()).querySelector('header') as HTMLElement;
}

/** Pick what the link is to be used with, and give the card that now shows that address. */
export async function pickUse(id: UseKind): Promise<ReturnType<typeof within>> {
  const card = within(await linkCard());
  await userEvent.click(card.getByRole('radio', { name: strings[`addr.works.${id}`] }));
  return card;
}

/** Pick a use and open its "How to use" drawer. */
export async function openUsageOf(id: UseKind): Promise<HTMLElement> {
  const kind = strings[`addr.kind.${id}`];
  const card = await pickUse(id);
  await userEvent.click(card.getByRole('button', { name: strings['addr.howName'].replace('{{kind}}', kind) }));
  return screen.findByRole('dialog', { name: `${kind} address` });
}
