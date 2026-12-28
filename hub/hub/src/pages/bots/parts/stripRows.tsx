// The Bots as pictures while the list is folded away (kit PaneStrip): the list's own groups and order.
import type { PaneStripRow } from '@kit';
import type { BotRow } from '../data';
import { needsYou } from '../logic';
import { BotMark } from './BotMark';
import { priorityGroup } from './Team';

const GROUPS = ['requests', 'active', 'others', 'helpers'] as const;

/** One picture for each Bot. Helpers are left out, as in the list, but for the one that is open. */
export function stripRows(rows: readonly BotRow[], selected: string | undefined, stateOf: (r: BotRow) => string): PaneStripRow[][] {
  return GROUPS.map((id) => rows.filter((r) => priorityGroup(r) === id && (id !== 'helpers' || r.key === selected)).map((r) => {
    const needs = needsYou(r);
    return {
      key: r.key,
      name: r.name,
      state: stateOf(r),
      mark: <BotMark name={r.name} size="rail" />,
      ...(needs ? { sign: 'needs' as const } : r.status === 'working' ? { sign: 'works' as const } : {}),
      off: r.locked,
    };
  }));
}
