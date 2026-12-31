// Test helpers for a colour option: ready colours, then one field that shows the colour and opens the chooser, where a code is typed.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { expect } from 'vitest';

/** The field of one colour: a button that says the colour. */
export const colourField = (place: HTMLElement) => within(place).getByRole('button', { name: /Any colou?r/ });
const codeBox = () => screen.findByRole('textbox', { name: /hex code/i });
const press = async (el: Element) => { await act(async () => { fireEvent.click(el); }); };

/** Opens the chooser and types into it; the chooser stays open. */
export async function typeColour(place: HTMLElement, text: string): Promise<void> {
  // A real press focuses the field first; that is where the chooser gives the focus back.
  await act(async () => { colourField(place).focus(); });
  await press(colourField(place));
  const box = await codeBox();
  // Typing and pressing Done hold the focus inside the chooser, as in a browser; closing hands it back from there.
  await act(async () => { box.focus(); fireEvent.change(box, { target: { value: text } }); });
  const done = screen.getByRole('button', { name: /^Done$/ });
  await act(async () => { done.focus(); });
  await press(done);
}
const closed = () => waitFor(() => expect(screen.queryByRole('textbox', { name: /hex code/i })).toBeNull());
/** A typed colour is taken: the chooser closes. */
export async function pickColour(place: HTMLElement, text: string): Promise<void> {
  await typeColour(place, text);
  await closed();
}
export async function clearColour(place: HTMLElement): Promise<void> {
  await press(colourField(place));
  await codeBox();
  await press(screen.getByRole('button', { name: /^Clear/ }));
  await closed();
}
