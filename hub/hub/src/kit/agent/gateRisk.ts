import { clean, scrubSecrets } from './code';

/** The agent's risk classes that have words. `unknown` is the agent having no class: it shows no chip. Any other
 *  text is shown as the agent wrote it. */
const RISK = { read: 'am.risk.read', write: 'am.risk.write', destructive: 'am.risk.destructive', high: 'am.risk.high', credential_access: 'am.risk.credential_access' } as const;
const riskKey = (risk: string): (typeof RISK)[keyof typeof RISK] | null => (Object.hasOwn(RISK, risk) ? RISK[risk as keyof typeof RISK] : null);

export function gateRisk(risk: string, t: (key: (typeof RISK)[keyof typeof RISK]) => string): string {
  if (risk === 'unknown') return '';
  const key = riskKey(risk);
  return key ? t(key) : clean(scrubSecrets(risk), 60).text;
}
