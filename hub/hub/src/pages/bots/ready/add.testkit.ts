// For the tests of a ready-made Bot's form in the New Bot window (parts/newbot2/FromReady.tsx): how a person gets there and what they press.
import { expect, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { modelField, openMore, openMoreModels } from '../newbot.testkit';
import page from '../page';
import words from '../parts/newbot2/strings.en.json';
import strings from '../strings.en.json';

/** The code of the window, loaded once before the first drawing: on a busy computer that alone takes seconds. */
export const loadWindow = () => Promise.all([import('../view'), import('../parts/newbot2/NewBotWindow')]);

/** The list of every model draws only the rows its box has room for: every box gets a size. `vi.restoreAllMocks` takes it back. */
export const roomForRows = () => {
  for (const [side, size] of [['clientHeight', 600], ['clientWidth', 800], ['offsetHeight', 600], ['offsetWidth', 800]] as const) {
    vi.spyOn(HTMLElement.prototype, side, 'get').mockReturnValue(size);
  }
};

export const CREATE =strings['newBot.create'];
export const formOf = (slug = 'site-guard') => `/bots?drawer=new&templateBot=hoody%2F${slug}`;

type Opened = Awaited<ReturnType<typeof renderPage>>;
let last: Opened | undefined;
export const openForm = async (state?: string, slug?: string): Promise<Opened> => {
  last = await renderPage(page, { path: formOf(slug), ...(state ? { state } : {}) });
  return last;
};

export const drawer = async () => within(await screen.findByRole('dialog', undefined, { timeout: 8000 }));
export const website = async () => (await drawer()).findByRole('textbox', { name: words['q.site'] }, { timeout: 8000 });
export const button = async (name: string | RegExp) => (await drawer()).findByRole('button', { name });
/** The name stands under "More". */
export const nameField = async () => {
  const field = () => screen.queryByRole('textbox', { name: strings['newBot.name'] });
  await website().catch(() => undefined);
  if (!field()) await openMore();
  return screen.findByRole('textbox', { name: strings['newBot.name'] });
};
export const isOff = (b: HTMLElement) => b.getAttribute('aria-disabled') === 'true' || (b as HTMLButtonElement).disabled;
export const press = async (name: string) => {
  await waitFor(async () => expect(isOff(await button(name))).toBe(false), { timeout: 8000 });
  await userEvent.click(await button(name));
};
/** Create, once it can be pressed (the computer's models are read). */
export const pressCreate = () => press(CREATE);
/** The computer the Bot will live on, in the window's foot. */
export const computerField = async () => (await drawer()).findByRole('button', { name: new RegExp(strings['picker.computer.label']) });
export const pickComputer = async (name: string) => {
  await userEvent.click(await computerField());
  await userEvent.click(await within(await screen.findByRole('listbox')).findByRole('option', { name: new RegExp(`^${name}`) }));
  await waitFor(async () => expect(await computerField()).toHaveTextContent(name));
};
/** Every model of the computer: "All models" at the foot of the open list. What is in that list, over the form. */
export const openChooser = async () => within(await openMoreModels());
/** The model that is chosen, once the picker is there. */
export const showsModel = (name: RegExp) => waitFor(async () => { await drawer(); expect(modelField()).toHaveTextContent(name); }, { timeout: 8000 });

/** The Bot is made and nothing is left to say about it: its page opens by itself. */
export const made = (id = 'site-guard') => waitFor(() => {
  expect(decodeURIComponent(last?.router.state.location.href ?? '')).toMatch(new RegExp(`^/bots\\?sel=[^&]*~${id}$`));
  expect(screen.queryByRole('dialog')).toBeNull();
}, { timeout: 8000 });
