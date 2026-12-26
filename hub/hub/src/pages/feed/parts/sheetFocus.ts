// What a view that covers the card takes from the page below it: where the keyboard goes when it closes (to the card, so its
// keys work again at once), and "1 needs you", which stays in sight also while the page's own top is covered.
import { createContext, useContext, type ReactNode } from 'react';

/** null: the usual return, to what opened the sheet. */
export const SheetFocus = createContext<() => HTMLElement | null>(() => null);
export const useSheetFocus = (): (() => HTMLElement | null) => useContext(SheetFocus);

/** For the drawer's head, beside its close button; null while the page's top can be seen. */
export const SheetNeeds = createContext<ReactNode>(null);
export const useSheetNeeds = (): ReactNode => useContext(SheetNeeds);
