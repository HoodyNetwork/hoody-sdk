// loginCause.ts: why a computer's agent could not tell which realms its Hoody login may use (503 restriction_unknown). The agent
// names it in the answer's `details.cause`, one of two fixed words:
//   login_refused          Hoody refused the agent's login: only a new sign-in helps.
//   platform_unavailable   Hoody could not be asked, or not yet: trying again helps, a sign-in does not.
// An older agent names none, and any other word reads as none: then nobody knows which of the two it is.
//
// Contract: loginCauseOf(e) reads a rejection as the transport made it (`details.cause`) or one that core rebuilt without its
// details (`loginCause`: api.ts pending answers, source.ts SourceError, errors.ts ErrorInfo). Never another code's cause.

export type LoginCause = 'login_refused' | 'platform_unavailable';

const CAUSES: readonly unknown[] = ['login_refused', 'platform_unavailable'];

export function loginCauseOf(e: unknown): LoginCause | null {
  const x = e as { code?: unknown; loginCause?: unknown; details?: { cause?: unknown } | null } | null | undefined;
  if (!x || typeof x !== 'object' || x.code !== 'restriction_unknown') return null;
  const said = x.loginCause ?? (x.details && typeof x.details === 'object' ? x.details.cause : undefined);
  return CAUSES.includes(said) ? (said as LoginCause) : null;
}
