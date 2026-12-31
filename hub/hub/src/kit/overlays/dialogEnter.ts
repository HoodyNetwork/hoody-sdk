// Enter in a field presses a dialog's primary button. A text field's Enter reaches the dialog by itself; a number field's does
// not (React Aria hands the number over and ends the key there), so NumberField asks for the press here, once the number is in.
import { createContext, type RefObject } from 'react';

/** The dialog's press, always the one of its last render; null where Enter in a field presses nothing. */
export const DialogEnter = createContext<RefObject<() => void> | null>(null);
