// Network tab, "At a glance": the tab's summary plate (kit FeaturePlate), three facts read from the same queries the
// sections below show (one query key each, so no second fetch): whether internet access is blocked, where traffic leaves
// from, and how many firewall rules there are. Anything not read whole says "Can't tell", never a guess: a failed or
// partial rules read gives no count and no access state.
import { FeaturePlate, Meter, useStrings, type PlateStat } from '@kit';
import { useEffect } from 'react';
import { useFirewall } from '../firewall.data';
import type { Computer } from '../types';
import { useExitGlance, type ExitGlance } from './ExitIp';
import { accessPill } from './Firewall';
import fwStrings from './Firewall.strings.en.json';
import { noInternetState } from './NoInternet.logic';
import strings from './Network.strings.en.json';

export function NetworkSummary({ c, onSettled }: { c: Computer; onSettled?: (id: string) => void }) {
  const t = useStrings(strings);
  const tf = useStrings(fwStrings);
  const q = useFirewall(c.id, !!c.id);
  const exit = useExitGlance(c);
  useEffect(() => {
    if (!q.isPending && exit.kind !== 'reading') onSettled?.(c.id);
  }, [c.id, exit.kind, q.isPending, onSettled]);
  const l = q.isError ? undefined : q.data;
  const whole = !!l && l.unreadable === 0;
  const access = q.isPending ? t('glance.reading') : q.isError || !l ? t('glance.cantTell') : tf(accessPill(noInternetState(l)).key);
  // Rules used of the computer's limit (the API's rule_count / max_rules), with a Meter; the count alone when the limit is
  // not given. Only when every rule was read (a partial read counts nothing); then the API's count when it gives
  // one, else the rules read.
  const count = whole && l ? (l.count ?? l.ingress.length + l.egress.length) : null;
  const used = count !== null && l?.maxRules ? t('glance.fw.max', { count, max: l.maxRules }) : '';
  const rulesValue = q.isPending ? t('glance.reading') : count === null ? t('glance.cantTell') : l?.maxRules ? used : t('glance.fw.count', { count });
  const rulesDetail =
    !q.isPending && count !== null && l?.maxRules ? (
      <Meter value={(count / l.maxRules) * 100} label={t('glance.fw.meter', { count, max: l.maxRules })} />
    ) : undefined;
  const state = q.isPending || q.isError || !l ? null : noInternetState(l);
  const accessDot = state === 'off' ? 'ok' : state === 'on' ? 'danger' : state === 'partial' ? 'warn' : undefined;
  const items: PlateStat[] = [
    { id: 'access', label: t('glance.access'), value: access, ...(accessDot ? { dot: accessDot } : {}) },
    { id: 'exit', label: t('glance.exit'), value: exitWords(exit, c.name, t) },
    { id: 'fw', label: t('glance.fw'), value: rulesValue, ...(rulesDetail ? { detail: rulesDetail } : {}) },
  ];
  return <FeaturePlate id="net-glance" label={t('glance.title')} items={items} />;
}

type T = ReturnType<typeof useStrings<typeof strings>>;
function exitWords(e: ExitGlance, name: string, t: T): string {
  switch (e.kind) {
    case 'reading': return t('glance.reading');
    case 'stopped': return t('glance.exit.stopped', { name });
    case 'noAddress': return t('glance.exit.noAddress');
    case 'unknown': return t('glance.cantTell');
    case 'direct': return t('glance.exit.direct', { name });
    case 'via': return !e.label ? t('glance.exit.unnamed') : e.down ? t('glance.exit.down', { proxy: e.label }) : e.unsure ? t('glance.exit.unsure', { proxy: e.label }) : e.label;
  }
}
