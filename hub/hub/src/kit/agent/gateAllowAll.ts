// "Allow everything in this chat…" on an approval card: the host gives the function that opens its confirm (the approval
// mode's own, kit/agent/ApprovalMode.tsx) while that switch is on offer for the conversation, else null. The card sends
// nothing itself. No provider (the Board, the dock, a Bot): the card does not offer it. One context for both builds: the web
// card reads it; the terminal card (GateCard.term.tsx) offers no such choice and only re-exports it, so the kit barrel's
// export resolves in the terminal build too.
// A host whose wider choice is not the chat's own (a Bot's tasks: the Bot's Allow everything) gives `{ label, onPress }`: the
// card shows that label, which names what the choice covers, in place of the chat-wide one, and its scope line names Allow once
// and Deny as the call-only choices (the wider one is not).
import { createContext } from 'react';

/** The wider choice with the host's own words for what it covers. */
export interface GateAllowAllOffer {
  /** The text button's words, ending in "…" (it opens a confirmation or the setting itself). */
  label: string;
  /** Opens the host's confirmation or setting; the card sends nothing itself. */
  onPress: () => void;
}

/** Offer the wider approval option through a confirmation or setting: the chat-wide one (a function) or the host's own (an offer). */
export const GateAllowAll = createContext<(() => void) | GateAllowAllOffer | null>(null);
