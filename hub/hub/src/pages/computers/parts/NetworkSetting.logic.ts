// What a computer's network setting (GET /computers/:id/network) says about its internet access. The setting stands apart
// from the firewall: one of the type `block` cuts off all outgoing traffic, whatever the rules allow. The other types send
// the traffic through a proxy, which blocks nothing by itself. The Hub reads the setting and never changes it.
import type { NoInternetState } from './NoInternet.logic';

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Rec) : null);

const TYPES: readonly unknown[] = ['socks5', 'http', 'https', 'block'];
const STATUSES: readonly unknown[] = ['configured', 'running', 'stopped', 'error'];

export interface NetworkSetting {
  computer: string;
  /** The setting is on and cuts off all outgoing traffic. */
  blocks: boolean;
}

/** What is known of the setting: it blocks, it does not (`open`), its first read is on its way, or the last read failed. */
export type SettingRead = 'blocks' | 'open' | 'reading' | 'unread';

/** The internet access to show: a setting that blocks makes it blocked, whatever the rules say. "Partly blocked" would say that some
 *  traffic gets out. Rules that allow it say so only once the setting is known too. */
export function shownAccess(rules: NoInternetState, setting: SettingRead): NoInternetState | 'reading' {
  if (setting === 'blocks') return 'on';
  if (rules !== 'off' || setting === 'open') return rules;
  return setting === 'reading' ? 'reading' : 'unknown';
}

/** One answer for `computer`, or null when it doesn't tell: another computer's, a field that is not one the API names, or a `block`
 *  that is in error or reported as not running (traffic may get out or not). A `block` that is not stopped blocks: a setting
 *  works at once when it is saved, so `configured` counts as on. */
export function networkSettingOf(raw: unknown, computer: string): NetworkSetting | null {
  const d = rec(rec(raw)?.data);
  if (!d || (d.computer_id !== undefined && d.computer_id !== computer)) return null;
  if (d.configured === false) return { computer, blocks: false };
  if (d.configured !== undefined && d.configured !== true) return null;
  if (!TYPES.includes(d.type) || !STATUSES.includes(d.status)) return null;
  const remote = d.remote_status === undefined || d.remote_status === null ? {} : rec(d.remote_status);
  if (!remote || (remote.is_running !== undefined && typeof remote.is_running !== 'boolean')) return null;
  if (d.type !== 'block' || d.status === 'stopped') return { computer, blocks: false };
  return d.status === 'error' || remote.is_running === false ? null : { computer, blocks: true };
}

export interface NetworkSet {
  computer: string;
  set: boolean;
}

/** Whether `computer` has a network setting of any type, on or not; null when the answer doesn't say. */
export function networkSetOf(raw: unknown, computer: string): boolean | null {
  const d = rec(rec(raw)?.data);
  if (!d || (d.computer_id !== undefined && d.computer_id !== computer)) return null;
  if (typeof d.configured === 'boolean') return d.configured;
  return TYPES.includes(d.type) ? true : null;
}
