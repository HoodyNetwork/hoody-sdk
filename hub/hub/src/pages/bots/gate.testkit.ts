// Test helper for an approval card: Allow once and Deny stand on it, everything else (Add a reason, the wider choices) behind "More choices".
// eslint-disable-next-line no-restricted-imports -- a helper of this page's tests, not page code
import { screen, userEvent, within } from '@app/testing';
import slim from '@kit/agent/slim/slim.strings.en.json';

/** Opens the card's further choices, inside `root` when given, and waits for the card first. */
export async function openMoreChoices(root?: HTMLElement): Promise<void> {
  const at = root ? within(root) : screen;
  await userEvent.click(await at.findByRole('button', { name: slim['gate.more'] }, { timeout: 15000 }));
}
