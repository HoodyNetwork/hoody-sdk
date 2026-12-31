// One domain: its overview (status, holds, owner email check, renewal with Renew now and its settings, nameservers), its
// DNS records, where it points and its orders. Every value is the API's own; one the API has not got yet reads "Not
// available yet" ("After registration" while the domain is registering, "None" once it has ended), and a sentence that
// would need it is said without that part.
// The page opens by name, or by id (an ended row of the list): until the name is read the title shows the masked id.
import { type PixelSignName, AnatomySection, Band, Button, DetailPage, Facts, openOutside, HeldBand, PageLinkTo, Stack, SubSection, TextButton, formatDate, maskId, useContainerNarrow, useGo, usePageLink, useSearchParam, useStrings, type DetailTab } from '@kit';
import { computersPageOf, containersRoute, defineQuery, hostEnv, useComputersAll, useCore } from '@core';
import { useEffect, useState, type ReactNode } from 'react';
import { Area, Areas, LookPage, PageLead, Rows, ThingRow } from '@kit/look';
import { links as botLinks } from '../../bots/links';
import { links as computerLinks } from '../../computers/links';
import { links as mailLinks } from '../../mail/links';
import { links as supportLinks } from '../../support/links';
import { useDomain, useLimits, useTlds, useWrite } from '../data';
import { links } from '../links';
import { boundaryWake, cents, codeByRequest, graceNeedsSupport, pillOf, renewalTerms, renewalWindowClosed, tldFor, type Domain, type DomainStatus } from '../logic';
import strings from '../strings.en.json';
import { DomainPill, RefusalBand, dateOrNotYet, formatDay, heldFor, ofDomain, onOff, useStillConfirming, verifyBand, type T } from './common';
import { Dns } from './Dns';
import { DomainOrders } from './Orders';
import { renewalLine } from './Collection';
import s from './Domains.module.css';
import { closedNow, ofDomain as answersOf } from './answers';
import { PartsOfOne } from './Frame';
import { About } from './About';
import { Questions, concern } from './List';
import { Say } from './Say';
import { Way } from './Way';
import ans from './Board.module.css';
import one from './PointLine.module.css';
import { PointTab, pointShown } from './Point';
import { RenewalSection } from './Renewal';
import { NameserversSection } from './Nameservers';
import { OwnerSection, PrivacySection, useVerifyResend } from './Owner';
import { TransferTab, managedLockWords } from './Transfer';
import { moneyHere } from './money';

const isId = (v: string): boolean => /^[0-9a-f]{24}$/i.test(v);
/** How long a domain still publishing is read again (from when it was first seen publishing). */
const PUBLISH_POLL_CAP_MS = 10 * 60_000;
/** The list with the computers whose server's rental ended: the usual list leaves them out, and they are not gone. */
const withExpired = defineQuery(containersRoute, { input: () => ({ query: { page: 1, limit: 100, include_expired: true } }), select: computersPageOf, staleTime: 30_000 });
/** Hoody's DNS serves this active domain, and its read does not say the records are published yet. */
export const publishPending = (d: Pick<Domain, 'status' | 'nameservers' | 'dns'>): boolean =>
  d.status === 'active' && d.nameservers?.mode === 'hoody' && d.dns !== null && d.dns.publishStatus !== 'published';
/** Before the domain is read: a row with nothing to resend (the resend's hooks run in every render). */
const PLACEHOLDER: Domain = {
  id: '', name: '', tld: null, status: 'other', holds: [], mode: null, registrant: null, createdAt: null, registeredAt: null, expiresAt: null, transferLock: null,
  nameservers: null, verification: null, renewal: null, dns: null, point: null, pointKnown: false, mail: null, whoisPrivacy: null, transferOut: null,
};

/** Statuses after which the domain is no longer the account's: no renewal, no owner-email deadline. */
const ENDED: ReadonlySet<DomainStatus | 'other'> = new Set<DomainStatus | 'other'>(['failed', 'deleted', 'transferred_out']);
/** Statuses past renewing (besides the ended ones): redemption is restored through support, pending_delete is released. */
export const NO_RENEWAL: ReadonlySet<DomainStatus | 'other'> = new Set<DomainStatus | 'other'>(['redemption', 'pending_delete']);
/** Statuses with a band of their own over the tabs. */
const BANDED: ReadonlySet<DomainStatus | 'other'> = new Set<DomainStatus | 'other'>(['pending', 'expired', 'redemption', 'pending_delete', 'failed']);

