/** `board_pair`: a chat with working windows beside it (pages/board, the pair), the chat's move there and back without a loss
 *  (kit/agent/chatMove.ts), and a port's window that keeps the whole page of its link (linkPage.ts). Off in code:
 *  `__HUB_BOARD_PAIR__` is false in every command and mode unless the build or the dev server is started with HUB_BOARD_PAIR=1
 *  (vite.modes.ts hubBoardPairFor); a Vitest suite turns it on with vi.stubGlobal. A build that defines no such name (the terminal, the
 *  one-file Hub) has it off. Read at call time, never at module load. */
export function boardPairOn(): boolean {
  return typeof __HUB_BOARD_PAIR__ !== 'undefined' && __HUB_BOARD_PAIR__;
}

/** A value that is there with the switch on alone: a port's whole `page` (query and fragment too) in an address, an Add link and a
 *  tile. Whatever reads or writes one asks here, so with the switch off each of them is what it was before. */
export const pairOnly = <T>(value: T): T | undefined => (boardPairOn() ? value : undefined);
