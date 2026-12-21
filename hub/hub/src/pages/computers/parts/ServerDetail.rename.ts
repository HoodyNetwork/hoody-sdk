import { savedServerName } from '@core';
import type { ServerFacts } from './ServerDetail.logic';

// Hand-written wire adapter until the SDK includes renameServer and the three display-name codes.
export const renameCodes = ['NAME_NOT_ALLOWED', 'SERVER_DISPLAY_NAME_INVALID', 'SERVER_DISPLAY_NAME_TAKEN',
  'SERVER_DISPLAY_NAME_STALE', 'RATE_LIMIT_EXCEEDED', 'WRITE_SLOWDOWN', 'SERVER_DELETION_IN_PROGRESS',
  'ACCOUNT_DELETION_IN_PROGRESS'] as const;

export interface Rename {
  serverId: string;
  rentalId: string;
  free: boolean;
  technical: string;
  realm: string;
  version: string;
  desired: string;
}

export const canonical = (text: string) => text.normalize('NFC').replace(/^ +| +$/g, '').replace(/ +/g, ' ');

export function renameInput(v: Rename) {
  return { params: { id: v.serverId }, body: { display_name: v.desired, expected_version: v.version } };
}

export function renamed(raw: unknown, v: Rename): boolean {
  const res = raw as { statusCode?: unknown; data?: Record<string, unknown>; error?: unknown } | null;
  const d = res?.data;
  return res?.statusCode === 200 && res.error === undefined && !!d && d.server_id === v.serverId &&
    typeof d.display_name_version === 'string' && /^[a-f0-9]{24}$/.test(d.display_name_version) &&
    // A successful normalized no-op returns the current revision. Only read-back needs a new one.
    !!canonical(v.desired) && savedServerName(d.display_name) === canonical(v.desired);
}

export function provesRename(f: ServerFacts | null, v: Rename): boolean {
  return !!f && !!f.version && !!f.displayName && f.serverId === v.serverId && f.rentalId === v.rentalId && f.free === v.free &&
    !!v.technical && f.name === v.technical && f.version !== v.version && f.displayName === canonical(v.desired);
}
