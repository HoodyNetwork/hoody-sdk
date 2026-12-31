// For tests: one project in "By project" (its name, people and rules in front of its computers) and its permissions window.
import { screen, userEvent, within } from '@app/testing';
import all from './parts/inside/all/strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 15_000 };

/** What stands in front of the computers of the project with this name: people, rules and its "..." menu. */
export const plateOf = async (name: string): Promise<HTMLElement> =>
  (await screen.findByRole('heading', { name }, LONG)).closest('header') as HTMLElement;

/** The "..." button of one project. */
export const menuButtonOf = (plate: HTMLElement, name: string): HTMLElement =>
  within(plate).getByRole('button', { name: all['project.menu'].replace('{{name}}', name) });

/** Opens the "..." menu of one project. */
export async function openMenu(name: string): Promise<HTMLElement> {
  await userEvent.click(menuButtonOf(await plateOf(name), name));
  return screen.findByRole('menu', {}, LONG);
}

/** Presses "New computer in <project>", at the end of its computers. */
export async function pressAddTo(name: string): Promise<void> {
  await userEvent.click(await screen.findByRole('button', { name: all['free.addTo'].replace('{{name}}', name) }, { timeout: 40_000 }));
}

/** Opens the permissions window of one project, from its menu. */
export async function openPerms(name: string): Promise<HTMLElement> {
  await userEvent.click(within(await openMenu(name)).getByRole('menuitem', { name: new RegExp(strings['pp.open']) }));
  return screen.findByRole('dialog', { name: strings['pp.title'].replace('{{name}}', name) }, LONG);
}

/** A project's people and rules are read once it is in sight, and the test page has no screen: here everything is. Returns
 *  the way back to before. */
export function allInSight(): () => void {
  const saved = globalThis.IntersectionObserver;
  class Eye {
    constructor(private readonly tell: (e: { isIntersecting: boolean; target: Element }[]) => void) {}
    observe(el: Element) { this.tell([{ isIntersecting: true, target: el }]); }
    unobserve() {}
    disconnect() {}
  }
  globalThis.IntersectionObserver = Eye as unknown as typeof IntersectionObserver;
  return () => { globalThis.IntersectionObserver = saved; };
}