/** Keep domain actions and readbacks attached to the selected registration. */
export function DomainScreen({ name }: { name: string }) {
  const t = useStrings(strings);
  const go = useGo();
  const [tab] = useSearchParam('tab');
  // While Hoody's DNS is still publishing this domain's records, the domain is read again every few seconds (at most
  // PUBLISH_POLL_CAP_MS from when it was first seen publishing), so DNS and Point say "published" once they are served.
  const [publishingSince, setPublishingSince] = useState<number | null>(null);
  const [pollOver, setPollOver] = useState(false);
  const q = useDomain(name, publishingSince !== null && !pollOver);
  const publishing = q.data ? publishPending(q.data) : false;
  useEffect(() => {
    if (!publishing) {
      setPublishingSince(null);
      setPollOver(false);
      return;
    }
    if (publishingSince === null) return void setPublishingSince(Date.now());
    const left = publishingSince + PUBLISH_POLL_CAP_MS - Date.now();
    if (left <= 0) return void setPollOver(true);
    const timer = setTimeout(() => setPollOver(true), left);
    return () => clearTimeout(timer);
  }, [publishing, publishingSince]);
  const limits = useLimits();
  const tlds = useTlds();
  const resend = useVerifyResend(q.data ?? PLACEHOLDER);
  // Renewing is open (switched on, or not said). This Hub sends the payment itself unless it is the live terminal, where
  // the band still says it can be renewed (the Renewal card hands the renewal to the web Hub) but draws no Renew now.
  const renewOpen = limits.data?.purchase !== false;
  const renewHere = renewOpen && moneyHere();
  // Until the name is read, a page opened by id shows the masked id (never the whole id in the title or the trail).
  const shown = q.data?.name ?? (isId(name) ? maskId(name) : name);
  // On the web page the title is the name, and the way to the list stands at the end of its line.
  const web = hostEnv().browserPage === true;
  const phone = useContainerNarrow(520);
  const crumbs = web ? undefined : [{ label: t('title'), href: '/domains' }, { label: shown, literal: true }];
  // A registration past its few minutes says it is taking longer than usual: one wake-up at that time (reading the domain
  // again), no clock.
  const late = useStillConfirming(q.data?.createdAt, q.data?.status === 'pending', () => void q.refetch());
  // The renewal window closes at its instant on the clock, before the hourly expiry run moves the status: one wake-up
  // then (within a day), so Renew now and its band go at that moment.
  const terms = q.data ? renewalTerms(q.data, tldFor(q.data.name, tlds.data)) : undefined;
  // The renewal sends of this tab (a held one may have gone through).
  const renewWrite = useWrite('renew');
  const [woken, setWoken] = useState(0);
  const closesAt = terms?.closesAt ?? null;
  const expiresAt = q.data?.expiresAt ? Date.parse(q.data.expiresAt) : Number.NaN;
  // Two boundaries on the clock: the expiry (nothing renews automatically past it: renewal settings and the automatic
  // renewal's facts go) and the window's close. The next one still ahead wakes the page and reads the domain again; a
  // boundary further than one timer may wait (BOUNDARY_WAKE_MAX_MS) is reached by plain wake-ups that only re-arm. Each
  // wake re-arms for what is next, so the expiry's wake leads on to the window's close.
  useEffect(() => {
    const wake = boundaryWake(Date.now(), [expiresAt, closesAt ?? Number.NaN]);
    if (!wake) return;
    const timer = setTimeout(() => {
      setWoken((n) => n + 1);
      if (wake.reaches) void q.refetch();
    }, wake.delay);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- q.refetch is stable; `woken` re-arms after each wake
  }, [expiresAt, closesAt, woken]);
  if (q.isPending) return <DetailPage header={{ title: shown, breadcrumbs: crumbs }} state={{ kind: 'loading' }} />;
  if (q.error?.code === 'DOMAIN_NOT_FOUND') {
    return <DetailPage header={{ title: shown, breadcrumbs: crumbs }} state={{ kind: 'notHere', title: t('domain.goneTitle'), body: t('domain.goneBody') }} />;
  }
  // A read that failed with nothing to show is the failure page; one that failed again over an earlier read keeps the page
  // (an open form keeps what was typed) and says so in a band.
  if (!q.data) return <DetailPage header={{ title: shown, breadcrumbs: crumbs }} state={{ kind: 'failed', error: q.error, onRetry: () => void q.refetch() }} />;
  const d = q.data;
  // In its grace period it can still be renewed here: the web's Overview offers that in the domain's way.
  const renewNow = web && d.status === 'expired' && renewHere && !graceNeedsSupport(d, terms) && !renewalWindowClosed(d, terms) && d.renewal?.renewing !== true && d.renewal?.movedAway !== true;
  const tabs: DetailTab[] = [
    { id: 'overview', label: t('tab.overview'), content: <Overview d={d} readAt={q.dataUpdatedAt} renewNow={renewNow} /> },
    { id: 'dns', label: t('tab.dns'), content: <Dns d={d} /> },
    { id: 'point', label: t('tab.point'), content: <PointTab d={d} readAt={q.dataUpdatedAt} /> },
    { id: 'orders', label: t('tab.orders'), content: <DomainOrders d={d} /> },
    {
      id: 'transfer', label: t('tab.transfer'),
      content: (
        <AnatomySection id="domains-transfer" title={[t('tab.transfer'), d.name].join(' · ')} headless state={{ kind: 'ready' }}>
          <TransferTab d={d} />
        </AnatomySection>
      ),
    },
  ];
  // What needs the person's attention, most urgent first: one band for the owner email (also when the email check is
  // what pauses the domain), one for the other pauses (the Overview lists each), one for the domain's state.
  const verify = verifyBand(t, d);
  const holds = verify ? d.holds.filter((h) => h.kind !== 'verification') : d.holds;
  const hold = holds[0];
  const holdText = hold ? (hold.since ? t(`hold.${hold.kind}`, { date: formatDate(hold.since) }) : t(`holdUndated.${hold.kind}`)) : null;
  // A payment dispute only restricts owner changes, and an owner-email pause is lifted by the email's link: neither needs support.
  const holdAsksSupport = hold !== undefined && hold.kind !== 'payment_dispute' && hold.kind !== 'verification';
  // No band, no banner: the tabs then follow the header straight away.
  const readAgainFailed = q.error !== null && q.error !== undefined;
  // The renewal window has closed (also while the status still reads active or expired): nothing renews it any more. A
  // restore out of redemption only where the API says one can be made for this domain.
  const closed = (d.status === 'active' || d.status === 'expired' || d.status === 'redemption') && renewalWindowClosed(d, terms);
  const restorable = d.renewal?.restoreAvailable === true;
  // Seen moved to another registrar: it renews here no more.
  const movedAway = d.renewal?.movedAway === true && !ENDED.has(d.status);
  // A paid renewal waiting to be confirmed (the API's own open renewal, or one sent from this tab that may have gone
  // through) goes before every closed-window word: it may still keep the domain, whatever the status says.
  // Only the API's own is "under way". One without an answer may never have arrived: Renew now stays (its drawer sends the
  // same renewal again, never a second one), and its own band says so, with Check again.
  const renewing = d.renewal?.renewing === true;
  const unanswered = heldFor(renewWrite as never, ofDomain(d.name));
  const renewalUnderway = renewing || unanswered.length > 0;
  // Past the window, that band is the word on it: the Renewal section's, or this page's own where that section does not show
  // (it stands on the Overview only, the tab opened by an address that names none or an unknown one; in redemption and
  // pending delete it stands nowhere).
  const unansweredClosed = (closed || d.status === 'pending_delete') && !movedAway && !renewing && unanswered.length > 0;
  const onOverview = !tabs.some((x) => x.id === tab && x.id !== 'overview');
  const renewInWay = renewNow && onOverview;
  const saidInSection = unansweredClosed && onOverview && !NO_RENEWAL.has(d.status);
  const resentLine = resend.sentTo !== null ? (resend.sentTo ? t('verify.resent', { email: resend.sentTo }) : t('verify.resentNoEmail')) : null;
  const expiredVerify = !verify && d.status === 'expired' && resend.can;
  const hasBand = readAgainFailed || holds.length > 0 || verify !== null || expiredVerify || ((BANDED.has(d.status) || closed) && !saidInSection && !renewInWay) || movedAway || resend.held.length > 0 || resentLine !== null || resend.refusal.shown !== null;
  const banner = hasBand ? (
      <>
        {readAgainFailed ? (
          <Band tone="warn" icon="warn" error={q.error} actions={<Button size="sm" icon="reload" busy={q.isFetching} onPress={() => void q.refetch()}>{t('tryAgain')}</Button>}>
            {t('domain.readAgainFailed')}
          </Band>
        ) : null}
        {holds.length > 1 ? (
          <Band tone="danger" icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>} /* noDetails: a state of the domain, not a failed request */>
            {t('hold.many')}
          </Band>
        ) : hold ? (
          <Band
            tone={hold.kind === 'payment_dispute' ? 'warn' : 'danger'}
            icon="warn"
            actions={holdAsksSupport ? <PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo> : undefined}
            /* noDetails: a state of the domain, not a failed request */
          >
            {holdText}
          </Band>
        ) : null}
        {verify ? (
          <Band
            tone={d.verification?.status === 'suspended' ? 'danger' : 'warn'}
            icon="mail"
            actions={
              <>
                {resend.can ? (
                  <TextButton busy={resend.send.running} isDisabled={resend.held.length > 0} disabledReason={t('verify.resendHeld')} onPress={() => void resend.press()}>
                    {t('verify.resend')}
                  </TextButton>
                ) : null}
                <PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>
              </>
            }
            /* noDetails: a state of the domain, not a failed request */
          >
            {verify}
          </Band>
        ) : expiredVerify ? (
          // In its grace period the owner email can still be confirmed (and sent again): it counts once it is renewed.
          <Band
            tone="warn"
            icon="mail"
            actions={
              <TextButton busy={resend.send.running} isDisabled={resend.held.length > 0} disabledReason={t('verify.resendHeld')} onPress={() => void resend.press()}>
                {t('verify.resend')}
              </TextButton>
            }
            /* noDetails: a state of the domain, not a failed request */
          >
            {/* Closed (and no renewal under way): nothing is renewed any more, so the words say nothing of renewing. */}
            {(closed || movedAway) && !renewalUnderway ? t('verify.band.closed') : t('verify.band.expired')}
          </Band>
        ) : null}
        {Array.from(resend.held).map((h) => (
          <HeldBand
            key={h.hold}
            text={t('held.verify')}
            readOnly={false}
            onCheck={() => resend.send.check(h)}
            onDismiss={() => resend.send.stop(h)}
            overlayId="domains-verify-held-stop"
            inFlight={resend.send.checking || resend.send.running}
            dismissOnly
            attempt={h.hold}
          />
        ))}
        {/* What Send again answered: its own band, dismissable, under the owner-email band, which keeps its warning
            and deadline. */}
        {resentLine !== null ? (
          <Band tone="ok" icon="mail" onDismiss={resend.clearSent} /* noDetails: what the send answered, not a failed request */>
            {resentLine}
          </Band>
        ) : null}
        <RefusalBand refused={resend.refusal.shown} onDismiss={resend.refusal.clear} />
        {d.status === 'pending' ? (
          <Band
            tone="neutral"
            icon="hourglass"
            actions={<Button size="sm" icon="reload" busy={q.isFetching} onPress={() => void q.refetch()}>{t('domain.checkStatus')}</Button>}
            /* noDetails: a state of the domain, not a failed request */
          >
            {t(late ? 'domain.pendingBandConfirming' : 'domain.pendingBand', { name: d.name })}
          </Band>
        ) : movedAway ? (
          // Seen moved to another registrar: nothing renews it here (no price, no Renew, no "renew by"), said once.
          <Band tone="neutral" icon="info" /* noDetails: a state of the domain, not a failed request */>{t('renew.movedAway')}</Band>
        ) : renewing && (d.status === 'expired' || closed) ? (
          // A renewal is already under way: no Renew now; its order shows on the Orders tab.
          <Band tone="neutral" icon="hourglass" actions={<PageLinkTo href={`${links.domain(d.name)}?tab=orders`}>{t('tab.orders')}</PageLinkTo>} /* noDetails: a state of the domain, not a failed request */>
            {t('renew.underwayBand', { name: d.name })}
          </Band>
        ) : saidInSection ? null : unansweredClosed ? (
          // No Renewal section shows here: the renewal without an answer is checked from this band.
          Array.from(unanswered).map((h) => (
            <HeldBand
              key={h.hold}
              text={t('held.renewClosed', { name: d.name })}
              readOnly={false}
              onCheck={() => renewWrite.check(h)}
              onDismiss={() => renewWrite.stop(h)}
              overlayId="domains-renew-closed-stop"
              inFlight={renewWrite.checking || renewWrite.running || renewWrite.sending.some((x) => ofDomain(d.name)(x.identity))}
              dismissBody={t('held.buyDismissBody')}
              attempt={h.hold}
            />
          ))
        ) : closed ? (
          // Closed: said plainly and kindly. Support only where a restore can really be made.
          restorable ? (
            <Band tone="danger" icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>} /* noDetails: a state of the domain, not a failed request */>
              {t('domain.redemptionBand')}
            </Band>
          ) : (
            <Band tone="warn" icon="warn" /* noDetails: a state of the domain, not a failed request */>{t('domain.closedBand', { name: d.name })}</Band>
          )
        ) : renewInWay ? null /* the head says the day, the way says "Expired" and has the button */ : d.status === 'expired' && renewOpen && !graceNeedsSupport(d, terms) ? (
          // Still in its grace period: Renew now opens the renewal on the Overview.
          <Band tone="warn" icon="warn" actions={renewHere ? <Button size="sm" icon="reload" onPress={() => go(`${links.domain(d.name)}?renewal=now`)}>{t('renew.expiredAction')}</Button> : undefined} /* noDetails: a state of the domain, not a failed request */>
            {d.expiresAt ? t('domain.expiredBandRenew', { name: d.name, date: formatDay(d.expiresAt) }) : t('domain.expiredBandRenewUndated', { name: d.name })}
          </Band>
        ) : d.status === 'expired' ? (
          <Band tone="warn" icon="warn" actions={<PageLinkTo href={supportLinks.newTicket}>{t('contactSupport')}</PageLinkTo>} /* noDetails: a state of the domain, not a failed request */>
            {d.expiresAt ? t('domain.expiredBand', { date: formatDay(d.expiresAt) }) : t('domain.expiredBandUndated')}
          </Band>
        ) : d.status === 'pending_delete' ? (
          <Band tone="warn" icon="warn" /* noDetails: a state of the domain, not a failed request */>{t('domain.pendingDeleteBand')}</Band>
        ) : d.status === 'failed' ? (
          <Band tone="warn" icon="warn" /* noDetails: a state of the domain, not a failed request */>{t('domain.failedBand')}</Band>
        ) : null}
      </>
  ) : undefined;
  if (web) {
    const issue = concern(t, d);
    const url = d.point && !ENDED.has(d.status) ? `https://www.${d.name}/` : undefined;
    const points = d.status === 'active' && d.pointKnown && !d.point && holds.length === 0 && d.nameservers?.mode !== 'custom' && tab !== 'point';
    return (
      <LookPage>
        <PageLead
          sign="web"
          title={d.name}
          why={renewalLine(t, d)}
          // The same head on every tab. The state stands once, in the way on Overview; only a domain that ended has no way
          // and says it here. What is wrong is said by the band on every tab.
          more={<>{!ENDED.has(d.status) ? null : issue ? <Say tone={issue.icon === 'hourglass' ? 'info' : issue.tone} word={issue.label} /> : <DomainPill d={d} />}{phone ? null : <Questions />}</>}
          action={url ? <Button icon="external" chip={false} onPress={() => { openOutside(url); }}>{t('adr.visitShort')}</Button>
            : points && !onOverview ? <Button variant="primary" icon="computer" chip={false} onPress={() => go(`${links.domain(d.name)}?tab=point`)}>{t('home.start')}</Button> : undefined}
        />
        {banner && <Stack gap={3}>{banner}</Stack>}
        <PartsOfOne label={d.name} tabs={tabs} className={ans.panel} />
        {phone ? <Questions /> : null}
      </LookPage>
    );
  }
  return (
    <DetailPage
      header={{
        title: <bdi className={s.domainTitle}>{d.name}</bdi>, appearance: 'display',
        breadcrumbs: crumbs, meta: <DomainPill d={d} />, subtitle: renewalLine(t, d),
      }}
      banner={banner}
      tabs={tabs}
      tabsShown={5}
      state={{ kind: 'ready' }}
    />
  );
}

