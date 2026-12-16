// The one difference allowed between the SDK's Bot-to-Bot helper (lib/bot-peers.ts, lib/bot-peers-types.ts) and the
// pinned copy the Bots page runs (peers.helper.ts, peers.helper-types.ts): the types module's import path, and one unused
// type import the Hub's lint refuses. Each entry
// is [SDK text, copy text], applied to every occurrence. peers.helper.test.ts checks the copy against the SDK with it.
export const PEERS_HELPER_CARRY: ReadonlyArray<readonly [string, string]> = [
  ["from './bot-peers-types.js';", "from './peers.helper-types';"],
  // A type the helper imports and only re-exports by name further down: the Hub's lint refuses the unused import.
  ['  AgentBotPeerContact,\n  AgentBotPeerContactIn,\n  AgentBotPeerUnusableCode,\n', '  AgentBotPeerContactIn,\n  AgentBotPeerUnusableCode,\n'],
];

/** The SDK helper's text as the Hub copy holds it. */
export const carried = (sdk: string): string => PEERS_HELPER_CARRY.reduce((s, [from, to]) => s.split(from).join(to), sdk);
