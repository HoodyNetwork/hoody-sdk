// What xAI refuses on a Grok sign-in, as the agent names it beside a failed turn (`reason`, `error_reason`). Other providers use
// some of the same names, so a refusal is Grok's only where the provider is named with it. Everywhere the Hub keeps a failure as
// one code, it is then that code (GROK_PREFIX and the reason): the words and the ways on are the kit's (kit/pickers/grok.ts).
import { XAI } from './catalogue';

/** too_fast is not here: it is a plain limit, with the time to try again, as every other provider's. choice_unreadable is the computer's
 *  own: a sign-in and a key are both stored, which of them to use could not be read, and nothing was sent to xAI. */
export const GROK_REASONS = ['no_plan', 'free_used', 'used_up', 'no_credit', 'signed_out', 'other_computer', 'not_allowed', 'xai_down', 'choice_unreadable'] as const;
export type GrokReason = (typeof GROK_REASONS)[number];

const GROK_PREFIX = 'grok_';

/** The one code of a refusal by xAI; null for another provider, or a reason this Hub does not know (the caller keeps its own). */
export function grokCode(provider: unknown, reason: unknown): string | null {
  if (provider !== XAI) return null;
  if (reason === 'too_fast') return 'rate_limit';
  return GROK_REASONS.some((r) => r === reason) ? `${GROK_PREFIX}${String(reason)}` : null;
}

/** The reason such a code names; null for every other code. */
export const grokReasonOf = (code: unknown): GrokReason | null =>
  (typeof code === 'string' && code.startsWith(GROK_PREFIX) ? GROK_REASONS.find((r) => `${GROK_PREFIX}${r}` === code) ?? null : null);

/** How the stored Grok sign-in stands by its own read (GET /providers/xai/auth): the account in use has ended, or belongs to the
 *  computer this one was copied from. null: nothing is wrong, or the agent says nothing of it. */
export function grokSignInProblem(auth: Record<string, unknown>): 'signed_out' | 'other_computer' | null {
  const accounts = Array.isArray(auth.accounts) ? (auth.accounts as unknown[]).filter((a): a is Record<string, unknown> => !!a && typeof a === 'object') : [];
  const used = accounts.find((a) => a.active === true) ?? accounts[0];
  return used?.state === 'ended' ? 'signed_out' : used?.state === 'other_computer' ? 'other_computer' : null;
}
