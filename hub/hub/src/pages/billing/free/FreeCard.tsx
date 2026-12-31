// Free on Plans, for who has no free server yet: what comes next with the one press for it, what Free is, and where it is
// offered. Over the paid plans; low where Free is closed to the account, so that the plans lead there. Who holds a free server
// reads in one line over the plans that it stays (lineup/ServersPage.tsx).
//   const free = useFreePart(banned);
//   <FreeCard free={free} />
import { Band, Button, Link, OutcomeBanner, PixelSign, Skeleton, TextButton, formatDateTime, usePageLink, useStrings } from '@kit';
import { Surface } from '@kit/look';
import { useClaimCheck, useFreeCountries, type SetupState } from '@core';
import { links as computers } from '../../computers/links';
import { priceShort } from '../logic';
import { FreeArt } from './FreeArt';
import { FreeFacts } from './FreeFacts';
import { ContactSupport } from './ContactSupport';
import { useCountries } from './Countries';
import { CheckStep, ClaimStep, CodeStep } from './NextSteps';
import { WaitStar } from './WaitStar';
import { useClaim, type Send } from './claim';
import { asksAgain, type FreeView } from './free.pure';
import { freeDetail, type FreePart } from './part';
import strings from './strings.en.json';
import s from './free.module.css';

export function FreeCard({ free }: { free: FreePart }) {
  const t = useStrings(strings);
  const { view, refresh } = free;
  const claim = useClaim(refresh);
  if (view === null || view === 'have') return claim.says === 'done' && view === 'have' ? <Claimed /> : null;
  if (view === 'reading') return <Surface label={t('loading')}><div className={s.reading} aria-busy="true"><Skeleton variant="detail" rows={3} /></div></Surface>;
  if (view === 'unread') return <Band tone="warn" actions={<TextButton onPress={refresh}>{t('again')}</TextButton>}>{t('unread')}</Band>;
  if (view === 'not') return <NotOffered country={free.country} />;
  return <Offered view={view} state={free.state} claim={claim} refresh={refresh} />;
}

function Claimed() {
  const t = useStrings(strings);
  const page = usePageLink('computers');
  return <OutcomeBanner kind="done" title={t('claim.done')} body={null} actions={page?.kind === 'hub' ? <Link href={computers.list}>{t('claim.computers')}</Link> : undefined} />;
}

/** Said beside the state's own words: the team's reason, or when a hold ends. Written by people: shown as plain text. */
function detailOf(t: ReturnType<typeof useStrings<typeof strings>>, state: SetupState | null): string | null {
  const detail = freeDetail(state);
  if (!detail) return null;
  return 'reason' in detail ? t('invite.reason', detail) : 'said' in detail ? detail.said : t('held.until', { time: formatDateTime(detail.until) });
}

function Offered({ view, state, claim, refresh }: { view: Exclude<FreeView, 'have' | 'not'>; state: SetupState | null; claim: Send<void>; refresh: () => void }) {
  const t = useStrings(strings);
  const places = useCountries();
  const coming = useFreeCountries().pending;
  const onPhone = useClaimCheck().phone === true || state?.kind === 'checkPhone';
  const denied = state?.kind === 'review' && state.denied === true;
  const title = t(denied ? 'denied.title' : view === 'check' && onPhone ? 'check.phone' : `${view}.title`);
  const detail = detailOf(t, state);
  return (
    <Surface label={title}>
      <div className={s.free} data-view={view}>
        <div className={s.picture}><FreeArt ready={view === 'ready'} /></div>
        <div className={s.message}>
          <h2>{title}</h2>
          <p>{t(denied ? 'denied.body' : view === 'check' && onPhone ? 'check.phone.body' : `${view}.body`)}{view === 'list' && <> <span className={s.whole}>{t('list.close')}</span></>}</p>
          {detail && <p className={s.told}>{detail}</p>}
          {view === 'list' && <p className={s.limit}>{t('list.limit')}</p>}
          {view === 'ready' && <ClaimStep claim={claim} />}
          {view === 'invite' && <CodeStep failed={state?.signupCodeFailed === true} refresh={refresh} />}
          {view === 'check' && <CheckStep phone={onPhone} refresh={refresh} />}
          <WaitStar />
          {asksAgain(view) && <div className={`${s.do} ${s.steps}`}><Button variant="secondary" onPress={refresh}>{t('again')}</Button>{view === 'review' && <ContactSupport subject={t('not.otherSubject')} />}</div>}
          {(view === 'checkRefused' || view === 'mailbox') && <div className={s.do}><ContactSupport subject={t('not.otherSubject')} /></div>}
        </div>
        <div className={s.line} data-coming={coming ? '' : undefined}>{places?.line}</div>
        <div className={s.offer}>
          <p className={s.price}><b>{priceShort(0)}</b> {t('month')} <span>{t('noCard')}</span></p>
          <FreeFacts />
        </div>
        {places?.list && <div className={s.list}>{places.list}</div>}
      </div>
    </Surface>
  );
}

function NotOffered({ country }: { country: boolean }) {
  const t = useStrings(strings);
  const places = useCountries({ bare: true });
  const coming = useFreeCountries().pending;
  // The country is the reason only where the answer says so (an older API never does), and it is never named.
  const title = t(country ? 'not.title' : 'not.other');
  return (
    <Surface label={title}>
      <div className={s.not}>
        <h2><PixelSign name="web" size={24} />{title}</h2>
        {/* The list can be late: the rest does not wait for it, and its line has its place. */}
        {coming ? <p className={s.late} aria-busy="true">{'\u00a0'}</p> : places?.line}
        {places?.list}
        <p>{t(places || coming ? 'not.living' : 'not.wrong')} <ContactSupport subject={t(country ? 'not.subject' : 'not.otherSubject')} /></p>
      </div>
    </Surface>
  );
}
