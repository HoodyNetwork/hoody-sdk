// The two sends of the free server from Plans: the claim, and an invite code. The same sends, the same locks and the same minute
// between two claims as every other place of the Hub that sends them (core setupLocks, claimRetryMinute). An answer that was
// lost is held: nothing is sent again until the person stops tracking it. Nothing read proves either send (home/logic.ts
// retryProves, redeemProves).
import { api, claimRetryMinute, policyChanged, redeemRoute, retrySetupRoute, setupLocks, useChangesVersion, useLockedChange, type Ctx, type HubError } from '@core';
import { useCallback, useMemo, useState } from 'react';

const unsent = (code: string) => ({ kind: 'not_sent', notSent: true, code });
// The setup state, wherever it is read.
const READS = [(k: readonly unknown[]) => k.includes('setup-state')] as const;
const QUIET = ['BUSY', 'READ_BACK_FIRST', 'HELD_BY_OTHER', 'EMPTY_CODE'];

/** What the last press came to. `pending`: its answer was lost. `stopped`: an answer that worked, and says that this does not go
 *  on by itself. `moved`: the account's status changed meanwhile, which the card shows. */
export type SendSays = 'done' | 'pending' | 'wait' | 'stopped' | 'failed' | 'unsent' | 'moved' | null;

export interface Send<V> {
  press: (vars: V) => void;
  busy: boolean;
  isDisabled: boolean;
  says: SendSays;
  /** The answer, for its details. */
  last: { code?: string; status?: number } | undefined;
  /** Frees the held send shown, never a later one; undefined where another page sent it. */
  forget?: (() => void) | undefined;
  /** Which send that is: what its banner names as its attempt. */
  hold?: string | undefined;
}

function useSend<V, A>(id: string, send: (vars: V, ctx: Ctx) => Promise<A>, lock: { lock: string; lockKey: () => string }, stopped: (a: A | undefined) => boolean, reread: () => void): Send<V> {
  const locked = useLockedChange<V, A>((vars, _idem, ctx) => send(vars, ctx), READS, id, { ...lock, page: 'billing' });
  const [stops, setStops] = useState(false);
  const { run, last, state } = locked;
  const press = useCallback((vars: V) => {
    void run(vars).then((r) => {
      if (r.outcome === 'not_sent') return;
      setStops(r.outcome === 'done' && stopped(r.data));
      // A refusal can have changed the status it refused from too.
      reread();
    });
  }, [run, reread, stopped]);
  const changes = useChangesVersion();
  const held = useMemo(
    () => locked.held()[0],
    // changes: core's version, read so that the held send follows every move of the registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [changes, locked, locked.heldBy],
  );
  const says: SendSays = state === 'pending' ? 'pending' : stops ? 'stopped'
    : last?.outcome === 'done' ? 'done'
      : last?.outcome === 'failed' ? (policyChanged(last) ? 'moved' : 'failed')
        : last?.outcome === 'not_sent' ? (last.code === 'COOLDOWN' ? 'wait' : last.code && !QUIET.includes(last.code) ? 'unsent' : null) : null;
  return {
    press, busy: state === 'running', isDisabled: state === 'pending', says, last,
    forget: held ? () => { void locked.dismissOne(held.identity, { hold: held.hold }).then((freed) => { if (freed) reread(); }); } : undefined,
    hold: held?.hold,
  };
}

type ClaimAnswer = { data?: { blocked_reason?: unknown } };
// support_required is the current name, admin_recovery_required the one an older API still sends.
const needsSupport = (a: ClaimAnswer | undefined): boolean => a?.data?.blocked_reason === 'support_required' || a?.data?.blocked_reason === 'admin_recovery_required';
async function sendClaim(_: void, ctx: Ctx): Promise<ClaimAnswer> {
  const minute = claimRetryMinute();
  if (!minute) throw unsent('COOLDOWN');
  try {
    return await api(retrySetupRoute, { body: {}, ctx });
  } catch (e) {
    // A request that provably never went out gives its minute back.
    if ((e as HubError | null)?.notSent) minute.release();
    throw e;
  }
}

/** `reread`: reads the free server's status anew, after every answer. */
export const useClaim = (reread: () => void): Send<void> => useSend('setup.retry', sendClaim, setupLocks.retry, needsSupport, reread);

type CodeAnswer = { data?: { server?: unknown; claim_blocked_reason?: unknown } };
/** The reasons after which the card itself says what comes next. */
const TOLD = ['none', 'not_available', 'replacement_pending', 'already_claimed', 'hold_waiting', 'hold_review', 'invite_required', 'email_change_window', 'pool_empty', 'mailbox_already_used'];
const codeStops = (a: CodeAnswer | undefined): boolean => {
  const r = a?.data?.claim_blocked_reason;
  return !!a?.data && !a.data.server && typeof r === 'string' && !TOLD.includes(r) && !r.startsWith('check_');
};
async function sendCode(code: string, ctx: Ctx): Promise<CodeAnswer> {
  const clean = code.trim().toUpperCase();
  if (!clean) throw unsent('EMPTY_CODE');
  return api(redeemRoute, { query: { eligibility: 'full' }, body: { code: clean }, ctx });
}

/** An invite code. One at a time per account, whichever the code is. */
export const useInviteCode = (reread: () => void): Send<string> => useSend('invite.redeem', sendCode, setupLocks.redeem, codeStops, reread);

/** The code itself was refused; any other refusal is not about it. */
export const codeRefused = (send: Send<string>): boolean => send.says === 'failed' && [400, 404, 409, 422].includes(send.last?.status ?? 0);
