// Where each of "Start something" leads and the sign of its page: the card (web and terminal) and Home's two zones read it here.
import type { PixelSignName } from '@kit';
// Not the two pages' own links.ts: those bring the Board's model and all of Scripts' logic, which Home would wait for.
import { boardLinks as board, scriptLinks as scripts } from '@kit/path/pages.pure';
import { links as ai } from '../../ai/links';
import { links as bots } from '../../bots/links';
import { links as computers } from '../../computers/links';
import { links as keys } from '../../keys/links';
import { links as schedules } from '../../schedules/links';
import { links as vault } from '../../vault/links';
import type { TileId } from '../logic';
import { usePageTarget } from './usePageTarget';

/** Each one shows its page's own sign, the one the sidebar has. */
export const TILE_SIGN: Record<TileId, PixelSignName> = {
  bot: 'bot',
  board: 'board',
  script: 'terminal',
  schedule: 'clock',
  keys: 'key',
  vault: 'lock',
  ai: 'ai',
  computer: 'computer',
};

export type TileTargets = Partial<Record<TileId, { href: string; asPage: boolean }>>;

/** One link read per page in a fixed order. A page this load does not serve has no entry. `on`: the computer New Bot opens with. */
export function useTargets(on?: string): TileTargets {
  const all = {
    bot: usePageTarget('bots', bots.newBot(on)),
    board: usePageTarget('board', board.board),
    script: usePageTarget('scripts', scripts.new),
    schedule: usePageTarget('schedules', schedules.create),
    keys: usePageTarget('keys', keys.list),
    vault: usePageTarget('vault', vault.list),
    ai: usePageTarget('ai', ai.connect()),
    computer: usePageTarget('computers', computers.create),
  };
  const out: TileTargets = {};
  for (const [id, target] of Object.entries(all) as [TileId, (typeof all)[TileId]][]) if (target) out[id] = target;
  return out;
}
