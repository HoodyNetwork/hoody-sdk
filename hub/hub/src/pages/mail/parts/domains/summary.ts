// What a custom domain still needs, said the same way on the list and on its own page. Pure: no React, no I/O.
// The order of the steps is the docs' own (api/mail/domains.mdx, "Set up a custom domain"): the TXT proof and both
// DKIM records first, then, once the domain is verified, every MX record (mail moves to Hoody last).
import { domainStepStates, type DnsRecord, type Domain, type DomainStepState } from '../../logic';

export type StepId = DnsRecord['step'];

/** The steps in the order a person adds their records. `send` holds any record kind this page does not know. */
export const STEP_ORDER: readonly StepId[] = ['prove', 'sign', 'receive', 'send'];

/** The steps a domain's page shows: the three the API names, and `send` only when the domain has such a record. */
export function stepsOf(d: Domain): readonly StepId[] {
  const hasSend = (d.records ?? []).some((r) => r.step === 'send');
  return STEP_ORDER.filter((s) => s !== 'send' || hasSend);
}

/** A failing domain whose proof the last check did not find (the proof lapse): its first step is to do again, even
 *  though the domain still routes. */
const proofLapsed = (d: Domain): boolean => {
  const proof = recordsOf(d, 'prove');
  return d.state === 'failing' && proof.length > 0 && proof.every((r) => r.ok === false);
};

/** Every step's state at once, by step: the API's own reading, with a lapsed proof back to do. */
export function stepStatesOf(d: Domain): Record<StepId, DomainStepState> {
  const st = domainStepStates(d);
  return proofLapsed(d) ? { ...st, prove: 'now' } : st;
}

/** Every shown step with its state, in order. */
export function stepRows(d: Domain): readonly { id: StepId; state: DomainStepState }[] {
  const st = stepStatesOf(d);
  return stepsOf(d).map((id) => ({ id, state: st[id] }));
}

/** The first step that is the person's to do, or null. */
export function firstToDo(d: Domain): StepId | null {
  return stepRows(d).find((s) => s.state === 'now')?.id ?? null;
}

/** What is left, as the list says it from a list row (a list row carries the check states, never the records):
 *  `nothing` (working), `proof`, `mail`, `sign`, `mailSign`, `finish` (every record found, the next check finishes it),
 *  `review` (Hoody's to do), `support` (paused by support), `retired` (lost), `unknown` (a check without a clear answer). */
export type Left = 'nothing' | 'proof' | 'mail' | 'sign' | 'mailSign' | 'finish' | 'review' | 'support' | 'retired' | 'unknown';

export function leftOf(d: Domain): Left | null {
  if (d.reduced) return null;
  switch (d.state) {
    case 'active':
      return 'nothing';
    case 'pending_proof':
      return 'proof';
    case 'review':
      return 'review';
    case 'suspended':
      return 'support';
    case 'lost':
      return 'retired';
    case 'verified':
    case 'failing': {
      const mx = d.mxState, dk = d.dkimState;
      if (mx === 'unknown' || mx === 'other' || dk === 'unknown' || dk === 'other' || mx === undefined || dk === undefined) return 'unknown';
      if (mx === 'ok' && dk === 'ok') return d.state === 'failing' ? 'proof' : 'finish';
      if (mx !== 'ok' && dk !== 'ok') return 'mailSign';
      return mx !== 'ok' ? 'mail' : 'sign';
    }
    default:
      return 'unknown';
  }
}

/** The person has something to add or fix: the list offers Finish setup on the row. */
export const needsSetup = (l: Left | null): boolean => l === 'proof' || l === 'mail' || l === 'sign' || l === 'mailSign' || l === 'finish';

/** One bar segment per step: done, to do (limited on a failing domain), or unknown (never drawn as done). */
export function segmentOf(state: DomainStepState, failing: boolean): 'done' | 'todo' | 'limited' | 'unknown' {
  if (state === 'done') return 'done';
  if (state === 'unknown') return 'unknown';
  return failing && state === 'now' ? 'limited' : 'todo';
}

/** The records of one step, in the order the API lists them. */
export const recordsOf = (d: Domain, step: StepId): readonly DnsRecord[] => (d.records ?? []).filter((r) => r.step === step);

/** How many addresses sit on a domain name exactly (an address under a subdomain of it counts for that subdomain). */
export function addressesOn(addresses: readonly { address: string }[], domain: string): number {
  const at = `@${domain.toLowerCase()}`;
  return addresses.filter((a) => a.address.toLowerCase().endsWith(at)).length;
}
