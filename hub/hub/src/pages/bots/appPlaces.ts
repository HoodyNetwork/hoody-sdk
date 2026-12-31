// Where each setting of a connected chat app stands in its window: every setting on exactly one page. A page shows the few that most
// people need at the top, in this order, and the rest under "More" on the same page, in the registry's order.
import type { ChannelKind } from './data';
import { settingRows, type SettingGroup, type SettingRow } from './chatSettings';

export type AppPlace = 'who' | 'approvals' | 'updates' | 'answers' | 'limits';
export const APP_PLACES: readonly AppPlace[] = ['who', 'approvals', 'updates', 'answers', 'limits'];

const PLACE_OF: Record<SettingGroup, AppPlace> = { Access: 'who', Gates: 'approvals', Updates: 'updates', Format: 'answers', Commands: 'answers', Limits: 'limits', Advanced: 'limits' };

const TOP: Record<AppPlace, readonly string[]> = {
  who: ['dm_policy', 'group_mode', 'mention_only'],
  approvals: ['gate_deciders', 'decide_in_groups'],
  updates: ['home_chat', 'push_events'],
  answers: ['max_parts', 'part_chars', 'reply_style', 'lang'],
  limits: ['rate_user_per_hour', 'rate_user_per_day'],
};

/** The settings of one page: those in sight and those under "More". The on/off switch is no row here: it stands in the window's head. */
export function placeRows(place: AppPlace, kind: ChannelKind): { top: SettingRow[]; more: SettingRow[] } {
  const all = settingRows('channel', kind).filter((r) => r.place !== 'act' && PLACE_OF[r.group] === place);
  return {
    top: TOP[place].flatMap((n) => all.filter((r) => r.name === n)),
    more: all.filter((r) => !TOP[place].includes(r.name)),
  };
}

/** The page a setting stands on. */
export const placeOf = (r: Pick<SettingRow, 'group'>): AppPlace => PLACE_OF[r.group];
