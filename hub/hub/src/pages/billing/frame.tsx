// Two pages of one frame. Billing (`/billing`): the wallet and the documents (?view=wallet|documents, none is the wallet), and in
// the terminal the machines for rent (?view=servers, a list and an inspector). Plans (`/plans`, pages/plans): what one can get, on
// the web with every machine for rent. They share the head, the questions, the notices and every window money moves through, so
// a purchase opens over the page it was pressed on. Documents (documents/DocumentsView.tsx): billing details, invoices and
// receipts, Past purchases. The hold notice precedes the other payment notices everywhere.
// Money moves only through the Checkout drawer (?checkout=...), the Add funds drawer (?sheet=funds) and Extend rental
// (?extend=<rental>, a bare-metal rental's extension, parts/ExtendDialog.tsx); a purchase
// whose outcome is unknown stays on the page as a band with Check again; so does a top-up whose answer is unknown.
import {
  Band, Button, CardScope, type DetailPageProps, LinkButton, type PageViews, focusSection, followPageLink, lazyPanel, openOutside, scrollSettingsSection,
  Tooltip, useContainerNarrow, useGo, useIsPhone, useLiveLocation, useLocationHash, usePageLink, useSearch, useStrings,
} from '@kit';
import { useMedia } from '@kit/media';
import { PLANS_PATH, plansAddress } from '@kit/plansAddress';
import { useCore, useFreePlanStatus } from '@core';
import { useCallback, useEffect, useRef, useState } from 'react';
import { takeBuyIntent, useBalance, useIdentity, useSubs, useUnknownCheckouts } from './data';
import { CheckoutDrawer, ExtendDialog, FundsDrawer, GetServer, TermSwitchDialog, useOpensWindow, windowsLoad } from './late';
import { behind, links, returnPath, viewOf } from './links';
import { centsFromUsd, heldRows, hostLabel, planQuestions, refusedHere, subByWholeId, upgradeState, walletQuestions } from './logic';
import { BandView, HeldServerBands, BannedBand, ReturnBand, UnknownBands } from './parts/Bands';
import { BillingQuestions } from './parts/Questions';
import { BillingPlaces } from './parts/BillingPlaces';
import { HeldTopUpSlot } from './parts/HeldTopUp';
import { documentQuestions, documentsFaq, pageFaq } from './faq';
import { ONLY_HERE, moreForPanel } from './answers/answers';
import answerStrings from './answers/strings.en.json';
import { DOCS, SITE } from './plans-compare-logic';
import { HeaderBalance } from './parts/HeaderBalance';
import { PageFrame } from './parts/PageFrame';
import { FundingMarks } from './parts/PayMarks';
import type { PlansSection } from './parts/PlansSection';
import movementWords from './movements/strings.en.json';
import codeWords from './codes/strings.en.json';
import { useVisitReceipt } from './parts/Receipt';
import { moneyActionInline } from './parts/rowMoney';
import s from './concept/Showroom.module.css';
import { type Finding, type Held, carriedSuspension, carrySuspension, holdSuspension, leaveSuspension, suspendedState } from './servers/data';
import strings from './strings.en.json';
import type { ServersPage } from './lineup/ServersPage';
import type { ServersView } from './servers/View';
import type * as WalletParts from './walletParts';
import lineupWords from './lineup/strings.en.json';
import { usePlans as usePlansRead } from './data';
import { upgradeCandidates as largerPlans } from './logic';
import { openHref } from './getserver/offers.pure';

const SuspensionRecheck = lazyPanel(() => import('./servers/View'), 'SuspensionRecheck');

/** Each page hands in what only it draws, so that neither fetches the other's. `wallet` makes it Billing (view.tsx), without it the
 *  page is Plans (plansPage.tsx). `offer` is the plans; the terminal's Billing has them too, at their old address, and the machines
 *  for rent as a view (view.term.tsx). */
interface PageProps {
  wallet?: typeof WalletParts;
  offer?: { ServersPage?: typeof ServersPage; PlansSection?: typeof PlansSection; ServersView?: typeof ServersView };
}

