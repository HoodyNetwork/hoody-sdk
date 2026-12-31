// Test helper: the Sandbox window folds its fields; this opens the row Resources as a person does and gives one of its fields.
import { userEvent, within } from '@app/testing';
import { makeT } from '@kit';
import strings from './strings.en.json';

const t = makeT(strings);

/** Opens a folded row of the window (Files, Network, Resources), or leaves it open. */
export async function openRow(d: HTMLElement, row: 'files' | 'network' | 'resources'): Promise<HTMLElement> {
  const line = within(d).getByRole('button', { name: new RegExp(`^${t(`sb.ed.${row}`)} `) });
  if (line.getAttribute('aria-expanded') !== 'true') await userEvent.click(line);
  return line;
}

export async function limitField(d: HTMLElement, field: 'maxMemory' | 'maxPids' = 'maxMemory'): Promise<HTMLElement> {
  await openRow(d, 'resources');
  return within(d).getByRole('textbox', { name: t(`sb.ed.${field}`) });
}
