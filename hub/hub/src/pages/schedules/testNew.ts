// Test helper: the New schedule window's box and the chips at its foot. A chip is named "what: its value", so the tests press it by
// what it chooses.
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import strings from './strings.en.json';

const KIND = { ai: 'nw.kind.ai', command: 'kind.cron', web: 'nw.kind.web', script: 'kind.exec' } as const;
const WAIT = { timeout: 8000 };

/** The window (the one dialog with this title). */
export const newWindow = (): Promise<HTMLElement> => screen.findByRole('dialog', { name: strings['new.title'] }, WAIT);
export const chip = (d: HTMLElement, name: string): HTMLElement => within(d).getByRole('button', { name: new RegExp(`^${name}: `) });
export const kindChip = (d: HTMLElement): HTMLElement => chip(d, strings['nw.kind']);
export const whenChip = (d: HTMLElement): HTMLElement => chip(d, strings['e.when']);
export const createIn = (d: HTMLElement): HTMLElement => within(d).getByRole('button', { name: strings['ed.create'] });
/** Whether Create can be pressed. While it is off it can still be reached, to hear what it waits for (aria-disabled). */
export const isOn = (d: HTMLElement): boolean => createIn(d).getAttribute('aria-disabled') !== 'true' && !createIn(d).hasAttribute('disabled');
/** The one leading field of the kind shown. */
export const box = (d: HTMLElement, kind: 'ai' | 'command' | 'web'): HTMLInputElement =>
  within(d).getByRole<HTMLInputElement>('textbox', { name: strings[({ ai: 'nw.ai.what', command: 'nw.cmd', web: 'nw.web' } as const)[kind]] });

export async function pickKind(d: HTMLElement, kind: keyof typeof KIND): Promise<void> {
  await userEvent.click(kindChip(d));
  await userEvent.click(await screen.findByRole('menuitemradio', { name: strings[KIND[kind]] }));
}
/** Opens the times and presses one by its words. */
export async function pickWhen(d: HTMLElement, choice: string): Promise<void> {
  await userEvent.click(whenChip(d));
  await userEvent.click(await screen.findByRole('button', { name: choice }));
}
export const EVERY_15 = 'Every 15 minutes';

/** A whole command, ready to be created: every 15 minutes. */
export async function fillCommand(command: string): Promise<HTMLElement> {
  const d = await newWindow();
  await pickKind(d, 'command');
  await userEvent.type(box(d, 'command'), command);
  await pickWhen(d, EVERY_15);
  return d;
}
