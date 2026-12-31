// For tests: the Hub's one model list (kit/pick) as a person uses it. A closed field is a button that carries its label and the held
// model; pressing it opens a window with a search and the models.
import { act, screen, userEvent, waitFor, within } from '@app/testing';
import { settle } from '@core/test/env';
import { expect } from 'vitest';

const flush = async () => {
  for (let i = 0; i < 10; i++) await act(async () => { await settle(); });
};

/** The closed field with this label, or null where the page has none. */
export const queryModelField = (label: string): HTMLElement | null =>
  screen.queryAllByRole('button').find((b) => b.hasAttribute('data-pick-field') && (b.textContent ?? '').trim().endsWith(` ${label}`)) ?? null;

export function modelField(label: string): HTMLElement {
  const b = queryModelField(label);
  if (!b) throw new Error(`no model field "${label}"; there are: ${screen.queryAllByRole('button').filter((x) => x.hasAttribute('data-pick-field')).map((x) => x.textContent).join(' | ')}`);
  return b;
}

/** Opens the list and leaves it open; `typed` goes into its search. */
export async function openModels(label: string, typed = ''): Promise<HTMLElement> {
  await userEvent.click(modelField(label));
  const list = await screen.findByRole('dialog', { name: label });
  if (typed) await userEvent.type(within(list).getByRole('combobox'), typed);
  await flush();
  return list;
}

/** Closes an open list. */
export async function closeModels(label: string): Promise<void> {
  if (screen.queryByRole('dialog', { name: label })) await userEvent.keyboard('{Escape}');
  await flush();
}

/** Chooses the model whose row reads `name`; the press closes the list. */
export async function pickModel(label: string, name: RegExp, typed = ''): Promise<void> {
  const list = await openModels(label, typed);
  await userEvent.click(within(list).getByRole('option', { name }));
  await waitFor(() => expect(screen.queryByRole('dialog', { name: label })).toBeNull());
  await flush();
}
