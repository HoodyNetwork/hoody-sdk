// What a person does in the New realm window, for its tests: name it, pick computers it starts with, press Create.
import { expect } from 'vitest';
import { screen, userEvent, waitFor, within } from '@app/testing';
import strings from './strings.en.json';

export const T = 8000;

/** The New realm window, once it is drawn. */
export const formWindow = () => screen.findByRole('dialog', { name: strings.title }, { timeout: T });
export const nameField = () => screen.findByLabelText(strings['name.label'], undefined, { timeout: T });
/** Create, whichever of its two buttons stands there now (the live one, or the one that says why it is off). */
export const createButton = () => screen.getByRole('button', { name: new RegExp(`^${strings.create}`) });
/** Create once nothing holds it back: the names and the limit are read. */
export const liveCreate = () => waitFor(() => {
  const b = createButton();
  expect(b).toBeEnabled();
  expect(b).not.toHaveAttribute('aria-disabled', 'true');
  return b;
}, { timeout: T });

export async function named(name: string): Promise<void> {
  await userEvent.type(await nameField(), name);
}

/** Opens the list of computers the realm can start with. */
export async function openComputers(): Promise<void> {
  const win = await formWindow();
  await userEvent.click(within(win).getByRole('radio', { name: new RegExp(strings['new.with']) }));
  await userEvent.click(await within(win).findByRole('button', { name: new RegExp(strings['summary.computers']) }, { timeout: T }));
}
export const option = (name: string) => screen.findByRole('option', { name: new RegExp(`^${name}\\b`) }, { timeout: T });

/** Picks these computers and closes their list. */
export async function pick(...names: readonly string[]): Promise<void> {
  await openComputers();
  for (const n of names) await userEvent.click(await option(n));
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryAllByRole('option')).toHaveLength(0), { timeout: T });
}

export async function create(): Promise<void> {
  await userEvent.click(await liveCreate());
}

type Router = { state: { location: { pathname: string } } };
/** A run made in full goes on to the new realm's own page (endlinks.test.tsx has the link itself). */
export const wentOn = (router: Router) => waitFor(() => expect(router.state.location.pathname).toMatch(/^\/realms\/[0-9a-f]{24}$/), { timeout: T });
