// The Plans & billing page: four views under one header, switched by the layout's view bar
// (`views`, ?view=plans|servers|wallet|documents). Plans, Wallet & usage and Documents share one DetailPage element (one
// FAQ root); Bare metal is a list and an inspector. Documents (documents/DocumentsView.tsx): billing details, invoices and
// receipts, Past purchases. The money notices sit once in the banner, under the view bar, in every view.
// Money moves only through the Checkout drawer (?checkout=...), the Add funds drawer (?sheet=funds) and Extend rental
// (?extend=<rental>, a bare-metal rental's extension, parts/ExtendDialog.tsx); a purchase
// whose outcome is unknown stays on the page as a band with Check again; so does a top-up whose answer is unknown.
import { DetailPage, type DetailPageProps, Drawer, type PageViews, scrollSettingsSection, useGo, useLocationHash, useSearch, useStrings } from '@kit';
import { useCore, useFreePlanStatus } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { takeBuyIntent, useBalance, useIdentity, useSubs, useUnknownCheckouts } from './data';
import { links, viewOf } from './links';
import { centsFromUsd, planQuestions, subByWholeId, upgradeState, walletQuestions } from './logic';
import { HeldServerBands, BannedBand, ReturnBand, UnknownBands } from './parts/Bands';
import { HeldTopUpSlot } from './parts/HeldTopUp';
import { pageFaq } from './faq';
import { CheckoutDrawer } from './parts/CheckoutDrawer';
import { ExtendDialog } from './parts/ExtendDialog';
import { fundsSubtitle } from './parts/Bits.pure';
import { useFunds } from './parts/Funds';
import { HeaderBalance } from './parts/HeaderBalance';
import { FundingMarks } from './parts/PayMarks';
import { PlansSection } from './parts/PlansSection';
import { SubscriptionsSection } from './parts/SubscriptionsSection';
import { TermSwitchDialog } from './parts/TermSwitchDialog';
import { UsageSection } from './parts/UsageSection';
import { useVisitReceipt } from './parts/Receipt';
import { DocumentsView } from './documents/DocumentsView';
import s from './concept/Showroom.module.css';
import { type Finding, type Held, NOT_HELD, holdSuspension, suspendedState } from './servers/data';
import { ServersView, SuspensionRecheck } from './servers/View';
import strings from './strings.en.json';

