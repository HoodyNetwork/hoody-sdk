import { Meter, Row, Stack, formatDateTime, useStrings } from '@kit';
import chooserStrings from '@kit/pickers/ModelChooser.strings.en.json';
import type { AgyQuota } from '../acp';
import { PlanTiles } from '../crew/Kit';
import { connectsKey, tk } from '../logic';
import { membershipState, noStateOf } from '../parts/modelAccounts';
import { useAi } from '../parts/ctx';
import strings from '../strings.en.json';

/** Keep each reset beside its own bar. This measures what remains, so a high reading is neutral. */
export function QuotaWindows({ windows }: { windows: readonly AgyQuota[] }) {
  const t = useStrings(strings);
  return (
    <Stack>
      {windows.map((q, i) => {
        const when = formatDateTime(q.resetsAt);
        const line = q.window === 'weekly' ? t('agy.quotaWeekly', { pool: q.pool, pct: q.remainingPct, when }) : t('agy.quotaFiveHour', { pool: q.pool, pct: q.remainingPct, when });
        return (
          <Row key={i} wrap>
            <Meter value={q.remainingPct} size="sm" label={line} tone="neutral" />
            <span>{line}</span>
          </Row>
        );
      })}
    </Stack>
  );
}

/** A chat's Claude reading belongs to that chat. An OpenAI key says nothing about ChatGPT quota. */
export function PlanReadings() {
  const t = useStrings(strings);
  const tc = useStrings(chooserStrings);
  const { m, goto } = useAi();
  const windows = m.realm && m.loads.claude === 'ok' ? m.antigravity?.info?.quota : undefined;
  const status = (member: 'claude' | 'antigravity') => {
    if (!m.target) return t('cc.unknown');
    if (!m.realm) return t('def.chooseRealm');
    const row = m[member];
    const state = (m.loads.claude === 'ok' ? membershipState(row, member === 'claude') : undefined)
      ?? noStateOf(row, m.loads.claude);
    if (state === 'checking') return tc('mc.account.checking');
    if (state === 'unknown') return t('cc.unknown');
    if (state === 'unavailable') return t('agy.unavailable');
    if (state === 'signedIn') return tc('mc.account.ready');
    if (row?.state === 'signed_out') return t(member === 'claude' ? 'cc.signed_out' : 'agy.signed_out');
    return t('acc.setup');
  };
  const openai = m.loads.accounts === 'ok' ? m.accounts?.find((a) => a.id === 'openai' && !a.custom && a.ready) : undefined;
  const plans = [
    { section: 'claude', icon: 'claude', state: status('claude'), name: tc('mc.account.title.claude') },
    { section: 'antigravity', icon: 'google', state: status('antigravity'), name: tc('mc.account.title.antigravity') },
    { section: 'chatgpt', icon: 'openai', state: openai ? tk(connectsKey(openai)) : t('cc.unknown'), name: tc('mc.account.title.chatgpt') },
  ] as const;
  return (
    <PlanTiles
      label={t('sec.plans')}
      items={plans.map(({ section, icon, name, state }) => ({
        id: section,
        icon,
        name,
        state,
        // Only a plan that is signed in has a quota to know or not to know.
        about: state === tc('mc.account.ready') ? t('plan.noQuota') : '',
        quota: section === 'antigravity' ? windows : undefined,
        opens: t('plan.open', { name }),
        onPress: () => goto(section),
      }))}
    />
  );
}