/** What the name costs and until when it is paid, at a glance. Only while it is active and renews here: past the expiry, or
 *  moved away, an earlier price is not the one that applies (the renewal's own row says what does). */
function glance(t: T, d: Domain): ReactNode {
  const r = d.renewal;
  if (d.status !== 'active' || !d.expiresAt || Date.parse(d.expiresAt) <= Date.now() || r?.movedAway === true) return undefined;
  const price = r && r.chargeCents !== null ? cents(r.chargeCents) : null;
  return (
    <dl className={one.glance}>
      <div><dt>{t('one.paidUntil')}</dt><dd>{formatDay(d.expiresAt)}</dd></div>
      {price ? <div><dt>{t('renew.price')}</dt><dd>{r!.years !== null && r!.years > 1 ? t('renew.priceTerm', { price, years: r!.years }) : t('renew.priceYear', { price })}</dd></div> : null}
      {r && r.autoRenew !== null ? <div><dt>{t('renew.auto')}</dt><dd>{onOff(t, r.autoRenew)}</dd></div> : null}
    </dl>
  );
}

function Destinations({ d, renewNow = false, about }: { d: Domain; renewNow?: boolean; about?: ReactNode }) {
  const t = useStrings(strings);
  const go = useGo();
  const computers = useComputersAll();
  const found = d.point ? computers.rows?.find((c) => c.id === d.point?.computerId) : undefined;
  const computer = found?.name;
  const point = pointShown(d);
  // Every computer of the account is listed (All realms, one whole read) and the one it points to is not: it was deleted,
  // unless the list with the ended rentals, read only then, still has it.
  const allRealms = useCore().realm === 'all';
  const missing = !!d.point && allRealms && computers.complete && !computers.rows?.some((c) => c.id === d.point?.computerId);
  const every = withExpired.use(undefined, { enabled: missing });
  const gone = missing && every.data?.complete === true && !every.isError && !every.isFetching && !every.data.rows.some((c) => c.id === d.point?.computerId);
  const dns = d.dns?.publishStatus;
  const href = links.domain(d.name);
  const web = hostEnv().browserPage === true;
  // Email and Bots can be off in a load; their link is then not drawn, and nothing may lead to it.
  const noLink = { email: usePageLink('mail') === null, bot: usePageLink('bots') === null } as Record<string, boolean>;
  // In a terminal a link that leads on ends in "›": it is a link without its colour too.
  const words = (text: string): string => (web ? text : `${text} ›`);
  const destinations: { id: string; title: string; icon: PixelSignName; body: string; actions: ReactNode }[] = [
    {
      id: 'point', title: t('home.point'), icon: 'web',
      body: gone ? t('point.gone') : d.point ? point === 'active' && typeof computer === 'string' && computer ? t('home.host', { name: d.name, computer })
        : t(`point.st.${point}`) : d.pointKnown ? t('home.noPoint', { name: d.name }) : t('notYet'),
      actions: <PageLinkTo href={`${href}?tab=point`}>{words(t(d.point ? 'home.change' : 'home.start'))}</PageLinkTo>,
    },
    {
      id: 'dns', title: t('home.dns'), icon: 'list',
      // What was published does not answer while the domain itself is paused.
      body: d.nameservers?.mode === 'custom' ? t('home.custom') : web && dns === 'published' && pillOf(d).key === 'paused' ? t('dns.publish.paused') : dns ? t(`dns.publish.${dns}`) : t('notYet'),
      actions: <PageLinkTo href={`${href}?tab=dns`}>{words(t('home.manage'))}</PageLinkTo>,
    },
    {
      id: 'email', title: t('home.mail'), icon: 'mail',
      body: d.mail?.status === 'active' ? t('home.mailOn', { name: d.name })
        : d.mail?.status === 'failing' ? t('portfolio.emailFailed') : d.mail?.status === 'pending' ? t('portfolio.emailPending') : t('home.mailHelp'),
      actions: <PageLinkTo href={mailLinks.domains}>{words(t(d.mail ? 'home.reviewMail' : 'home.toEmail'))}</PageLinkTo>,
    },
    {
      id: 'bot', title: t('home.bot'), icon: 'bot', body: t('home.botHelp'),
      actions: <PageLinkTo href={botLinks.list}>{words(t('home.toBot'))}</PageLinkTo>,
    },
  ];
  // A terminal: a row each (what it is, how it stands, " · ", its link). As cards they took fifteen rows of a 24-row screen
  // and the renewal began under it.
  if (!web) return <Facts layout="spec" columns={1} label={t('home.connections')} items={destinations.map((c) => ({ label: c.title, value: noLink[c.id] ? c.body : <>{`${c.body} ·`} {c.actions}</> }))} />;
  const held = answersOf(t, d, computers.rows);
  const b = held.behind;
  const extra = destinations.filter((x) => x.id === 'email' || x.id === 'bot');
  const [pointTo, dnsTo] = destinations;
  return (
    <>
      <Area title={t('home.point')} sign="web" foot={glance(t, d)}>
        <Way
          name={d.name}
          url={held.url}
          tone={gone ? 'warn' : held.tone}
          word={gone ? t('adr.notYet') : held.word}
          behind={b}
          gone={gone}
          missing={held.instead}
          to={`${href}?tab=point`}
          canPoint={d.status === 'active' && d.pointKnown && d.holds.length === 0}
          nameOff={d.status !== 'active'}
          nameAct={renewNow ? <Button variant="primary" icon="reload" chip={false} onPress={() => go(`${href}?renewal=now`)}>{t('renew.expiredAction')}</Button> : undefined}
        />
      </Area>
      {/* "About this name" keeps its place when the state changes under an open window (it runs out, it is read moved
          away): the window, what was typed and what it answered stay. */}
      <Areas split="1-1">
      {d.status !== 'active' ? null : <Area title={t('adr.also')}>
        <Rows label={t('adr.also')}>
          {b && point !== 'active' && !gone ? <ThingRow sign="signal" name={pointTo!.title} line={pointTo!.body} actions={pointTo!.actions} /> : null}
          <ThingRow
            sign="lock"
            name={t('adr.who')}
            line={<span className={s.whole}>{b && closedNow(held) ? t('adr.whoPaused') : b?.sel ? t('adr.whoWhy', { name: b.name }) : b ? t('adr.whoOther') : t('adr.whoNobody')}</span>}
            actions={b?.sel ? <PageLinkTo href={computerLinks.permissions(b.sel)}>{t('adr.whoGo', { name: b.name })}</PageLinkTo> : undefined}
          />
          <ThingRow sign="list" name={dnsTo!.title} line={<span className={s.whole}>{dnsTo!.body}</span>} actions={dnsTo!.actions} />
          {extra.map((x) => <ThingRow key={x.id} sign={x.icon} name={x.title} line={<span className={s.whole}>{x.body}</span>} actions={noLink[x.id] ? undefined : x.actions} />)}
        </Rows>
      </Area>}
      <div className={s.aboutPlace} data-alone={d.status !== 'active' ? '' : undefined}>{about}</div>
      </Areas>
    </>
  );
}

