import type { ModelBrowserProps } from '@kit';
import type { ClaudeCode } from '../types';

type Accounts = NonNullable<ModelBrowserProps['accounts']>;

/** Presence, login and ability to start are different facts. Never offer Google on an unreadable report. */
export function membershipState(row: ClaudeCode | null | undefined): Accounts['claude'] {
  if (!row || row.state === 'unavailable' || row.state === 'unknown') return undefined;
  if (row.state === 'signed_out') return 'signedOut';
  if (row.state === 'sign_in_unknown' || row.state === 'check_failed') return 'unknown';
  return row.state === 'signed_in' && row.enabled && row.startable ? 'signedIn' : 'setup';
}
