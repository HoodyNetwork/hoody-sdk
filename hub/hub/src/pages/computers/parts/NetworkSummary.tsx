// Network tab, "At a glance": the tab's summary plate (kit FeaturePlate), three facts read from the same queries the
// sections below show (one query key each, so no second fetch): whether internet access is blocked, where traffic leaves
// from, and how many firewall rules there are. Anything not read whole says "Can't tell", never a guess: a failed or
// partial rules read gives no count and no access state. A computer made without the Hoody Kit has no program that
// reports its exit: that fact is left out.
import { FeaturePlate, Meter, useStrings, type PlateStat } from '@kit';
import { useEffect } from 'react';
import { useFirewall, useNetworkSetting } from '../firewall.data';
import type { Computer } from '../types';
import { useExitGlance, type ExitGlance } from './ExitIp';
import { accessPill } from './Firewall';
import fwStrings from './Firewall.strings.en.json';
import { shownAccess } from './NetworkSetting.logic';
import { noInternetState } from './NoInternet.logic';
import strings from './Network.strings.en.json';

export function NetworkSummary({ c, onSettled }: { c: Computer; onSettled?: (id: string) => void }) {
  const t = useStrings(strings);
  const tf = useStrings(fwStrings);
  const q = useFirewall(c.id, !!c.id);
  const exit = useExitGlance(c);
  // The computer's network setting can block what every rule allows: then access is Blocked, as the section below says.
  const { setting } = useNetworkSetting(c.id);
  const reading = q.isPending || exit?.kind === 'reading' || setting === 'reading';
  useEffect(() => {
    if (!reading) onSettled?.(c.id);
  }, [c.id, reading, onSettled]);
  const l = q.isError ? undefined : q.data;
  const whole = !!l && l.unreadable === 0;
  const state = q.isPending ? 'reading' : shownAccess(noInternetState(l), setting);
  const access = state === 'reading' ? t('glance.reading') : state === 'unknown' && !l ? t('glance.cantTell') : tf(accessPill(state).key);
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
  const accessDot = state === 'off' ? 'ok' : state === 'on' ? 'danger' : state === 'partial' ? 'warn' : undefined;
  const items: PlateStat[] = [
    { id: 'access', label: t('glance.access'), value: access, ...(accessDot ? { dot: accessDot } : {}) },
    ...(exit ? [{ id: 'exit', label: t('glance.exit'), value: exitWords(exit, c.name, t) }] : []),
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
