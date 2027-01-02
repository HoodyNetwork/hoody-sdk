// The pages of a connected chat app's window. First the two lists, its chats and its people; then its settings, every setting on
// exactly one page. A page of settings shows the few that most people need at the top, in this order, and the rest under "More" on
// the same page, in the registry's order.
import type { ChannelKind } from './data';
import { reportedRows, settingRows, type SettingGroup, type SettingRow, type SettingsView } from './chatSettings';

export type SettingPlace = 'who' | 'approvals' | 'updates' | 'answers' | 'limits';
export type AppPlace = 'chats' | 'people' | SettingPlace;
export const SETTING_PLACES: readonly SettingPlace[] = ['who', 'approvals', 'updates', 'answers', 'limits'];
export const APP_PLACES: readonly AppPlace[] = ['chats', 'people', ...SETTING_PLACES];

const PLACE_OF: Record<SettingGroup, SettingPlace> = { Access: 'who', Gates: 'approvals', Updates: 'updates', Format: 'answers', Commands: 'answers', Limits: 'limits', Advanced: 'limits' };

const TOP: Record<SettingPlace, readonly string[]> = {
  who: ['dm_policy', 'group_mode', 'mention_only'],
  approvals: ['gate_deciders', 'decide_in_groups'],
  updates: ['home_chat', 'push_events'],
  answers: ['max_parts', 'part_chars', 'reply_style', 'lang'],
  limits: ['rate_user_per_hour', 'rate_user_per_day'],
};

/** The settings of one page that its agent has (`view`): those in sight and those under "More". The on/off switch is no row here: it stands in the window's head. */
export function placeRows(place: SettingPlace, kind: ChannelKind, view: SettingsView): { top: SettingRow[]; more: SettingRow[] } {
  const all = reportedRows(settingRows('channel', kind), view).filter((r) => r.place !== 'act' && PLACE_OF[r.group] === place);
  return {
    top: TOP[place].flatMap((n) => all.filter((r) => r.name === n)),
    more: all.filter((r) => !TOP[place].includes(r.name)),
  };
}

/** The page a setting stands on. */
export const placeOf = (r: Pick<SettingRow, 'group'>): SettingPlace => PLACE_OF[r.group];
