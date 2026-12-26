// edgeCodes.ts: the codes the proxy in front of a computer answers with in the computer's place. Read once, here, so every
// page can tell four things apart that all arrive as a 401, 403 or 5xx of the computer's address: the person's own sign-in
// (never one of these), the computer's access settings keeping the Hub out, a computer that is off or still starting, and
// a program behind the proxy that gives no answer.
//
// Contract:
//   - edgeCodeOf(header, text): the code, only when it is one of the list below. The X-Hoody-Error-Code header and the
//     body's `errorCode` name it; when both are there and disagree it is null (agent-backoff.ts agentErrorCode). A program's
//     own error answer has no such code and stays as it is.
//   - edgeSays(code): what it means. 'locked' and 'password' are the computer's own answer about the caller; every other
//     one says that the computer (or the program asked for) did not answer (reachability.ts).
import { agentErrorCode } from './agent-backoff';

export type EdgeSays = 'stopped' | 'paused' | 'starting' | 'settingUp' | 'rulesPending' | 'noAnswer' | 'slow' | 'password' | 'locked';

// Quoted: the terminal's list of codes is read from the string literals of the source (scripts/term/diagnostic-codes.ts).
const SAYS: Readonly<Record<string, EdgeSays>> = {
  'COMPUTER_STOPPED': 'stopped',
  'COMPUTER_PAUSED': 'paused',
  'COMPUTER_STARTING': 'starting',
  'COMPUTER_PROVISIONING': 'settingUp',
  'ACCESS_RULES_PENDING': 'rulesPending',
  'BACKEND_UNREACHABLE': 'noAnswer',
  'BACKEND_GATEWAY_ERROR': 'noAnswer',
  'BACKEND_TIMEOUT': 'slow',
  'AUTH_REQUIRED': 'password',
  'ACCESS_DENIED': 'locked',
  'ACCESS_DENIED_BY_RULE': 'locked',
};

export const EDGE_CODES: readonly string[] = Object.keys(SAYS);

/** What a code of the proxy means; null for any other code. */
export function edgeSays(code: string | null | undefined): EdgeSays | null {
  return typeof code === 'string' && Object.hasOwn(SAYS, code) ? SAYS[code] ?? null : null;
}

/** The proxy's code of one answer, or null when the proxy named none of its own (see the contract). */
export function edgeCodeOf(header: string | null | undefined, text: string | null | undefined): string | null {
  const code = agentErrorCode(header, text);
  return edgeSays(code) === null ? null : code;
}

/** The computer (or its program) gave no answer: the proxy answered in its place. */
export function edgeNoAnswer(code: string | null | undefined): boolean {
  const says = edgeSays(code);
  return says !== null && says !== 'password' && says !== 'locked';
}
