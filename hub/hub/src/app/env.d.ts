/** true in hub:dev, hub:shots, page specs and Vitest: pages read their fixtures.ts. */
declare const __HUB_FIXTURES__: boolean;
/** The AI theme designer's one entry (kit/theme/designer/Entry.tsx): false in every build and mode (vite.modes.ts
 *  hubDesignerFor, the terminal loader and ship build); a Vitest suite turns it on with vi.stubGlobal. */
declare const __HUB_DESIGNER__: boolean;
/** The account's ready-made theme (the account menu's Theme rows; the account's theme read at boot, on focus and on
 *  reconnect, and drawn): true in every web build and mode (vite.modes.ts hubReadyThemesFor; HUB_READY_THEMES=0 builds
 *  without it), false in the terminal (no consumer: its menu has no Theme rows). A Vitest suite turns it off with
 *  vi.stubGlobal. Read at call time, never at module load. */
declare const __HUB_READY_THEMES__: boolean;
/** The switch `board_pair` (kit/boardPair.ts): false in every build and mode unless HUB_BOARD_PAIR=1 (vite.modes.ts
 *  hubBoardPairFor). The terminal and the one-file Hub do not define it, so it is read with `typeof` first. */
declare const __HUB_BOARD_PAIR__: boolean;
/** hub:dev --page <id>: the only page the router keeps ('' = all). */
declare const __HUB_PAGE__: string;
