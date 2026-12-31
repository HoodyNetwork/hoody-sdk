// What the account's own reads say should be looked at, the most urgent first. No drawing here: Review.tsx words it.
import type { AccessKey, SharedWith } from './access';
import type { Profile, Session, TwoFactor } from './data';

const DAY = 86_400_000;
/** A device not seen for this long is worth a look. */
export const IDLE_DAYS = 30;
/** So few backup codes are left that new ones are due. */
export const FEW_CODES = 2;

export type Finding =
  | { kind: 'signOut' }
  | { kind: 'twoStep'; unfinished: boolean; password: boolean }
  | { kind: 'email'; pendingTo: string | null }
  | { kind: 'codes'; left: number }
  | { kind: 'open'; key: AccessKey }
  | { kind: 'idle'; count: number; more: boolean }
  | { kind: 'ends'; key: AccessKey }
  | { kind: 'shareEnds'; share: SharedWith }
  | { kind: 'gate' };

export interface Reads {
  /** A device was signed out and nobody knows yet whether it went through. */
  signOutOpen?: boolean;
  twoStep?: TwoFactor | null;
  profile?: Profile | null;
  sessions?: { sessions: readonly Session[]; hasMore: boolean } | null;
  keys?: readonly AccessKey[] | null;
  shared?: readonly SharedWith[] | null;
}

export function findingsOf({ signOutOpen, twoStep, profile, sessions, keys, shared }: Reads, now: number): Finding[] {
  const out: Finding[] = [];
  // First: that device may still be signed in.
  if (signOutOpen) out.push({ kind: 'signOut' });
  if (twoStep && !twoStep.enabled) out.push({ kind: 'twoStep', unfinished: twoStep.setupUnfinished, password: profile?.hasPassword !== false });
  // A change of address nobody here asked for is seen here at once; it is cancelled in Profile.
  if (profile?.pendingEmail) out.push({ kind: 'email', pendingTo: profile.pendingEmail });
  if (profile && profile.emailVerified !== true) out.push({ kind: 'email', pendingTo: null });
  if (twoStep?.enabled && twoStep.codesLeft !== null && twoStep.codesLeft <= FEW_CODES) out.push({ kind: 'codes', left: twoStep.codesLeft });
  // Full rights, from any address, for ever. The Agent's own keys are made that way by Hoody and are not named.
  for (const key of keys ?? []) if (key.state === 'active' && key.reach === 'full' && !key.agent && !key.limited && !key.endsAt) out.push({ kind: 'open', key });
  const idle = (sessions?.sessions ?? []).filter((s) => {
    const seen = Date.parse(s.lastSeenAt ?? '');
    return s.active && !s.current && Number.isFinite(seen) && now - seen > IDLE_DAYS * DAY;
  }).length;
  if (idle > 0) out.push({ kind: 'idle', count: idle, more: sessions?.hasMore === true });
  // Keys and shared links alike, the one that ends first before the others.
  const ends = [
    ...(keys ?? []).filter((key) => key.state === 'active' && key.endsSoon).map((key) => ({ at: key.endsAt ?? '', found: { kind: 'ends', key } as const })),
    ...(shared ?? []).filter((share) => !share.paused && share.endsSoon).map((share) => ({ at: share.endsAt ?? '', found: { kind: 'shareEnds', share } as const })),
  ];
  for (const e of ends.sort((a, b) => Date.parse(a.at) - Date.parse(b.at))) out.push(e.found);
  if (twoStep?.enabled && !twoStep.gate) out.push({ kind: 'gate' });
  return out;
}
