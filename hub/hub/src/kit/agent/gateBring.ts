// gateBring: a request, from the frame around a transcript (ConversationView.term: Activity's Show, a sheet that closes as a
// gate arrives), to bring one gate's card into view and give it the keyboard. The terminal transcript (SessionView.term)
// reads it; the web frame finds the card in the DOM instead. `n` counts requests, so asking for the same gate twice brings it twice.
import { createContext } from 'react';

export interface GateBring { id: string | null; n: number }
export const GateBringContext = createContext<GateBring>({ id: null, n: 0 });

/** For one card: how often it was asked for (SessionView.term, by either Show). At each more the terminal GateCard takes the
 *  keyboard as on arrival: its answer field, else the card itself, never a button. */
export const GateAskedContext = createContext(0);
