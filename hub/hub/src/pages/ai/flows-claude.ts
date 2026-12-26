// Claude Code: turn it on, and pick it as the helper's backend. Every state is read back; a lost answer is "not confirmed".
// The setup in an owned terminal (typing a fixed command, waiting for the frame, reading the sign-in link, typing the code) is
// core/plan/terminal.ts, which New Bot, the Bot's chat and the model lists use as well; its names stand here for this page.
import { plan } from '@core';
import { isStale, isUnknown, type Api } from './api';
import { AGY, delegatedOf, parseAcpAgents } from './acp';
import type { Outcome } from './types';

export type ToggleResult = { state: 'saved' | 'not_confirmed' | 'stale' } | { state: 'failed'; err: Outcome };

/** A delegated agent the Hub sets up: Claude Code or Antigravity. */
export type Delegated = plan.PlanMember;

/** Turns `agent` on or off in `realm` (Claude Code when not named), then reads it back. */
export async function setEnabled(api: Api, realm: string, enabled: boolean, agent: Delegated = 'claude'): Promise<ToggleResult> {
  const r = agent === AGY ? await api.acpAgyEnabled(realm, enabled) : await api.acpEnabled(realm, enabled);
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok && !isUnknown(r)) return { state: 'failed', err: r.err };
  return confirmEnabled(api, realm, enabled, agent);
}

/** Check again: one read, nothing sent. */
export async function confirmEnabled(api: Api, realm: string, enabled: boolean, agent: Delegated = 'claude'): Promise<ToggleResult> {
  const back = await api.acp(realm);
  if (isStale(back)) return { state: 'stale' };
  // GET /acp/agents, parsed (acp.ts): only a readable row of that agent with the asked state confirms.
  const parsed = back.ok ? parseAcpAgents(back.body) : null;
  const row = agent === AGY ? (parsed?.antigravity?.kind === 'row' ? parsed.antigravity.row : null) : parsed?.claude;
  return row && row.enabled === enabled ? { state: 'saved' } : { state: 'not_confirmed' };
}

export async function setBackend(api: Api, realm: string, agent: '' | Delegated): Promise<ToggleResult> {
  const r = await api.acpDefaultPut(realm, agent);
  if (isStale(r)) return { state: 'stale' };
  if (!r.ok && !isUnknown(r)) return { state: 'failed', err: r.err };
  return confirmBackend(api, realm, agent);
}

/** Check again: one read, nothing sent. */
export async function confirmBackend(api: Api, realm: string, agent: '' | Delegated): Promise<ToggleResult> {
  const back = await api.acpDefault(realm);
  if (isStale(back)) return { state: 'stale' };
  // GET /acp/default, parsed (acp.ts delegatedOf): 'claude', 'antigravity', or '' when Hoody's own agent is the default. A missing or unknown
  // value proves nothing: not confirmed, and its hold stays.
  const now = back.ok ? delegatedOf(back.body) : null;
  return now !== null && now === agent ? { state: 'saved' } : { state: 'not_confirmed' };
}

export type SetupStep = plan.SetupStep;
export type SetupResult = plan.SetupResult;
export type CreateCheck = plan.CreateCheck;
export type CodeResult = plan.CodeResult;
export const {
  ATTACH_MAX, ATTACH_MS, attachedCount, attachedOf, checkSetupCreate, closeSetup, CODE_MAX, CODE_MIN, createReceipt, ENTER_PAUSE_MS, readSignInLink, sendCode, setupDone, signInCodeOf,
  typeSetup, waitAttached,
} = plan;
