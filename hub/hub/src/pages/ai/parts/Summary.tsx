// "Now using": shown only while a problem stands (view.tsx), with what is in use, how it is paid for, and the fix.
import { Band, Button, PlanSignIn, Skeleton, SpeedBars, Tag, useSearchParam, useStrings } from '@kit';
import { PlanScreen } from '../../board/links';
import { FREE, defaultVia, modelLabel } from '../logic';
import strings from '../strings.en.json';
import { useAi } from './ctx';
import s from './parts.module.css';


export function Summary() {
  const t = useStrings(strings);
  const { m, connect, goto, reload } = useAi();
  const [, setPick] = useSearchParam('pick');
  if (m.firstLoad) return <Skeleton variant="card" rows={3} />;
  const d = m.defaults;
  // Antigravity as the realm's default is said as Claude Code is: by its name and how it is paid for.
  const agy = !m.claude?.selected && m.antigravity?.selected === true;
  const via = d ? defaultVia({ ...d, ...(m.claude?.selected ? { helperBackend: 'claude_code' as const } : agy ? { helperBackend: 'antigravity' as const } : {}) }, m.models) : '';
  const p = m.problem;
  // The person's own plan cannot answer: what is missing is done right here (kit PlanSignIn), one press or the sign-in itself.
  const plan = p?.kind === 'claude' ? 'claude' as const : p?.kind === 'agy' ? 'antigravity' as const : null;
  const own = plan === 'claude' ? m.claude : m.antigravity;
  const canFree = (p?.kind === 'needs_key' || p?.kind === 'model_gone') && m.models.some((x) => x.spec === FREE) && d?.helper.effective !== FREE;
  return (
    <div className={s.summary}>
      <div>
        <div className={s.summaryName}>{d ? (m.claude?.selected ? t('now.claude') : agy ? t('now.agy') : modelLabel(m.models, d.helper.effective)) : t('now.unknown')}{d && !m.claude?.selected && !agy && <> <SpeedBars spec={d.helper.effective} onOwn={() => goto('default')} /></>}</div>
        {via && <Tag>{via}</Tag>}
      </div>
      {plan && (
        <PlanSignIn
          member={plan}
          target={m.target}
          realm={m.realm ?? 'global'}
          computer={m.computer?.name ?? ''}
          screen={PlanScreen}
          titled
          {...(own?.state === 'signed_in' ? { signedIn: 'off' as const } : {})}
          onReady={reload}
        />
      )}
      {p && !plan && (
        <Band
          tone="warn"
          size="page"
          actions={
            <>
              {p.kind === 'needs_key' && (
                <Button size="sm" variant="primary" onPress={() => connect(p.providerId ?? undefined)}>
                  {t('now.connect', { provider: p.provider })}
                </Button>
              )}
              {canFree && (
                <Button size="sm" variant="secondary" onPress={() => setPick('free')}>
                  {t('now.useFree')}
                </Button>
              )}
              {p.kind === 'model_gone' && (
                <Button size="sm" variant="primary" onPress={() => goto('default')}>
                  {t('now.choose')}
                </Button>
              )}
            </>
          }
        >
          {p.kind === 'needs_key' && t('now.needsKey', { provider: p.provider, model: p.model })}
          {p.kind === 'model_gone' && t('now.modelGone')}
          {p.kind === 'checker' && t('now.checker')}
        </Band>
      )}
    </div>
  );
}
