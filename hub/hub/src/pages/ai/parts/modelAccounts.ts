import type { ModelChooserProps } from '@kit';
import type { ClaudeCode } from '../types';

type Accounts = NonNullable<ModelChooserProps['accounts']>;

/** A card where `membershipState` can say nothing: still being read, not read, or an agent without the plan (the card then leads to the
 *  key). It never goes away. `load`: the read both rows come from. */
export const noStateOf = (row: ClaudeCode | null | undefined, load: 'loading' | 'error' | 'ok'): NonNullable<Accounts['claude']> =>
  (load === 'loading' ? 'checking' : load === 'error' || row?.state === 'unknown' ? 'unknown' : 'unavailable');

/** Presence, login and ability to start are different facts. Never offer Google on an unreadable report. */
export function membershipState(row: ClaudeCode | null | undefined, claude = false): Accounts['claude'] {
  if (!row || row.state === 'unavailable' || row.state === 'unknown') return undefined;
  if (row.state === 'signed_out' || (claude && row.state === 'not_installed')) return 'signedOut';
  if (row.state === 'sign_in_unknown' || row.state === 'check_failed') return 'unknown';
  return row.state === 'signed_in' && row.enabled && row.startable ? 'signedIn' : 'setup';
}
