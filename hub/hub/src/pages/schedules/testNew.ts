// Test helper: the New schedule window's box and its choices. A choice is the Hub's own list; its button is named "its value, what it
// chooses" ("Every day When"), so the tests press it by what it chooses.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect } from 'vitest';
import strings from './strings.en.json';

const KIND = { ai: 'nw.kind.ai', command: 'kind.cron', web: 'nw.kind.web', script: 'kind.exec' } as const;
const WAIT = { timeout: 8000 };

/** The window (the one dialog with this title). */
export const newWindow = (): Promise<HTMLElement> => screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
export const chip = (d: HTMLElement, name: string): HTMLElement => within(d).getByRole('button', { name: new RegExp(`${name}$`) });
export const kindChip = (d: HTMLElement): HTMLElement => chip(d, strings['nw.kind']);
export const whenChip = (d: HTMLElement): HTMLElement => chip(d, strings['e.when']);
/** The time is a field of its own beside the choice: both must say it. */
export function expectWhen(d: HTMLElement, choice: string, time: string): void {
  expect(whenChip(d)).toHaveTextContent(choice);
  expect(chip(d, strings['ed.time'])).toHaveTextContent(time);
}
export const createIn = (d: HTMLElement): HTMLElement => within(d).getByRole('button', { name: strings['ed.create'] });
/** Whether Create can be pressed. While it is off it can still be reached, to hear what it waits for (aria-disabled). */
export const isOn = (d: HTMLElement): boolean => createIn(d).getAttribute('aria-disabled') !== 'true' && !createIn(d).hasAttribute('disabled');
/** The one leading field of the kind shown. */
export const box = (d: HTMLElement, kind: 'ai' | 'command' | 'web'): HTMLInputElement =>
  within(d).getByRole<HTMLInputElement>('textbox', { name: strings[({ ai: 'nw.ai.what', command: 'nw.cmd', web: 'nw.web' } as const)[kind]] });

const choose = async (button: HTMLElement, words: string): Promise<void> => {
  await userEvent.click(button);
  await userEvent.click(await screen.findByRole('option', { name: new RegExp(`^${words}`) }));
};
export const pickKind = (d: HTMLElement, kind: keyof typeof KIND): Promise<void> => choose(kindChip(d), strings[KIND[kind]]);
/** Opens the times and presses one by its words. */
export const pickWhen = (d: HTMLElement, choice: string): Promise<void> => choose(whenChip(d), choice);
export const EVERY_15 = 'Every 15 minutes';

/** A whole command, ready to be created: every 15 minutes. */
export async function fillCommand(command: string): Promise<HTMLElement> {
  const d = await newWindow();
  await pickKind(d, 'command');
  await userEvent.type(box(d, 'command'), command);
  await pickWhen(d, EVERY_15);
  return d;
}
