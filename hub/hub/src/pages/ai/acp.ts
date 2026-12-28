// GET /acp/agents and GET /acp/default, parsed at the boundary by core's one parser (core/plan/read.ts), shared by Settings
// (claudeOf, agyOf, the setup watch, the enable read-back), New chat and the Bots page. This page's names for it, and the
// body its classifier is handed.
import { agent, plan } from '@core';

/** Antigravity's agent name in GET /acp/agents, PUT /acp/default and a chat's `delegated_agent`. */
export const { AGY, parseAcpAgents } = plan;
export type AcpClaude = plan.AcpClaude;
export type AcpRow = plan.AcpRow;
export type AcpAgy = plan.AcpAgy;
export type AcpAgents = plan.AcpAgents;

/** Antigravity's own member of the answer, as core reads it (core/agent/antigravity.ts: the one parser, the Bots page's too). */
export type AgyModel = agent.AgyModel;
export type AgyQuota = agent.AgyQuota;
export type AgyInfo = agent.AgyInfo;
export type AgyEffort = agent.AgyEffort;
export const AGY_EFFORTS = agent.AGY_EFFORTS;

/** The top-level `antigravity` member, parsed (core's one reading). */
export const agyInfoOf = agent.agyInfoOf;

/** The only body claudeOf is handed: rebuilt from the parsed value field by field (never the raw answer), so the
 *  classifier cannot read a row or field the parser did not. Its envelope is the success one the parser checked. */
export function acpWire(p: AcpAgents): { status: 'ok'; report: { agents: Record<string, unknown>[] } } {
  const c = p.claude;
  if (!c) return { status: 'ok', report: { agents: [] } };
  const row: Record<string, unknown> = { name: 'claude', installed: c.installed, enabled: c.enabled, startable: c.startable, logged_in: c.loggedIn, missing_launcher: c.missingLauncher, login_verified: c.loginVerified };
  if (c.installState !== '') row.install_state = c.installState;
  if (c.setupUser !== '') row.setup_user = c.setupUser;
  if (c.installHint !== '') row.install_hint = c.installHint;
  if (c.loginHint !== '') row.login_hint = c.loginHint;
  if (c.version !== '') row.version = c.version;
  if (c.tooOldFor.length > 0) row.min_version_for = c.tooOldFor;
  if (c.path !== '') row.cli_path = c.path;
  return { status: 'ok', report: { agents: [row] } };
}

/** GET /acp/default's {delegated_agent}, decoded by core's one decoder (core/agent/claude.ts delegatedOf, which the dock reads too). */
export const delegatedOf = agent.delegatedOf;
