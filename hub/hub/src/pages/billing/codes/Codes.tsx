// Wallet > Codes: the codes that work now and what each lowers, every code of this account with what became of it, and the
// field for a code one holds. A code only lowers the price of a server: it is never shown as money.
import { Button, ErrorState, Skeleton, useGo, useStrings, useWindowTitleDetail } from '@kit';
import { Area } from '@kit/look';
import { usePlanCodes, usePlans, plansChanged } from '../data';
import { links } from '../links';
import type { T } from '../parts/Bits';
import { CodeCheck } from '../parts/CodeField';
import type { PlanCode, RawPlan } from '../types';
import s from './codes.module.css';
import { became, sorted, useReadyWords } from './lowers';
import strings from './strings.en.json';

/** Mounted only for codes that work: the machines are read to say what they lower. */
function Ready({ codes, plans }: { codes: readonly PlanCode[]; plans: readonly RawPlan[] | undefined }) {
  const words = useReadyWords(plans);
  return <>{codes.map((c) => <span key={c.code} className={s.one}>{words(c.code)}</span>)}</>;
}

export function Codes({ t, banned }: { t: T; banned: boolean }) {
  const w = useStrings(strings);
  useWindowTitleDetail(w('title'));
  const read = usePlanCodes(true);
  const plans = usePlans();
  const go = useGo();
  const codes = sorted(read.data);
  const ready = banned ? [] : codes.filter((c) => c.state === 'usable');
  const works = ready.length > 0;
  return (
    <>
      <Area title={w('title')} className={s.first}>
        {read.isPending ? <Skeleton variant="text" rows={3} />
          : !read.data ? <ErrorState size="sm" title={w('failed')} error={read.error} onRetry={() => void read.refetch()} retrying={read.isFetching} />
            : (
              <div className={s.words}>
                <p className={s.sentence}>
                  {works ? <Ready codes={ready} plans={plans.data as readonly RawPlan[] | undefined} /> : w('none')}
                  <span className={s.then}>{w(works ? 'keeps' : 'noneWhy')}</span>
                </p>
                <Button variant={works ? 'primary' : 'secondary'} onPress={() => go(links.plans)}>{w('plans')}</Button>
              </div>
            )}
      </Area>
      {codes.length > 0 && (
        <Area sign="list" title={w('list')}>
          <ul className={s.list}>
            {codes.map((c) => (
              <li key={c.code} data-over={c.state === 'usable' ? undefined : ''}>
                <bdi className={s.code}>{c.code}</bdi>
                <span>{became(w, c)}</span>
              </li>
            ))}
          </ul>
        </Area>
      )}
      {!banned && (
        <Area sign="lens" title={t('code.title')}>
          <CodeCheck t={t} onUsable={plansChanged} usableWords={(code) => w('usable', { code })} />
        </Area>
      )}
    </>
  );
}
