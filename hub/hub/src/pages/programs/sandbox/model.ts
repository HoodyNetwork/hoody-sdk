// What GET /programs/{id}/sandbox says, read honestly (the daemon's status read and
// openapi SandboxStatus). The status reports the STORED policy (configured), what the daemon would build from it at
// launch (rev, effective) and the inbound firewall read back (firewall, live). It never reports whether the running
// process is the sandboxed one, so nothing here says it is: the strongest chip is "Policy set".
import { isObj, missingParts, readBlock, type HostPart, type HostSupport, type SandboxBlock } from './block';

export type Firewall = 'ok' | 'degraded' | 'draining' | 'none';

export interface SandboxStatus {
  /** The stored block exactly as persisted; null when the program has none. */
  configured: SandboxBlock | null;
  /** The policy revision (12 hex) when the stored block resolves to an effective policy; null otherwise. */
  rev: string | null;
  /** The diagnostic argument vectors the daemon builds from the policy (null whenever rev is null). */
  effective: { bwrap: string[]; scope: string[] } | null;
  /** The inbound rules read back from the kernel. */
  live: { tablePresent: boolean; chain: string | null; rules: unknown[] };
  firewall: Firewall;
  /** Every reason firewall is degraded, verbatim. */
  problems: string[];
}

const strings = (v: unknown): string[] | null => (Array.isArray(v) && v.every((x) => typeof x === 'string') ? (v as string[]) : null);
const REV = /^[0-9a-f]{12}$/;

/** Parses the status answer. null when it is not the documented shape: a malformed answer is never read as
 *  "not sandboxed" or as "policy set" (the chip shows Checking). */
export function readStatus(w: unknown): SandboxStatus | null {
  if (!isObj(w) || w.success !== true) return null;
  // The daemon always sends `configured` (null for none): an answer without it is malformed (readBlock: undefined),
  // never "no policy" (a removal must not be proved by a garbled answer).
  const configured = readBlock(w.configured);
  if (configured === undefined) return null;
  const fw = w.firewall;
  if (fw !== 'ok' && fw !== 'degraded' && fw !== 'draining' && fw !== 'none') return null;
  const problems = strings(w.problems);
  if (!problems) return null;
  // Every problem but a running hint (below) goes with a degraded firewall. An answer that breaks that is not trusted
  // as clean; it is read as degraded (the problems still show).
  const firewall: Firewall = problems.every(isRunningHint) ? fw : 'degraded';
  // Every documented field is required (the daemon always sends them): a
  // missing one, or a live read-back of the wrong shape, is malformed, never a clean default.
  if (!('rev' in w) || !('effective' in w) || !isObj(w.live)) return null;
  if (typeof w.live.table_present !== 'boolean' || !Array.isArray(w.live.rules) || (w.live.chain !== null && typeof w.live.chain !== 'string')) return null;
  let rev: string | null = null;
  if (w.rev !== null) {
    if (typeof w.rev !== 'string' || !REV.test(w.rev)) return null;
    rev = w.rev;
  }
  let effective: SandboxStatus['effective'] = null;
  if (w.effective !== null) {
    if (!isObj(w.effective)) return null;
    // Both vectors are always sent with an effective policy (the daemon builds them together): missing or not a list
    // of strings is malformed, never an empty policy.
    const b = strings(w.effective.bwrap_argv);
    const s = strings(w.effective.scope_argv);
    if (!b || !s) return null;
    effective = { bwrap: b, scope: s };
  }
  // The daemon's own relation: a revision and an effective policy come together (both from one validated stored
  // block) or not at all. Either without the other, or a revision with no stored block, contradicts itself: malformed,
  // never "Policy set".
  if ((rev === null) !== (effective === null)) return null;
  if (rev !== null && configured === null) return null;
  const l = isObj(w.live) ? w.live : {};
  const live = {
    tablePresent: l.table_present === true,
    chain: typeof l.chain === 'string' ? l.chain : null,
    rules: Array.isArray(l.rules) ? l.rules : [],
  };
  return { configured, rev, effective, live, firewall, problems };
}

/** The UNCONFINED hold line (from the daemon's status read): an earlier definition of this program may still
 *  be running without its confinement. Shown on its own, prominently. */
export function isUnconfinedLine(p: string): boolean {
  return /\bUNCONFINED\b/.test(p);
}

/** A line saying what the sandbox of the RUNNING program no longer covers, because files changed after it started (a
 *  replaced hidden folder, a later mount). A restart fixes it; it says nothing about the saved policy or the firewall. */
export function isRunningHint(p: string): boolean {
  return /\bafter the program started\b/.test(p);
}

/** A line saying the live firewall table no longer matches the policy's committed fingerprint (missing, unreadable or
 *  changed outside the daemon): the sandbox on the computer drifted, and saving the policy again restores it. */
export function isDriftLine(p: string): boolean {
  return /\bcommitted fingerprint\b/.test(p);
}

export type Chip = 'none' | 'set' | 'setDisabled' | 'inactive' | 'draining' | 'cantStart' | 'problem' | 'checking';

export interface ChipInput {
  /** The status answer; null while not read, when the read failed or the answer was malformed. */
  status: SandboxStatus | null;
  /** The program is enabled (from the overview row). */
  enabled: boolean;
  /** The host's sandbox parts; null when /health was not read. */
  host: HostSupport | null;
}

/** The list chip. Precedence: Problem > Can't start > Old rules draining > Restricts nothing > Policy set > None,
 *  and Checking whenever there is no trustworthy answer. Degraded always wins. A host that was not checked does not
 *  lower "Policy set": a launch that lacks a part fails closed (the program does not run unconfined). */
export function chipOf({ status, enabled, host }: ChipInput): Chip {
  if (!status) return 'checking';
  if (status.firewall === 'degraded' || status.problems.length > 0) return 'problem';
  if (status.rev !== null && enabled) {
    const miss = missingParts(status.configured, host);
    if (miss && miss.length > 0) return 'cantStart';
  }
  if (status.firewall === 'draining') return 'draining';
  if (status.rev === null) return status.configured ? 'inactive' : 'none';
  return enabled ? 'set' : 'setDisabled';
}

export const CHIP_TONE: Readonly<Record<Chip, 'ok' | 'warn' | 'danger' | 'neutral'>> = {
  none: 'neutral',
  set: 'ok',
  setDisabled: 'neutral',
  inactive: 'warn',
  draining: 'warn',
  cantStart: 'danger',
  problem: 'danger',
  checking: 'neutral',
};

/** The missing parts the panel names (rev set and the host checked); [] otherwise. */
export function missingFor(status: SandboxStatus | null, host: HostSupport | null): HostPart[] {
  if (!status || status.rev === null) return [];
  return missingParts(status.configured, host) ?? [];
}
