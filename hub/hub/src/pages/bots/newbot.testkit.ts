// For the tests of New Bot (parts/newbot2): what a person does first to get at a field of the window.
import { act, screen, userEvent, within } from '@app/testing';
import pickWords from '@kit/pick/strings.en.json';
import words from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

const root = (d?: HTMLElement) => (d ? within(d) : screen);

/** The one field: what the Bot should do. */
export const jobField = (d?: HTMLElement) => root(d).getByRole('textbox', { name: words.job });

/** Create where the computer's models cannot be read (a test that answers no such read): the window says so, and the same button then
 *  reads "Create it anyway". */
export async function createAnyway(): Promise<void> {
  await userEvent.click(screen.getByRole('button', { name: strings['newBot.create'] }));
  await userEvent.click(await screen.findByRole('button', { name: words['job.anyway'] }, { timeout: 8000 }));
}

/** The closed model picker, on the edge of the question's box: its text is the model that is chosen. */
export const modelField = (d?: HTMLElement) => root(d).getByRole('button', { name: new RegExp(words.model) });

/** The open list of models. */
export async function openModels(): Promise<HTMLElement> {
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(words.model) }, { timeout: 15_000 }));
  return screen.findByRole('listbox', { name: words.model }, { timeout: 15_000 });
}

/** Every model of the computer: "All models" at the foot of the open list, which stays the same window. */
export async function openMoreModels(): Promise<HTMLElement> {
  await openModels();
  await userEvent.click(await screen.findByRole('button', { name: new RegExp(`^${pickWords['model.all']}`) }));
  return screen.findByRole('dialog', { name: words.model });
}

/** Opens the list and presses a model's row, as soon as it is there. */
export async function pickModel(name: string | RegExp): Promise<void> {
  const list = await openModels();
  await userEvent.click(await within(list).findByRole('option', { name }, { timeout: 15_000 }));
}

/** Claude, OpenAI or Google on top of the open list. One that isn't connected starts its sign-in by the press and closes the list. */
export async function pressMaker(name: 'Claude' | 'OpenAI' | 'Google'): Promise<void> {
  const group = { name: pickWords['model.makers'] };
  // Not the list itself: while the models are read there is none yet, and the three stand there already.
  if (!screen.queryByRole('group', group)) await userEvent.click(await screen.findByRole('button', { name: new RegExp(words.model) }, { timeout: 15_000 }));
  const makers = await screen.findByRole('group', group, { timeout: 15_000 });
  await userEvent.click(within(makers).getByRole('button', { name: new RegExp(`^${name}`) }));
}

/** The same, once the window knows that it isn't connected here: the press starts its sign-in (or opens its key). */
export async function signInMaker(name: 'Claude' | 'OpenAI' | 'Google'): Promise<void> {
  const group = { name: pickWords['model.makers'] };
  if (!screen.queryByRole('group', group)) await userEvent.click(await screen.findByRole('button', { name: new RegExp(words.model) }, { timeout: 15_000 }));
  const makers = await screen.findByRole('group', group, { timeout: 15_000 });
  await userEvent.click(await within(makers).findByRole('button', { name: new RegExp(`${name} ${pickWords['model.signIn']}$`) }, { timeout: 15_000 }));
}

/** A plan chosen by its plain name: its button on top where that starts the sign-in, else its row in the list. */
export async function choosePlan(name: 'Claude' | 'OpenAI' | 'Google'): Promise<void> {
  await pressMaker(name);
  const list = screen.queryByRole('listbox', { name: words.model });
  if (list) await userEvent.click(within(list).getAllByRole('option', { name: new RegExp(`^${name}`) })[0]!);
}

/** The name, what it may do, the link and the helpers stand under "More". Open already, or not there (a sight without the form): nothing. */
export async function openMore(d?: HTMLElement): Promise<void> {
  const more = root(d).queryByRole('button', { name: words.more });
  if (!more || more.getAttribute('aria-expanded') === 'true') return;
  await act(async () => { await userEvent.click(more); });
}
