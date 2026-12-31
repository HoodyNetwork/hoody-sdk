// The router draws a page a step behind the address (app/pageRouter.tsx), so on a phone the page left would stand there until the talk
// opened has loaded. The shell gives the router what to show meanwhile; alone, without the shell (page tests), there is nothing.
import { type ComponentType, createContext } from 'react';

export interface HubPlace { pathname: string; search: Readonly<Record<string, unknown>> }

/** `at`: the address now. `drawn`: the address of the page that still stands there; null while none does. */
export const TalkWaitSlot = createContext<ComponentType<{ at: HubPlace; drawn: HubPlace | null }> | null>(null);
