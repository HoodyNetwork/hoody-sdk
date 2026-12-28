// The web Hub's fixture decision, in one place (vite.config.mts uses it; src/app/core-barrel.test.ts pins it; no Vite here).
//   fixtures: dev serve, `--mode fixtures` (hub:shots, page specs), vitest (`test` mode). A production `vite build`: never.
//   '@core': the fixture barrel (src/core/index.fixtures.ts: the web barrel plus core's fixture-only states) only with
//   fixtures; the web barrel src/core/index.ts in a production build, whose fixture names __HUB_FIXTURES__ folding keeps
//   out of /auth/home. The terminal ship build names its own fixture-free barrel, src/core/index.live.ts
//   (scripts/term/resolve.ts FIXTURE_BARRELS).
import path from 'node:path';

export function hubFixturesFor(command: 'serve' | 'build', mode: string): boolean {
  return command === 'serve' || mode === 'fixtures' || mode === 'test';
}

/** __HUB_DESIGNER__ (the AI theme designer's entry and its Jump to section): off in every command and mode; turning it
 *  on is this one line. Tests turn it on per suite (vi.stubGlobal), never through a mode. */
export function hubDesignerFor(_command: 'serve' | 'build', _mode: string): boolean {
  return false;
}

/** __HUB_READY_THEMES__ (the account's ready-made theme: the account menu's Theme rows, reading the account's theme at
 *  boot and again on focus or reconnect, and drawing SIMPLE when the account holds it): on in every command and mode.
 *  HUB_READY_THEMES=0 builds the Hub without it, whose shell and account menu equal a Hub that never
 *  had ready-made themes (the parity proof). Tests turn it off per suite (vi.stubGlobal). */
export function hubReadyThemesFor(_command: 'serve' | 'build', _mode: string, env: Record<string, string | undefined> = process.env): boolean {
  return env.HUB_READY_THEMES !== '0';
}

/** __HUB_BOARD_PAIR__ (the switch `board_pair`, src/kit/boardPair.ts: a chat with working windows beside it on the Board): off in
 *  every command and mode. HUB_BOARD_PAIR=1 turns it on for one build or dev server (pictures, a trial). Tests turn it on per
 *  suite (vi.stubGlobal). */
export function hubBoardPairFor(_command: 'serve' | 'build', _mode: string, env: Record<string, string | undefined> = process.env): boolean {
  return env.HUB_BOARD_PAIR === '1';
}

export function coreBarrelFor(hub: string, fixtures: boolean): string {
  return path.join(hub, fixtures ? 'src/core/index.fixtures.ts' : 'src/core/index.ts');
}
