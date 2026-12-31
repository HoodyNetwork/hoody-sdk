// What was set in Keep a program running and is sent from Run a program too, so Run names it. Only what is really sent: a
// single run takes a name, an account, a restart rule, a folder (in sight in Run) and variables, nothing else.
import type { Add } from '../sandbox/useAdd';
import { EMPTY_ADD } from '../sandbox/addform';
import { envRows } from '../sandbox/advanced';

export type Also = 'name' | 'user' | 'stops' | 'port' | 'ports' | 'vars' | 'note' | 'start' | 'logs' | 'limits';

export function setElsewhere({ typed, keep, adv, env, sandboxed }: Pick<Add, 'typed' | 'keep' | 'adv' | 'env' | 'sandboxed'>): [Also, Record<string, string>][] {
  const out: [Also, Record<string, string>][] = [];
  const name = typed.name.trim();
  if (name) out.push(['name', { name }]);
  if (typed.user.trim() !== EMPTY_ADD.user) out.push(['user', { user: typed.user.trim() }]);
  if (typed.policy !== (keep ? 'unexpected' : 'false')) out.push(['stops', {}]);
  if (keep && typed.ports === 'one') out.push(['port', { port: typed.port.trim() }]);
  if (keep && typed.ports === 'range') out.push(['ports', { from: typed.rangeStart.trim(), to: typed.rangeEnd.trim() }]);
  const n = envRows(env.map((r) => ({ name: r.key, value: r.value }))).length;
  if (n) out.push(['vars', { n: String(n) }]);
  if (!keep) return out;
  if (adv.description.trim()) out.push(['note', {}]);
  if (adv.startSecs.trim()) out.push(['start', {}]);
  if (!adv.logs || adv.logSizeMb.trim() || adv.logBackups.trim()) out.push(['logs', {}]);
  if (sandboxed) out.push(['limits', {}]);
  return out;
}
