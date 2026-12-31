// What the tests of the web's Email list share: its lines, their ticks, the bar above them and the ways to another folder.
import { expect } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import strings from './strings.en.json';

export const WAIT = { timeout: 8000 };
export type Shown = Awaited<ReturnType<typeof renderPage>>;

export const lines = () => [...document.querySelectorAll<HTMLElement>('li[data-row-id]')];
export const idOf = (line: Element) => line.getAttribute('data-row-id')!;
export const lineOf = (id: string) => document.querySelector<HTMLElement>(`li[data-row-id="${CSS.escape(id)}"]`);
/** At least `min` emails stand in the list. */
export const listed = (min = 2) => waitFor(() => expect(lines().length).toBeGreaterThanOrEqual(min), WAIT);
/** Opens an email as a press on its line does. */
export const open = (line: Element) => userEvent.click(line.querySelector('[data-email]')!);

/** The ticks of the lines (never the one that takes all in sight). */
export const boxes = () => lines().flatMap((l) => within(l).queryAllByRole('checkbox'));
export const ticked = () => boxes().filter((c) => (c as HTMLInputElement).checked || c.getAttribute('aria-checked') === 'true');
export const idsOf = (ticks: readonly Element[]) => ticks.map((c) => idOf(c.closest('li')!));

/** The bar above the list, with what can be done to the ticked emails. */
export const bar = () => within(screen.getAllByRole('toolbar', { name: strings['inbox.toolbar'] })[0]!);
export const inBar = (name: string) => waitFor(() => bar().getByRole('button', { name }), WAIT);
/** Opens the menu of that bar. */
export const menu = async () => userEvent.click(await inBar('More actions'));
/** An entry of that menu that comes once something was read, "Mark all read (n)" with its count. */
export async function menuItem(name: string): Promise<HTMLElement> {
  await waitFor(async () => {
    if (screen.queryByRole('menuitem') === null) await menu();
    const found = screen.queryByRole('menuitem', { name });
    if (found === null) await userEvent.keyboard('{Escape}');
    expect(found).not.toBeNull();
  }, WAIT);
  return screen.getByRole('menuitem', { name });
}

export const go = (r: Shown, href: string) => act(async () => { await r.router.navigate({ href } as never); });
export const search = (r: Shown) => r.router.state.location.search as Record<string, string | undefined>;

/** A phone's window: the page carries Compose and the folders itself. The page is measured by the Hub's main area, which a
 *  test has to lend: nothing is laid out here. */
export function phone(): void {
  window.innerWidth = 390;
  if (document.getElementById('hub-main')) return;
  const main = document.createElement('div');
  main.id = 'hub-main';
  Object.defineProperty(main, 'clientWidth', { value: 390 });
  document.body.append(main);
}
/** Reply of the opened email; its name says who it goes to. */
export const replyButton = () => screen.findByRole('button', { name: /^Reply to / }, WAIT);
/** The opened email's "..." menu. */
export async function mailMenu(): Promise<void> {
  const top = await waitFor(() => { const el = document.querySelector<HTMLElement>('[data-more]'); expect(el).not.toBeNull(); return el!; }, WAIT);
  await userEvent.click(within(top).getByRole('button', { name: 'More actions' }));
}
/** Opens "How it arrived" of the opened email, from its "..." menu, and gives it. */
export async function arrived(): Promise<HTMLElement> {
  await mailMenu();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['arrive.title'] }, WAIT));
  return screen.findByRole('region', { name: strings['arrive.title'] }, WAIT);
}
/** A button of the opened email's bar. */
export const inMailBar = (name: string) => waitFor(() => within(document.querySelector<HTMLElement>('[data-read]')!).getByRole('button', { name }), WAIT);
/** Back from the opened email to the list. */
export const back = async () => userEvent.click(await screen.findByRole('button', { name: /^Back to / }, WAIT));

/** After a test with the reading pane or a phone: the usual window again, and the choice forgotten. */
export function noPane(): void {
  window.innerWidth = 1024;
  document.getElementById('hub-main')?.remove();
  window.localStorage.clear();
}
/** A window wide enough for the reading pane, with the pane on: the list and an email stand side by side. */
export async function readingPane(): Promise<void> {
  await act(async () => { window.innerWidth = 1600; window.dispatchEvent(new Event('resize')); });
  await listed();
  await menu();
  await userEvent.click(await screen.findByRole('menuitem', { name: strings['inbox.pane'] }, WAIT));
}