export default function BillingPage() {
  const t = useStrings(strings);
  const q = useSearch();
  // The route's anchor as '#name' (what viewOf and the #plans landing read), from the router, not the browser location.
  const anchor = useLocationHash();
  const hash = anchor ? '#' + anchor : '';
  const go = useGo();
  const identity = useIdentity();
  const subs = useSubs();
  const unknown = useUnknownCheckouts();
  // One suspension for the page: the identity read, plus what the Bare metal view last found (its account read and
  // its reads refused 403 ACCOUNT_BANNED). That finding outlives the view, for the account, realm and generation it
  // was made in: Check again on an unknown rent or reserve from Plans or Wallet & usage opens the checkout without
  // view=servers, and the drawer must still know.
  const core = useCore();
  const ctx = `${core.account ?? ''}|${core.realm}|${core.gen}`;
  const receipt = useVisitReceipt(ctx);
  // A suspension found stays until a full recheck clears it (holdSuspension): the reservations walk forgets its refusal
  // as soon as it reads again, on Check status or a return visit, and that walk on its way proves nothing.
  const [found, setFound] = useState<Held>(NOT_HELD);
  const onSuspension = useCallback(
    (x: Finding) => {
      const now = Date.now();
      setFound((p) => holdSuspension(p, ctx, x, now));
    },
    [ctx],
  );
  const servers = found.ctx === ctx ? found : null;
  // Check status outside Bare metal while a suspension it found is held: its own reads are read again here too
  // (SuspensionRecheck), since only a full recheck that answers clean lifts that hold.
  const [rechecking, setRechecking] = useState(false);
  const endRecheck = useCallback(() => setRechecking(false), []);
  // A recheck runs only beside this page's banner (Plans, Wallet & usage) while Bare metal's suspension is held: leaving
  // for Bare metal, a lifted hold or another account ends it, so the banner's Check status never spins for nothing.
  const { banned, rejection } = suspendedState([identity.data?.banned, servers?.banned], [identity.error, servers?.rejection]);
  const plansTitle = useRef<HTMLElement | null>(null);
  const { status, pending } = useFreePlanStatus();
  const showFree = !!status && (status.holding || status.offer);
  const owns = !!status && (status.holding || status.policy === 'legacy');
  const faqs = pageFaq(t, status?.policy === 'legacy');
  const view = viewOf(q.view, hash);
  const selectQuestions = (all: readonly string[]) => {
    // Each view asks its own questions; a link to one that stands on the other view shows them all.
    const own: readonly string[] = view === 'plans' ? planQuestions : view === 'wallet' ? walletQuestions : all;
    const ids = anchor?.startsWith('faq-') && !own.includes(anchor.slice(4)) ? all : own;
    return ids.filter(id => id === 'freeServer' ? owns : id !== 'planFree' || showFree);
  };
  const waitingForAnswer = pending && (anchor === 'faq-freeServer' || anchor === 'faq-planFree');
  const showQuestions = !waitingForAnswer && (view === 'wallet' || view === 'plans' || anchor?.startsWith('faq'));
  // On a direct visit the router can look for an anchor before Billing has mounted.
  // Wait for the renewal schedule above the target, and never move focus behind a drawer.
  const sections = useRef<HTMLDivElement>(null);
  const walletTarget = view === 'wallet' && !q.checkout && !q.sheet && !q.extend && !q.termSwitch &&
    (anchor === 'usage' || anchor === 'subscriptions') ? anchor : null;
  useEffect(() => {
    if (!walletTarget || subs.isPending) return;
    const host = sections.current;
    const heading = host?.querySelector<HTMLElement>(`#${walletTarget}`);
    if (!host || !heading) return;
    const land = () => scrollSettingsSection(heading, false);
    land();
    heading.focus({ preventScroll: true });
    // The initial table and the wallet summary can still resize after the subscription read.
    // Follow the target while they settle, yielding immediately to the reader.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(land);
    observer.observe(host);
    observer.observe(heading);
    const gestures = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
    const stop = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const event of gestures) window.removeEventListener(event, stop);
    };
    const timer = window.setTimeout(stop, 4000);
    for (const event of gestures) window.addEventListener(event, stop, { passive: true });
    return stop;
  }, [walletTarget, subs.isPending]);

  useEffect(() => {
    if (rechecking && (view === 'servers' || !servers?.banned)) setRechecking(false);
  }, [rechecking, view, servers?.banned]);

  // A website "Get" link captured at boot opens the Checkout drawer on the plan it named (a review, never a charge).
  const intentTaken = useRef(false);
  useEffect(() => {
    if (intentTaken.current || q.checkout) return;
    intentTaken.current = true;
    const plan = takeBuyIntent();
    if (plan) go(links.checkout('buy', { plan }));
  }, [q.checkout, go]);

  // The hand-off: ?plan=<id> marks a plan "Suggested for you"; ?sub=<whole id> says which paid server the plans speak about.
  // Only a whole id names one (every link the hub makes carries it, links.plansOn): an old short link's ending may name
  // another server once the list changes, so it names none here.
  const want = !q.checkout && q.plan ? q.plan : null;
  const target = !q.checkout ? subByWholeId(subs.data?.subs, q.sub) : null;
  // A failed subscriptions read proves nothing about the server now, even with an earlier read still cached: no target,
  // so nothing is bought from the columns until a read succeeds.
  const upgradeTarget = target && !subs.isError && upgradeState(target) === 'ok' ? target : null;

  // Landing on #plans (a hand-off, "See plans", "Get more AI") moves focus to the plans heading. Nothing opens by itself.
  const wantsPlans = !q.checkout && !waitingForAnswer && (want !== null || hash.endsWith('#plans') || (!owns && anchor === 'faq-freeServer') || (!showFree && anchor === 'faq-planFree'));
  const landed = useRef(false);
  useEffect(() => {
    if (!wantsPlans || landed.current || !plansTitle.current) return;
    landed.current = true;
    // The suggestion leads the list. Keep any deadline and Pay now action in view when already here.
    plansTitle.current.scrollIntoView({ block: 'nearest' });
    plansTitle.current.focus({ preventScroll: true });
  });

  // The view bar (the layout draws it under the header, at the same y in every view), then the banner: the money
  // notices (one list of unknown purchases). servers/View.tsx passes the same for Bare metal.
  const views: PageViews = {
    label: t('view.label'),
    value: view,
    onChange: (v) => go(links.view(viewOf(v, ''))),
    items: [
      { id: 'plans', label: t('view.plans') },
      { id: 'servers', label: t('view.servers') },
      { id: 'wallet', label: t('view.wallet') },
      { id: 'documents', label: t('view.documents') },
    ],
  };
  const banner = (
    <>
      {banned && (
        <BannedBand
          t={t}
          error={rejection}
          checking={identity.isFetching || (rechecking && !!servers?.banned && view !== 'servers')}
          onCheck={() => {
            void identity.refetch();
            if (servers?.banned) setRechecking(true);
          }}
        />
      )}
      {rechecking && servers?.banned && <SuspensionRecheck onSuspension={onSuspension} onDone={endRecheck} />}
      <HeldServerBands t={t} banned={banned} />
      <ReturnBand t={t} />
      <HeldTopUpSlot t={t} banned={banned} />
      <UnknownBands t={t} items={unknown} />
    </>
  );

  // DetailPage's header (no `context`: its pane header has no context row); ServersView takes it as PageHeader props.
  const header: DetailPageProps['header'] = {
    title: t('title'),
    subtitle: t(view === 'servers' ? 'overview.market' : view === 'wallet' ? 'overview.wallet' : view === 'documents' ? 'overview.documents' : 'subtitle'),
    // The wallet balance, directly before Add funds, on every view. Bare metal draws the same plate from its own
    // balance read (servers/View.tsx), so this page's read is not mounted there.
    ...(view === 'servers' ? {} : { actions: <PageBalance wallet={view === 'wallet'} /> }),
    primary: {
      label: t('addFunds'),
      ariaLabel: t('addFunds.name'),
      marks: <FundingMarks />,
      onPress: () => go(links.funds(view === 'plans' ? undefined : links.view(view))),
      isDisabled: banned,
    },
    // Add funds stays in the header on a phone too: a floating button would sit over the Subscriptions toolbar and
    // the plan cards' tops.
    primaryAsFab: false,
    // Plans keeps the screen's one accent on the recommended plan's Choose: Add funds is quiet there.
    primaryQuiet: view === 'plans',
  };

  return (
    <>
      {view === 'servers' ? (
        <ServersView header={header} views={views} onSuspension={onSuspension} held={servers} />
      ) : (
        <DetailPage header={header} views={views} banner={banner} onSelectQuestions={selectQuestions} faq={showQuestions ? { items: faqs.items, appearance: 'quiet' } : undefined}>
          {/* One column at every width (no rail). Wallet & usage: the wallet is the view's summary card, then the sections. */}
          <div className={s.sections} data-section-gap="" ref={sections}>
            {view === 'wallet' ? (
              <>
                <SubscriptionsSection key={ctx} t={t} banned={banned} receipts={receipt.history} />
                <UsageSection t={t} banned={banned} />
              </>
            ) : view === 'documents' ? (
              <DocumentsView key={ctx} banned={banned} />
            ) : (
              <PlansSection
                t={t}
                banned={banned}
                want={want}
                target={upgradeTarget}
                asked={!q.checkout && q.sub ? q.sub : null}
                term={typeof q.term === 'string' ? q.term : null}
                titleRef={(el) => {
                  plansTitle.current = el;
                }}
              />
            )}
          </div>
        </DetailPage>
      )}
      <FundsDrawer t={t} open={q.sheet === 'funds'} from={q.from} banned={banned} />
      <CheckoutDrawer t={t} onReceipt={receipt.show} banned={banned} />
      <TermSwitchDialog banned={banned} />
      <ExtendDialog onReceipt={receipt.show} banned={banned} />
    </>
  );
}