export function Page({ wallet: own, offer }: PageProps) {
  const plans = !own;
  const t = useStrings(strings);
  const q = useSearch();
  useEffect(() => {
    // A failed load is tried again when a window is opened.
    const timer = setTimeout(() => { windowsLoad().catch(() => {}); }, 500);
    return () => clearTimeout(timer);
  }, []);
  // The page that is drawn: under Add funds the one it was pressed on.
  const { view: named, show } = plans ? { view: 'plans', show: undefined } : behind({ view: q.view, show: q.show, sheet: q.sheet, from: q.from });
  const phone = useIsPhone();
  // The kit's one-line head, with an arrow of its own, starts at this width (kit/look/parts.tsx).
  const lineHead = useMedia('(width < 768px)');
  const tight = useContainerNarrow(900);
  // Money in and out has the longest title: there Add funds is short as well.
  const tightest = useContainerNarrow(760);
  // The route's anchor (what the landing on #plans reads), from the router, not the browser location.
  const anchor = useLocationHash();
  const go = useGo();
  const opens = useOpensWindow();
  const location = useLiveLocation();
  const referrals = usePageLink('referrals');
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
  const [found, setFound] = useState<Held>(() => carriedSuspension(plans, Date.now()));
  useEffect(() => { carrySuspension(found, plans); }, [found, plans]);
  useEffect(() => () => { leaveSuspension(plans, Date.now()); }, [plans]);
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
  // The plans are a page of their own, and on the web the machines for rent stand under them: the router leads their old addresses
  // there (@kit/plansAddress), so Billing draws neither.
  const asked = viewOf(named);
  // The terminal's router leads no old address on: there Billing draws the plans at theirs.
  const oldAddress = !plans && moneyActionInline() && plansAddress(`/billing${location().searchStr}${anchor ? `#${anchor}` : ''}`, true) !== null;
  const view = plans || oldAddress ? 'plans' : asked === 'plans' || (asked === 'servers' && !moneyActionInline()) ? 'wallet' : asked;
  const w = useStrings(lineupWords);
  const joined = plans && !moneyActionInline();
  // The address of one server's plans (/plans?sub=<server>) opens its "Larger plan" window, once servers and plans
  // are read. A server that cannot be upgraded now, or is not known, leads to the page alone, and one line there says why.
  const plansRead = usePlansRead();
  const oldPlans = joined && !!q.sub && !q.checkout && (subs.isError || plansRead.isError || (!subs.isPending && !plansRead.isPending));
  const oldServer = oldPlans && !subs.isError && !plansRead.isError ? subByWholeId(subs.data?.subs, q.sub) : null;
  const larger = upgradeState(oldServer) === 'ok' ? largerPlans(oldServer, plansRead.data)[0]?.id : undefined;
  const largerTo = !oldPlans ? null : oldServer && larger ? openHref({ kind: 'up', sub: oldServer.id, plan: larger }, { from: PLANS_PATH }) : PLANS_PATH;
  // What could not be read is said by the page itself.
  const cant = !oldPlans || larger || subs.isError || plansRead.isError ? null
    : !oldServer ? w('old.gone') : w(upgradeState(oldServer) === 'ok' ? 'old.most' : 'old.cant', { server: hostLabel(oldServer) });
  const [noUpgrade, setNoUpgrade] = useState<{ ctx: string; text: string; held?: string } | null>(null);
  const cantOf = oldServer && upgradeState(oldServer) !== 'ok' ? oldServer.id : undefined;
  // Paid meanwhile, it can be upgraded: the line would no longer be true.
  const cured = !!noUpgrade?.held && upgradeState(subByWholeId(subs.data?.subs, noUpgrade.held)) === 'ok';
  useEffect(() => {
    // Each such link answers anew: the line of an earlier one goes.
    if (oldPlans) setNoUpgrade(cant ? { ctx, text: cant, held: cantOf } : null);
    if (largerTo) go(largerTo, { replace: true });
  }, [oldPlans, cant, cantOf, ctx, largerTo, go]);
  // It belongs to that one visit of the page.
  useEffect(() => { if (!joined) setNoUpgrade(null); }, [joined]);
  // A page behind Wallet & usage: every payment in and out.
  const movements = view === 'wallet' && show === 'movements' && !moneyActionInline();
  const mt = useStrings(movementWords);
  // Two more behind it: what each server used of its AI allowance (#usage leads here too), and the account's codes.
  const second = view !== 'wallet' || moneyActionInline() || movements ? null
    : show === 'codes' ? 'codes' : show === 'usage' || anchor === 'usage' ? 'usage' : null;
  const ct = useStrings(codeWords);
  const answerWords = useStrings(answerStrings);
  // The old address is only an anchor, and a question on the page takes its place: the page needs its own.
  const oldUsage = second === 'usage' && show !== 'usage';
  useEffect(() => {
    if (oldUsage) go(links.usage, { replace: true });
  }, [oldUsage, go]);
  const payFirst = (view === 'wallet' || view === 'plans') && !banned && heldRows(subs.data?.subs ?? [], undefined).length === 1;
  const selectQuestions = (all: readonly string[]) => {
    // Each view asks its own questions; a link to one that stands on the other view shows them all.
    const own: readonly string[] = view === 'plans' ? joined ? [...planQuestions, ...ONLY_HERE] : planQuestions : view === 'wallet' ? walletQuestions : view === 'documents' ? documentQuestions : all;
    const ids = anchor?.startsWith('faq-') && !own.includes(anchor.slice(4)) ? all : own;
    return ids.filter(id => id === 'freeServer' ? owns : (id !== 'planFree' && id !== 'whoFree') || showFree);
  };
  // The web's Documents has questions of its own, behind the "?" like every other view.
  const ofDocuments = view === 'documents' && !moneyActionInline();
  const waitingForAnswer = pending && (anchor === 'faq-freeServer' || anchor === 'faq-planFree');
  const showQuestions = !waitingForAnswer && (view === 'wallet' || view === 'plans' || ofDocuments || anchor?.startsWith('faq'));
  // On a direct visit the router can look for an anchor before Billing has mounted.
  // Wait for the server list, and never move focus behind a drawer.
  const sections = useRef<HTMLDivElement>(null);
  const documentTarget = view === 'documents' && !q.docsel && !q.details && !q.checkout && !q.sheet && !q.win &&
    (anchor === 'billing-details' || anchor === 'past-purchases') ? anchor : null;
  useEffect(() => {
    if (documentTarget) focusSection(documentTarget);
  }, [documentTarget]);
  const walletTarget = view === 'wallet' && !second && !q.win && !q.checkout && !q.sheet && !q.extend && !q.termSwitch &&
    (anchor === 'usage' || anchor === 'subscriptions') ? anchor : null;
  useEffect(() => {
    if (!walletTarget || subs.isPending) return;
    const host = sections.current;
    const heading = host?.querySelector<HTMLElement>(`#${walletTarget}`);
    if (!host || !heading) return;
    const land = () => scrollSettingsSection(heading, false);
    land();
    (heading.querySelector('h2') ?? heading).focus({ preventScroll: true });
    // The initial table can still resize after the subscription read.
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
    if (plan) go(links.checkout('buy', { view: 'plans', plan }));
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
  const wantsPlans = !q.checkout && !waitingForAnswer && (want !== null || anchor === 'plans' || (!owns && anchor === 'faq-freeServer') || (!showFree && anchor === 'faq-planFree'));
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
  const views = {
    label: t('view.label'),
    value: view,
    onChange: (v) => go(links.view(viewOf(v))),
    items: [
      { id: 'wallet', label: t('view.wallet') },
      { id: 'plans', label: t('view.plans') },
      { id: 'servers', label: t('view.servers') },
      { id: 'documents', label: t('view.documents') },
    ],
  } satisfies PageViews;
  const places = <BillingPlaces t={t} view={view} />;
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
      {rechecking && servers?.banned && !joined && <SuspensionRecheck onSuspension={onSuspension} onDone={endRecheck} />}
      {/* Money in and out only looks back: what is unpaid stands on the Wallet and with the servers. */}
      {movements || second ? null : <HeldServerBands t={t} banned={banned} oneBelow={(joined || view === 'wallet') && !moneyActionInline()} />}
      <ReturnBand t={t} />
      {joined && !banned && noUpgrade?.ctx === ctx && !cured && <Band>{noUpgrade.text}</Band>}
      <HeldTopUpSlot t={t} banned={banned} />
      <UnknownBands t={t} items={unknown} />
      {!plans && places}
    </>
  );

  // DetailPage's header (no `context`: its pane header has no context row); ServersView takes it as PageHeader props.
  const header: DetailPageProps['header'] = {
    title: t(plans ? 'view.plans' : 'title'),
    // On a phone it stands behind the "?" of the head.
    subtitle: t(view === 'servers' ? 'overview.market' : view === 'wallet' ? 'overview.wallet' : view === 'documents' ? 'overview.documents' : moneyActionInline() ? 'subtitle' : 'plans.leadLine'),
    // The wallet balance, directly before Add funds, on every view. Bare metal draws the same reading from its own
    // balance read (servers/View.tsx), so this page's read is not mounted there.
    ...(view === 'servers' ? {} : { actions: <PageBalance walletVisible={view === 'wallet'} /> }),
    primary: {
      label: t('addFunds'),
      ariaLabel: t('addFunds.name'),
      marks: <FundingMarks />,
      onPress: () => go(links.funds(links.view(view))),
      isDisabled: banned,
    },
    // Add funds stays in the header on a phone too: a floating button would sit over the Subscriptions toolbar and
    // the plan cards' tops.
    primaryAsFab: false,
    primaryQuiet: view === 'plans' || view === 'servers' || (view === 'wallet' && payFirst),
  };

  const menu: DetailPageProps['menu'] = view === 'wallet' || view === 'plans' ? [
    ...(phone && view === 'wallet' ? [{ id: 'get-server', label: t('lead.server'), icon: 'server' as const, onAction: () => go(links.plans) }] : []),
    ...(referrals ? [{ id: 'referrals', label: t('referralLink'), icon: 'gift' as const, onAction: () => followPageLink(referrals, go) }] : []),
    { id: 'cancel-server', label: t('subs.renewMore'), icon: 'reload', onAction: () => {
      const { pathname, searchStr } = location();
      go(pathname + searchStr + '#faq-autoRenew');
    } },
    { id: 'reservations', label: t('overview.reservations'), icon: 'calendar', onAction: () => go(links.servers({ tab: 'reservations' })) },
    '-',
    { id: 'billing-docs', label: t('plans.more.link.docsBilling'), icon: 'book', external: true, onAction: () => openOutside(DOCS.billing) },
    ...(['terms', 'privacy', 'aup', 'subprocessors'] as const).map((id) => ({
      id, label: t(`plans.more.link.${id}`), icon: 'file' as const, external: true, onAction: () => openOutside(SITE[id]),
    })),
  ] : undefined;

  // The web's lead: one yellow button at most (a held server's Pay now, or the recommended plan, goes first).
  // Add funds opens over this very page and leads back to it, its filters included.
  const fill = (quiet: boolean, brief = false) => (
    <Button variant={quiet ? 'secondary' : 'primary'} icon="plus" aria-label={t('addFunds.name')} isDisabled={banned} busy={opens.busy} onPress={() => {
      const { pathname, searchStr } = location();
      opens.go(links.funds(plans || q.view ? pathname + searchStr : links.view(view)));
    }}>
      {t(brief ? 'addFunds.short' : 'addFunds')}
    </Button>
  );
  const lead = view === 'wallet'
    ? phone ? {} : { action: <Button iconEnd="arrow-right" onPress={() => go(links.plans)}>{t('lead.server')}</Button> }
    : { action: fill(true), short: t('addFunds.short'), more: view === 'servers' ? undefined : <PageBalance walletVisible={false} /> };
  // The pages the wallet opens lead back to it: the menu names Billing only. Where the head is tight the link is its arrow,
  // so the title is not cut.
  const toWallet = !lineHead && !moneyActionInline() && (view === 'documents' || movements || second !== null)
    && (
      <Tooltip content={t('view.wallet')} isDisabled={!tight}>
        <LinkButton href={links.view('wallet')} icon="arrow-left" chip={false} aria-label={t('view.wallet')}>{tight ? undefined : t('view.wallet')}</LinkButton>
      </Tooltip>
    );
  // Every window closes itself. This is for the time before its code is there: with a way to close it, a slow one says "Loading…"
  // and one that does not come says so in a drawer, with Try again (@kit lazyPanel).
  const late = { onClose: () => go(returnPath(q.from) ?? links.view(view), { replace: true, gone: true }) };

  return (
    <BillingQuestions>
      <BandView.Provider value={view}>
        {view === 'servers' ? offer?.ServersView && (
          <offer.ServersView header={{ ...header, context: places }} views={views} onSuspension={onSuspension} held={servers} />
        ) : (
          <PageFrame
            {...lead}
            {...(movements ? { action: fill(true, tightest), short: t('addFunds.short') } : {})}
            {...(second ? { action: undefined } : {})}
            {...(toWallet ? { more: <>{toWallet}{'more' in lead && lead.more}</> } : {})}
            title={movements ? mt('title') : second === 'usage' ? t('aiu.title') : second === 'codes' ? ct('title') : t(`view.${view}`)}
            sign={view === 'plans' ? 'plans' : view === 'documents' ? 'list' : 'wallet'}
            waiting={[t('subs.heading'), t('story.wallet')]}
            header={joined ? { ...header, subtitle: undefined /* two facts stand there: free/PlanFacts.tsx */ } : (movements || second) && !moneyActionInline() ? { ...header, subtitle: undefined } : header}
            menu={menu}
            // The web has the views in the column (a phone's strip), so tabs would name the same places twice.
            views={moneyActionInline() ? views : undefined}
            banner={banner}
            onSelectQuestions={selectQuestions}
            faq={showQuestions ? { items: ofDocuments ? [...documentsFaq(t), ...faqs.items] : joined ? [...faqs.items, ...moreForPanel(t, answerWords, links.funds(links.plans))] : faqs.items, appearance: 'quiet' } : undefined}
          >
            <div className={s.sections} data-section-gap="" data-title-only={joined ? '' : undefined} ref={sections}>
              {own && view !== 'plans' ? movements ? <own.Movements banned={banned} /> : second === 'usage' ? <own.UsageSection t={t} banned={banned} /> : second === 'codes' ? <own.Codes key={ctx} t={t} banned={banned} /> : view === 'wallet' ? (
                <CardScope>
                  <own.SubscriptionsSection key={ctx} t={t} banned={banned} wallet={<own.WalletBand t={t} receipts={receipt.history} banned={banned} />} />
                  {moneyActionInline() && <own.UsageSection t={t} banned={banned} />}
                  {moneyActionInline() && <own.Codes key={`codes|${ctx}`} t={t} banned={banned} />}
                  <own.OnFile t={t} usageOpen={anchor === 'usage'} />
                </CardScope>
              ) : (
                <own.DocumentsView key={ctx} banned={banned} />
              ) : offer?.ServersPage ? (
                <offer.ServersPage key={ctx} t={t} banned={banned} want={want} titleRef={(el) => { plansTitle.current = el; }}
                  onSuspension={onSuspension} recheck={rechecking && !!servers?.banned} onRechecked={endRecheck} />
              ) : offer?.PlansSection && (
                <offer.PlansSection
                  t={t}
                  banned={banned}
                  payFirst={payFirst}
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
          </PageFrame>
        )}
        {q.sheet === 'funds' && <FundsDrawer {...late} t={t} from={q.from} banned={banned} />}
        {!!q.checkout && <CheckoutDrawer {...late} t={t} onReceipt={receipt.show} banned={banned} />}
        {!!q.get && <GetServer {...late} banned={banned} />}
        {!!q.termSwitch && <TermSwitchDialog {...late} banned={banned} />}
        {!!q.extend && <ExtendDialog {...late} onReceipt={receipt.show} banned={banned} />}
      </BandView.Provider>
    </BillingQuestions>
  );
}

/** The header balance of Plans and Wallet & usage, from the page's own balance read. */
function PageBalance({ walletVisible }: { walletVisible: boolean }) {
  const balance = useBalance();
  const general = balance.isError || !balance.data ? null : centsFromUsd(balance.data.general);
  const failed = balance.isError || (!balance.isPending && general === null);
  // The wallet card already has the error details and retry action.
  if (walletVisible && failed) return null;
  // A sign-in whose key may not read the wallet: the head leaves the amount out, there is nothing to try again.
  if (refusedHere(balance.error)) return null;
  return (
    <HeaderBalance
      generalCents={general}
      referralCents={(!balance.isError && balance.data && centsFromUsd(balance.data.referral)) || 0}
      loading={balance.isPending}
      // An answer with no amount in it is a read that failed: the readout says so and offers its retry.
      failed={failed}
      onRetry={() => void balance.refetch()}
      retrying={balance.isFetching}
    />
  );
}