/** `renewNow`: the web page offers the late renewal in the domain's way (its band then has no button). */
function Overview({ d, readAt, renewNow }: { d: Domain; readAt: number; renewNow: boolean }) {
  const t = useStrings(strings);
  const go = useGo();
  const pending = d.status === 'pending';
  const ended = ENDED.has(d.status);
  const renewal = !ended && !NO_RENEWAL.has(d.status);
  const web = hostEnv().browserPage === true;
  // A value the API has not got: it comes after registration, there is none once the domain has ended, else not yet.
  const unset = pending ? t('verify.afterRegistration') : ended ? t('none') : t('notYet');
  // "Added to your account" only when it says something "Registered on" does not.
  const created = !d.registeredAt || (d.createdAt !== null && formatDay(d.createdAt) !== formatDay(d.registeredAt));
  const nameservers = <NameserversSection d={d} unset={unset} />;
  const holdFacts = d.holds.map((h) => ({ label: t(`holdName.${h.kind}`), value: h.since ? t('hold.since', { date: formatDate(h.since) }) : t('notYet') }));
  const registration = (
    <>
      <About
        sign="clock"
        title={t('ov.registration')}
        description={pending ? t('domain.pendingDetails') : undefined}
        line={d.registeredAt ? t('about.since', { date: formatDay(d.registeredAt) }) : pending ? t('domain.pendingDetails') : dateOrNotYet(t, d.createdAt)}
        actions={{
          menu: [
            { id: 'transfer', label: t('tab.transfer'), icon: 'arrow-right', onAction: () => go(`${links.domain(ended ? d.id : d.name)}?tab=transfer`) },
          ],
        }}
        facts={[
          ...(created ? [{ label: t('ov.created'), value: dateOrNotYet(t, d.createdAt) }] : []),
          ...(d.registeredAt ? [{ label: t('ov.registeredAt'), value: formatDay(d.registeredAt) }] : []),
          ...(pending && !d.expiresAt ? [] : [{ label: t('ov.expires'), value: d.expiresAt ? formatDay(d.expiresAt) : unset }]),
          { label: t('ov.mode'), value: d.mode === null ? unset : t(`mode.${d.mode}`) },
          // A lock Hoody keeps (no lock change is offered): on, and managed by Hoody.
          ...(pending && d.transferLock === null ? [] : [{ label: t('ov.lock'), value: codeByRequest(d) && d.transferLock === null && !pending && !ended ? managedLockWords(t, d) : d.transferLock === null ? unset : d.transferLock ? t('lock.on') : t('off') }]),
          { label: t('ov.id'), value: maskId(d.id), copy: d.id },
          // The pauses of the domain: on the web with its other facts, in a terminal under a title of their own.
          ...(web ? holdFacts : []),
        ]}
      />
      {!web && holdFacts.length > 0 && (
        <SubSection title={t('ov.holds')}>
          <Facts layout="spec" label={t('ov.holds')} items={holdFacts} />
        </SubSection>
      )}
    </>
  );
  if (web) {
    // One line for its way, then two calm lists: what else hangs on the name, and the name itself.
    const about = (
      <Area title={t('about.title')}>
        <Rows label={t('about.title')}>
          {renewal && <RenewalSection d={d} unset={unset} readAt={readAt} />}
          <OwnerSection d={d} unset={unset} />
          {d.status === 'failed' && d.registeredAt === null ? null : <PrivacySection d={d} />}
          {registration}
          {nameservers}
        </Rows>
      </Area>
    );
    return ended ? about : <Destinations d={d} renewNow={renewNow} about={about} />;
  }
  const serviceTitle = renewal ? [t('ov.renewal'), t('ov.nameservers')].join(' · ') : t('ns.title', { name: d.name });
  const service = (
    <AnatomySection id="domains-renewal" title={serviceTitle} headless state={{ kind: 'ready' }}>
      {renewal && <RenewalSection d={d} unset={unset} readAt={readAt} />}
      {nameservers}
    </AnatomySection>
  );
  return (
    <Stack gap={4}>
      {d.status === 'active' && <Destinations d={d} />}
      <div className={s.home} data-section-gap="">
        {service}
        <AnatomySection id="domains-owner-details" title={[t('ov.owner'), t('ov.registration')].join(' · ')} headless state={{ kind: 'ready' }}>
          <OwnerSection d={d} unset={unset} />
          {d.status === 'failed' && d.registeredAt === null ? null : <PrivacySection d={d} />}
          {registration}
        </AnatomySection>
      </div>
    </Stack>
  );
}