/** The header balance of Plans and Wallet & usage, from the page's own balance read (the one the wallet card shows). */
function PageBalance({ wallet }: { wallet: boolean }) {
  const balance = useBalance();
  // Wallet shows the full read error and retry directly below the header.
  if (wallet && balance.isError) return null;
  const general = balance.isError || !balance.data ? null : centsFromUsd(balance.data.general);
  return (
    <HeaderBalance
      generalCents={general}
      referralCents={(!balance.isError && balance.data && centsFromUsd(balance.data.referral)) || 0}
      loading={balance.isPending}
      // An answer with no amount in it is a read that failed: the plate says so and offers its retry.
      failed={balance.isError || (!balance.isPending && general === null)}
      onRetry={() => void balance.refetch()}
      retrying={balance.isFetching}
    />
  );
}

// `banned`: the page's one suspension (suspendedState). A ?sheet=funds URL still opens the drawer while Add funds is
// disabled, so the drawer itself offers nothing that sends.
function FundsDrawer({ t, open, from, banned }: { t: ReturnType<typeof useStrings<typeof strings>>; open: boolean; from: string | undefined; banned: boolean }) {
  const go = useGo();
  if (!open) return null;
  const back = from && from.startsWith('/') && !from.startsWith('//') ? from : links.billing;
  // The drawer closes once it has asked; Cancel in the form's own footer has not, so the drawer's question holds that step.
  return <FundsOpen t={t} banned={banned} onClose={() => go(back, { replace: true, gone: true })} onCancel={() => go(back, { replace: true })} />;
}

function FundsOpen({ t, onClose, onCancel, banned }: { t: ReturnType<typeof useStrings<typeof strings>>; onClose: () => void; onCancel: () => void; banned: boolean }) {
  const funds = useFunds(t, onCancel, t('action.cancel'), null, banned, { subtitleShown: true, closeLabel: t('action.close') });
  return (
    <Drawer overlayId="billing-topup-drawer" resizeKey="billing-view"
      isOpen
      onOpenChange={(o) => !o && !funds.busy && onClose()}
      title={t('top.title')}
      subtitle={fundsSubtitle(t, funds.stage)}
      size="md"
      height="fit"
      busy={funds.busy}
      dirty={funds.dirty}
      {...(funds.busy ? {} : { guardParams: ['sheet'] })}
      footer={funds.footer}
    >
      {funds.body}
    </Drawer>
  );
}
