// For tests: "Where it runs" on a computer's Overview (parts/inside/overview/Where.tsx), the section with its server, its
// size and, on a press, what is in use now.
import { screen, userEvent, waitFor, within } from '@app/testing';
import strings from './parts/inside/overview/strings.en.json';

/** The section's own words. */
export const whereWords = strings;

/** The section, once it shows. A file's first render pays the page's cold start. */
export const findWhere = (wait: { timeout: number } = { timeout: 20_000 }): Promise<HTMLElement> => screen.findByRole('region', { name: strings['where.title'] }, wait);

/** The same with its usage shown and read. */
export async function openUsage(wait: { timeout: number } = { timeout: 20_000 }): Promise<HTMLElement> {
  const section = await findWhere(wait);
  await userEvent.click(within(section).getByRole('button', { name: strings['where.usage'] }));
  await waitFor(() => { if (!within(section).queryAllByRole('meter').length) throw new Error('no usage is shown'); }, wait);
  return section;
}

/** The value beside one of the section's words ("Size", "Space", "Processor"): a line of the kit's FactLines, or a term of the usage list. */
export function whereFact(section: HTMLElement, word: keyof typeof strings): HTMLElement {
  return within(section).getByText(strings[word], { selector: 'dt, li > * > span:first-child' }).nextElementSibling as HTMLElement;
}
