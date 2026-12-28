// Which computers a Bot can use a file of. The others stay in the list of computers, greyed, with the reason in one line. Asked with what
// is known at that moment: as the list is drawn, as a file is taken, and before it is sent. Pure.
import type { FilesComputer } from '../../files/links';

/** Why a Bot cannot use a computer, or null: it lies outside the Bot's realm (a Global Bot has the whole account), nobody knows whether it
 *  lies in it (the list did not say its realms), or the Bot has a list of allowed computers and it is not on it. `own`: the Bot's own
 *  computer, which is in its realm; the list goes for it too. */
export function outOfReach(c: Pick<FilesComputer, 'id' | 'realm_ids'>, bot: { realm: string; allowed: readonly string[] | null; own: string }): 'realm' | 'unknown' | 'list' | null {
  if (c.id !== bot.own && bot.realm !== 'global') {
    if (c.realm_ids === undefined) return 'unknown';
    if (!c.realm_ids.includes(bot.realm)) return 'realm';
  }
  return bot.allowed !== null && !bot.allowed.includes(c.id) ? 'list' : null;
}
