// For the tests of "Connect a device": goes to one of its three steps the way a person does, with Next and Back.
import { userEvent, within } from '@app/testing';
import strings from './strings.en.json';

const STEPS = ['what', 'laptop', 'run'] as const;
export type SetupStep = (typeof STEPS)[number];

/** The step that is open: the only one with a body. */
export const stepNow = (dlg: HTMLElement): SetupStep | undefined => STEPS.find((id) => dlg.querySelector(`[data-step="${id}"] [role="region"]`) !== null);

export async function toStep(dlg: HTMLElement, id: SetupStep): Promise<void> {
  for (let n = 0; n < STEPS.length; n++) {
    const now = stepNow(dlg);
    if (!now) throw new Error('no step is open');
    if (now === id) return;
    const back = STEPS.indexOf(id) < STEPS.indexOf(now);
    // A port another tunnel holds (the sample world's 3000): the person decides first. Taking it over keeps the number.
    const take = !back && now === 'laptop' ? within(dlg).queryByRole('button', { name: strings['setup.taken.take'] }) : null;
    if (take) await userEvent.click(take);
    await userEvent.click(within(dlg).getByRole('button', { name: strings[back ? 'setup.back' : now === 'what' ? 'setup.go' : 'setup.goRun'] }));
  }
  if (stepNow(dlg) !== id) throw new Error(`step ${id} did not open`);
}
