// Home: the first screen of the Hub. For an account Home saw being onboarded it teaches what Hoody is (one value
// line, the first useful action, how it fits together, first steps); for everyone it shows what needs them (only
// what it has seen), one click to the usual actions, and the cards other pages contribute through their manifests
// (it never imports a page). Home owns the grid, its own cards, the realm/computer-level states (setup, empty, pick
// one) and the setup changes.
import {
  FreePlanAvailability,
  ActionMenu,
  Button,
  ContextLine,
  DashboardPage,
  EmptyState,
  ErrorState,
  Link,
  LinkButton,
  Skeleton,
  Band,
  Row,
  TextButton,
  Widget,
  WidgetList,
  WidgetRow,
  useContributions,
  useGo,
  usePageLink,
  useShellData,
  usePageShortcuts,
  useSearchParam,
  SR_ONLY,
  useStrings,
} from '@kit';
import { hostEnv, useClaimCheck, useCore, useRealms } from '@core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { availabilityLinks } from '../billing/links';
import { links as computers } from '../computers/links';
import { links as guide } from '../guide/links';
import { links as tour } from '../onboarding/links';
import { links as homeLinks } from './links';
import { ownedPoll, useHideChecklist, useOverview, useUnresolved, type HomeComputer, type Overview } from './data';
import { pageFaq } from './faq';
import {
  arrange,
  contextState,
  tileTarget,
  CUSTOMIZE_KEY,
  effectiveSetup,
  fitsTitleKey,
  greetingKey,
  homeMode,
  latchFacts,
  needsItems,
  observesOnboarding,
  offersTour,
  opensTour,
  shouldPoll,
  POLL_MS,
  listedBeyond,
  stepFocus,
  stepsFrom,
  titleOf,
  trySteps,
  startShownFor,
  welcomeOpenAction,
  welcomeVisible,
  widgetKey,
  type Facts,
  type HomeMode,
} from './logic';
import { AskStrip } from './parts/AskStrip';
import { Bands } from './parts/Bands';
import { homeCards, isHomeCard, toContributions, withoutRepeats, type Card, type HomeCard } from './parts/contributions';
import { Customize } from './parts/Customize';
import { EmptyRealm } from './parts/EmptyRealm';
import { ErrorBoundary } from './parts/ErrorBoundary';
import { FirstStepsCard } from './parts/FirstSteps';
import { FitsTogether } from './parts/FitsTogether';
import { NeedsYou } from './parts/NeedsYou';
import { QuickActions } from './parts/QuickActions';
import { RealmsCard } from './parts/RealmsCard';
import { HeldSetup } from './parts/HeldSetup';
import { SetupPanel } from './parts/SetupPanel';
import { ShortcutsCard } from './parts/ShortcutsCard';
import { useWidgetPrefs } from './parts/useWidgetPrefs';
import { Welcome } from './parts/Welcome';
import { WidgetFrame } from './parts/WidgetFrame';
import { usePageTarget } from './parts/usePageTarget';
import { AddWidget, isUrlCard, UrlWidgetCard, useUrlWidgets, type UrlCard } from './widgets';
import { visibleHeaderControl } from './parts/focus';
import h from './parts/home.module.css';
import s from './parts/parts.module.css';
import strings from './strings.en.json';

const InstallApp = lazy(() => import('@shell/install/InstallApp').then((m) => ({ default: m.InstallApp })));

/** Home opened the tour in this page load (tests reset it). */
export const tourOpened = { now: false };

export default function HomePage() {
  const t = useStrings(strings);
  const [setupParam] = useSearchParam('setup');
  const overview = useOverview({ setupAsked: setupParam === '1' });
  const ov = overview.data;
  const { setFlag } = useWidgetPrefs();
  const hour = ov?.hour ?? new Date().getHours();
  const computer = ov?.computers.find((c) => c.id === ov.pickedId);
  const greeting = t(greetingKey(hour));
  const [customizeParam, setCustomize] = useSearchParam('customize');
  const [introParam, setIntro] = useSearchParam('intro');
  const customizing = customizeParam === '1';
  const mode: HomeMode | undefined = ov ? homeMode(ov) : undefined;
  const account = !!ov && !ov.shared;
  // The free-server check's phone step (read, or asked by a running check's poll): its question is the page's one FAQ.
  const check = useClaimCheck();
  const phoneStep = !!ov && (ov.setup === 'checkPhone' || ((ov.setup === 'checkRequired' || ov.setup === 'checkAhead') && check.phone === true));

  // Onboarding is what Home saw (the account's initial setup): stored once, so it outlives the visit that saw it,
  // until the person hides the Welcome.
  const observed = !!ov && !!mode && observesOnboarding({ mode, setup: ov.setupRead, shared: ov.shared });
  useEffect(() => {
    if (observed) setFlag('onboarding');
  }, [observed, setFlag]);
  const onboarding = !!ov && (ov.onboarding || observed);

  // A new account's first computer is still being made: open the tour once (it shows the setup as it is read and what
  // Hoody does, and leads back here). Stored before leaving, so Home never does it twice for the account; and at most
  // once per page load whatever the browser stores (a refused or unreadable store must not send Home there again).
  // The terminal Hub never opens or offers the tour by itself: there the tour is a hand-off to the web Hub, so Home
  // stays put and stores nothing for it. The explicit ways in (the Welcome's tour line, the header link, the command) lead to the hand-off.
  const tourLink = usePageLink('onboarding');
  const tourTarget = usePageTarget('onboarding', tour.page);
  const goTour = useGo();
  const autoTour = hostEnv().browserPage === true;
  const startTour = autoTour && !!ov && !!tourLink && opensTour({ prefsRead: ov.prefsRead === true, shared: ov.shared, toured: ov.toured === true, firstMaking: ov.firstMaking === true });
  useEffect(() => {
    if (!startTour || tourOpened.now) return;
    tourOpened.now = true;
    setFlag('onboarding');
    setFlag('toured');
    goTour(tour.page, { replace: true });
  }, [startTour, setFlag, goTour]);
  // The first computer already runs and Home never opened the tour: no redirect; the Welcome shows for this page load
  // (a short entry: Open and the tour). Stored when shown, so it happens once; Hide closes it even if the store did not hold.
  const offerTour = autoTour && !!ov && !!tourLink && mode === 'ready' && offersTour({ prefsRead: ov.prefsRead === true, shared: ov.shared, toured: ov.toured === true, introHidden: ov.introHidden, firstRunning: ov.firstRunning === true });
  const [tourOffer, setTourOffer] = useState<'none' | 'shown' | 'closed'>('none');
  useEffect(() => {
    if (!offerTour || tourOffer !== 'none') return;
    setTourOffer('shown');
    setFlag('toured');
  }, [offerTour, tourOffer, setFlag]);
  const tourFirst = tourOffer === 'shown';
  const welcome = !!ov && !!mode && welcomeVisible({ account, mode, onboarding, introHidden: ov.introHidden, asked: introParam === '1' || tourFirst });

  // Hide closes the Welcome whatever opened it (the stored onboarding, ?intro=1, or both); focus moves to the
  // header button that opens it again.
  const [refocus, setRefocus] = useState(false);
  const hideWelcome = useCallback(() => {
    setFlag('introHidden');
    setIntro(undefined, { replace: true });
    setTourOffer('closed');
    setRefocus(true);
  }, [setFlag, setIntro]);
  useEffect(() => {
    if (!refocus || welcome) return;
    setRefocus(false);
    // A terminal has no document to search (reading it there is a TERM_GLOBAL trap): its focus engine owns
    // where the keyboard goes once the welcome's Hide button is gone.
    if (hostEnv().browserPage !== true) return;
    // The visible way back: "What is Hoody?", in the header actions on wide screens and under the title on phones.
    visibleHeaderControl('[data-home-reopen] button')?.focus();
  }, [refocus, welcome]);

  const ready = mode === 'ready' || mode === 'pick-one';
  const head = titleOf({ mode, setup: ov?.setup, firstRun: welcome && onboarding && !!computer && mode === 'ready', userName: ov?.userName, computerName: computer?.name, computerRunning: computer?.running, hour });
  const title = t(head.key, { greeting, ...head.params });
  const reread = () => overview.refetch();
  const toggleCustomize = () => setCustomize(customizing ? undefined : '1', { replace: true });
  // Setup draws the Welcome only once its body shows (the setup panel): never over the skeleton or the read error.
  const setupBody = mode !== 'setup' || (!overview.error && !overview.isPending && !!ov?.setup);
  const reopen = ov?.setup !== 'unavailable' && account && setupBody && mode !== 'shared-empty' && !welcome;
  // A session without the Welcome (an access key) still gets a way back to the tour: the header links it.
  const tourEntry = !account && !!tourTarget && !!mode && mode !== 'setup' && mode !== 'shared-empty';

  // On phones "What is Hoody?" stays a labelled control of its own (under the title); only Customize folds into the menu.
  const menu = ready ? [{ id: 'customize', label: t('action.customize'), icon: 'sliders' as const, onAction: toggleCustomize }] : [];

  return (
    <DashboardPage
      // The person orders the cards (Customize): what they see is that order, and so is Tab.
      flow="ordered"
      faq={phoneStep ? { items: pageFaq(t).items } : undefined}
      // On a wide screen Home's column is 1440 px, centred.
      centered
      header={{
        title,
        context: ov ? (
          <>
            <HomeContext ov={ov} computer={computer} />
            {/* On phones "What is Hoody?" sits under the title, labelled, so the title keeps the header's width. */}
            {(reopen || tourEntry) && (
              <span className={s.reopenPhone} data-home-reopen="" data-home-header="">
                {reopen ? (
                  <TextButton icon="info" className={h.touchLink} onPress={() => setIntro('1')}>
                    {t('intro.reopen')}
                  </TextButton>
                ) : tourTarget ? (
                  <LinkButton variant="ghost" size="sm" icon="guide" href={tourTarget.href}>
                    {t('intro.tour')}
                  </LinkButton>
                ) : null}
              </span>
            )}
          </>
        ) : undefined,
        actions: (reopen || ready || tourEntry) && (
          <>
            <span className={s.customizeFull} data-home-header="">
              {(reopen || tourEntry) && (
                <span data-home-reopen="">
                  {reopen ? (
                    <Button variant="ghost" icon="info" onPress={() => setIntro('1')}>
                      {t('intro.reopen')}
                    </Button>
                  ) : tourTarget ? (
                    <LinkButton variant="ghost" icon="guide" href={tourTarget.href}>
                      {t('intro.tour')}
                    </LinkButton>
                  ) : null}
                </span>
              )}
              {ready && (
                <Button variant="ghost" icon="sliders" onPress={toggleCustomize}>
                  {t('action.customize')}
                </Button>
              )}
            </span>
            <span className={s.customizeMenu} data-home-header="">
              {menu.length > 0 && <ActionMenu label={t('action.more')} items={menu} />}
            </span>
          </>
        ),
      }}
      notice={ov ? <Bands bands={ov.bands} onRetry={() => void reread()} /> : undefined}
    >
      {overview.isPending ? (
        ov?.accountEmpty && !ov.shared ? <><Loading /><FreePlanAvailability compact mode="checking" destinations={availabilityLinks} /><HeldSetup /></> : <Loading />
      ) : !ov || !mode ? (
        <section className={s.canvas}>
          {/* A setup send that may have gone through is the account's hold, not the list's: its band and warned Stop
              tracking stay while no read answers (HeldSetup reads the setup locks only; nothing here sends again). */}
          <HeldSetup />
          {/* The list could not be read: nothing else on the page can be said. (With the list read, a failed setup read
              stands in its own place and the rest of the page stays: Body.) */}
          <ErrorState title={t('failed.title')} body={t('failed.body')} error={overview.error} onRetry={() => void reread()} retrying={overview.isFetching} />
        </section>
      ) : (
        <Body ov={ov} mode={mode} welcome={welcome} onHideWelcome={hideWelcome} customizing={customizing} onCustomize={toggleCustomize} onDoneCustomizing={() => setCustomize(undefined, { replace: true })} onReread={reread} setupError={overview.error} retrying={overview.isFetching} />
      )}
    </DashboardPage>
  );
}

function HomeContext({ ov, computer }: { ov: Overview; computer?: HomeComputer }) {
  const t = useStrings(strings);
  const link = usePageLink('computers');
  // The realm's own colour, as the top bar and Your realms show it.
  const realms = useRealms();
  const color = ov.realm.all ? undefined : realms.rows?.find((r) => r.id === ov.realm.id)?.tint || undefined;
  // A page this load serves links inside the Hub; no link (a hidden page) hides the part. (The non-hub branch is a
  // classic link no load gives.)
  const to = (hubHref: string) => (!link ? undefined : link.kind === 'hub' ? hubHref : link.href);
  const state = computer && contextState(computer.displayState);
  return (
    <ContextLine
      realm={{ name: ov.realm.all ? t('context.allRealms') : ov.realm.name, color, href: to(computers.list) }}
      computer={computer && state && { name: computer.name, tone: state.tone, state: t(state.key), href: to(computers.item(computer.handle)) }}
      server={computer?.server ? { name: computer.server, flag: computer.flag, href: to(`${computers.servers}`) } : undefined}
    />
  );
}

function Loading() {
  const t = useStrings(strings);
  return (
    <>
      <span className={SR_ONLY} role="status"> {/* one polite announcement for the whole skeleton; the placeholders say nothing */}
        {t('loading')}
      </span>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <Widget key={i} size={i === 0 ? 'm' : 's'} title="" className={i > 2 ? s.loadMore : undefined}>
          <Skeleton variant="widget" />
        </Widget>
      ))}
    </>
  );
}

interface BodyProps {
  ov: Overview;
  mode: HomeMode;
  welcome: boolean;
  onHideWelcome: () => void;
  customizing: boolean;
  onCustomize: () => void;
  onDoneCustomizing: () => void;
  onReread: () => Promise<boolean>;
  /** Setup only: the setup state could not be read (the rejection), with nothing read before. */
  setupError?: unknown;
  retrying?: boolean;
}

/** Needs you, from reads already made: account sessions only. */
function Needs({ ov, mode }: { ov: Overview; mode: HomeMode }) {
  const waiting = useShellData().botsWaiting;
  // The setup sends are left out in every view: Home's own band (HeldSetup) shows them, with their Stop tracking.
  const { held, sending } = useUnresolved(true, ov.realm, ov.computers);
  const items = useMemo(
    () => needsItems({ botsWaiting: mode === 'setup' ? undefined : waiting, computers: ov.computers, held, sending }),
    [waiting, ov.computers, held, sending, mode],
  );
  return <NeedsYou items={items} realm={ov.realm} />;
}

function Body({ ov, mode, welcome, onHideWelcome, customizing, onCustomize, onDoneCustomizing, onReread, setupError, retrying }: BodyProps) {
  const t = useStrings(strings);
  // The dashboard's own state (a hidden checklist, latched milestones) is the shown account's: keyed by its id, not by a
  // display name two accounts may share.
  const shownAccount = useCore().account ?? '';
  const account = !ov.shared;
  if (mode === 'shared-empty') return <EmptyShared ov={ov} />;
  const needs = account ? <Needs ov={ov} mode={mode} /> : null;
  // A setup send that may have gone through outlives the setup panel (a retry that ran makes a computer): outside
  // setup its band stands here, so its Stop tracking stays reachable. The setup panel holds it in setup. A shared
  // session draws none (HeldSetup: no account state and no setup action there).
  const heldSetup = <HeldSetup />;
  // The state's own control comes first (SetupPanel, the chooser), Needs you right after it.
  if (mode === 'setup')
    return <Setup key={shownAccount} ov={ov} onReread={onReread} needs={needs} welcome={welcome} onHideWelcome={onHideWelcome} error={setupError} retrying={retrying} />;
  return (
    <>
      {mode === 'pick-one' && <PickOne ov={ov} />}
      {heldSetup}
      {needs}
      {/* The list was read and the account's setup state was not (a named realm with no computers): the error says
          so in its own place, with what the server answered behind Details, and every card stays. */}
      {setupError ? (
        <Band tone="warn" error={setupError} actions={<TextButton onPress={() => void onReread()} busy={retrying}>{t('setup.capacity.again')}</TextButton>}>
          {t('setupFailed.title')}
        </Band>
      ) : null}
      {ov.replacement && <FreePlanAvailability compact mode="replacing" onRefresh={onReread} />}
      {ov.reserved && <FreePlanAvailability compact mode="paidReserved" onRefresh={onReread} />}
      {mode === 'empty-realm' && <EmptyRealm realm={ov.realm} />}
      <Dashboard key={`${shownAccount}|${ov.realm.id}`} ov={ov} mode={mode} welcome={welcome} onHideWelcome={onHideWelcome} customizing={customizing} onCustomize={onCustomize} onDoneCustomizing={onDoneCustomizing} />
    </>
  );
}

function EmptyShared({ ov }: { ov: Overview }) {
  const t = useStrings(strings);
  return (
    <section className={s.canvas}>
      <EmptyState icon="computer" title={ov.realm.all ? t('shared.emptyAll') : t('shared.empty')} body={t('shared.emptyBody')} />
    </section>
  );
}

/** The all-realms account with no computer: provisioning polls until the first computer shows up; the Welcome (map
 *  only: no computer to place or open) and how Hoody fits together sit right under the setup panel (whose
 *  own control stays first). */
function Setup({ ov, onReread, needs, welcome, onHideWelcome, error, retrying }: { ov: Overview; onReread: () => Promise<boolean>; needs: ReactNode; welcome: boolean; onHideWelcome: () => void; error?: unknown; retrying?: boolean }) {
  const t = useStrings(strings);
  // Answered checks so far. A check is armed only after the last one answered: a read that fails stops them (the
  // panel then offers Check again, and an answered Check again starts them again).
  const [polls, setPolls] = useState(0);
  const [halted, setHalted] = useState(false);
  const [redeemed, setRedeemed] = useState(false);
  const receipt = redeemed && <Band tone="neutral">{t('setup.redeemed')}</Band>;
  // No read setup state is never "being prepared": the page shows the skeleton or the read error before this, and
  // anything else lands on the read error with Try again.
  const kind = ov.setup;
  const guideLink = usePageTarget('guide', guide.guide);
  // A computer that is the account's and on its way (ov.setupComing) is checked for often at first, then slowly, until
  // about an hour after the claim was seen; then the checks stop and the panel offers Check again. It is never shown
  // as stalled: nothing here needs a new setup.
  const coming = ov.setupComing === true;
  const since = ov.setupComingSince;
  // The latest onReread, read when the timer fires: a new function on each draw must not start the wait over (a page
  // that draws again more often than the wait would never check).
  const rereadRef = useRef(onReread);
  rereadRef.current = onReread;
  const over = coming && since !== undefined && Date.now() - since >= ownedPoll.untilMs;
  useEffect(() => {
    if (!kind || halted || over || !(coming || shouldPoll(kind, polls))) return;
    let live = true;
    const timer = setTimeout(() => {
      void rereadRef.current().then((ok) => {
        if (!live) return;
        if (ok) setPolls((n) => n + 1);
        else setHalted(true);
      });
    }, coming ? (polls < ownedPoll.max ? ownedPoll.ms : ownedPoll.slowMs) : POLL_MS);
    return () => { live = false; clearTimeout(timer); };
  }, [kind, polls, coming, halted, over]);
  // Check again from the panel: a read that answers starts the checks again.
  const recheck = useCallback(async () => {
    const ok = await rereadRef.current();
    if (ok) { setHalted(false); setPolls((n) => n + 1); }
    return ok;
  }, []);
  // The setup state could not be read: the read error stands where the panel would (with what the server answered
  // behind Details when it is a rejection), and the rest of the setup page stays: how Hoody fits together reads no
  // setup state, so one failed read does not empty the page.
  const shown = kind ? (coming ? kind : effectiveSetup(kind, polls)) : undefined;
  const availability = shown === 'unavailable' || shown === 'owned' || shown === 'paidReserved' || shown === 'replacing';
  return (
    <>
      {receipt}
      {availability ? (
        <>
          <FreePlanAvailability home={shown === 'unavailable'} destinations={availabilityLinks} onRefresh={recheck}
            mode={ov.setupPreparing ? 'preparing' : shown === 'owned' && ov.setupRoom === 'none' ? 'full' : shown} />
          <HeldSetup />
        </>
      ) : shown ? (
        <SetupPanel unknown={ov.setupUnknown} unknownError={ov.setupError} onRedeemed={() => setRedeemed(true)} canStart={ov.setupCanStart} inviteAllowed={ov.setupInviteAllowed} kind={shown} room={ov.setupRoom ?? null} releaseAt={ov.setupReleaseAt} deniedReason={ov.setupDeniedReason} refusedMessage={ov.setupRefusedMessage} ageSec={ov.setupAgeSec ?? 0} polls={polls} since={coming ? since : undefined} stopped={halted || over} onReread={recheck} onRestart={() => { setPolls(0); setHalted(false); }} />
      ) : (
        <section className={s.canvas}>
          <ErrorState title={t('setupFailed.title')} body={t('setupFailed.body')} error={error ?? undefined} onRetry={() => void onReread()} retrying={retrying} />
          <FreePlanAvailability compact mode="unknown" destinations={availabilityLinks} />
          {/* No panel to hold it: a setup send that may have gone through keeps its band and its Stop tracking. */}
          <HeldSetup />
        </section>
      )}
      {needs}
      {availability ? (
        guideLink && <Link variant="nav" href={guideLink.href} iconEnd="arrow-right">{t('intro.guide')}</Link>
      ) : (
        <>
          {shown && welcome && <Welcome openAction="none" onHide={onHideWelcome} />}
          <Widget size="l" fit>
            <div className={h.fitsBody}>
              <FitsTogether titleKey={shown ? fitsTitleKey(shown) : 'intro.title'} headingId="home-fits-setup" />
              {/* Waiting's panel already leads with the Guide: one link to it per screen. */}
              {guideLink && shown !== 'waiting' && (
                <div>
                  <Link variant="nav" className={h.touchLink} href={guideLink.href} iconEnd="arrow-right">
                    {t('intro.guide')}
                  </Link>
                </div>
              )}
            </div>
          </Widget>
        </>
      )}
    </>
  );
}

/** Pick-one's chooser: each computer opens its own place; with no Computers page in this load there is nothing to
 *  choose with here. */
function PickOne({ ov }: { ov: Overview }) {
  const t = useStrings(strings);
  const link = usePageLink('computers');
  const list = tileTarget(link, computers.list);
  // No computer to offer (the part of a long list Home read holds none of this realm's): the card says why and leads
  // to Computers, which reads the whole list. It never asks to choose among nothing.
  const far = listedBeyond(ov);
  const openOnly = !!list && (list.asPage || far);
  return (
    <Widget
      size="l"
      fit
      title={t('pick.title')}
      description={far ? t('pick.far', { realm: ov.realm.all ? t('context.allRealms') : ov.realm.name }) : t('pick.body')}
      viewAll={list && !openOnly ? { href: list.href, label: t('pick.all'), end: true } : undefined}
    >
      {list && (
        openOnly ? (
          <Row>
            <LinkButton variant="primary" iconEnd="arrow-right" href={list.href}>
              {t('intro.openPage')}
            </LinkButton>
          </Row>
        ) : (
          <WidgetList label={t('pick.title')}>
            {ov.computers.slice(0, 6).map((c) => {
              const st = contextState(c.displayState);
              const place = c.server || [c.city, c.country].filter(Boolean).join(', ') || undefined;
              return (
                <WidgetRow
                  key={c.id}
                  tone={st.tone}
                  label={c.name}
                  href={tileTarget(link, computers.item(c.handle))?.href ?? list.href}
                  meta={place}
                />
              );
            })}
          </WidgetList>
        )
      )}
    </Widget>
  );
}

interface DashboardProps {
  ov: Overview;
  mode: HomeMode;
  welcome: boolean;
  onHideWelcome: () => void;
  customizing: boolean;
  onCustomize: () => void;
  onDoneCustomizing: () => void;
}

function Dashboard({ ov, mode, welcome, onHideWelcome, customizing, onCustomize, onDoneCustomizing }: DashboardProps) {
  const t = useStrings(strings);
  const go = useGo();
  const hide = useHideChecklist();
  const realms = useRealms();
  const setRealm = useShellData().setRealm;
  const { prefs, hide: hideWidget, show, move, moveTo, reset } = useWidgetPrefs();
  const web = useUrlWidgets();
  // Hidden here at once on Hide, and whenever the stored preference says so: it may load after the first render, or
  // another tab may hide the list while this one is open.
  const [hidHere, setHiddenChecklist] = useState(false);
  const hiddenChecklist = hidHere || ov.checklistHidden;
  const latched = useRef<Facts>(ov.facts);
  latched.current = latchFacts(latched.current, ov.facts);
  const steps = stepsFrom(latched.current, ov.factsFailed);
  const computer = ov.computers.find((c) => c.id === ov.pickedId);
  const account = !ov.shared;
  const hasComputer = ov.computers.length > 0;
  const tries = trySteps({ hasComputer: !!computer });

  // Home's own cards join the page cards: one order, one Customize list, one DOM (= keyboard) order.
  const { widgets } = useContributions();
  const cards = useMemo<(Card | UrlCard)[]>(
    () => [
      ...toContributions(withoutRepeats(widgets, mode, listedBeyond(ov))),
      ...web.cards,
      ...homeCards(
        {
          actions: account,
          // Only a milestone known to be open earns the card; an empty realm's own card already offers a computer.
          steps: account && mode !== 'empty-realm' && !welcome && !hiddenChecklist && steps.some((x) => !x.done && !x.unknown),
          realms: account && !!setRealm && (realms.rows?.length ?? 0) >= 2,
          keys: true,
        },
        t,
      ),
    ],
    // `steps` is rebuilt every render; its done flags are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [widgets, web.cards, account, mode, ov.computers.length, ov.listWhole, welcome, hiddenChecklist, steps.map((x) => `${x.id}${x.done}${x.unknown}`).join(), setRealm, realms.rows?.length, t],
  );
  const { all, shown } = arrange(cards, prefs);
  // The one-time offer belongs to this browser, outside the account's saved dashboard order.
  const displayCards = account && !welcome && !customizing && hostEnv().browserPage ? ['install' as const, ...shown] : shown;
  // One primary per screen: Open leads unless another control holds it. A stopped or paused computer gets its Start or
  // Resume as the primary on the Your computer card (when that card is shown), and with every card hidden Customize is
  // the way back.
  const startShown = startShownFor({ widgetShown: shown.some((item) => item.key === widgetKey('computers', 'your-computer')), computer });
  const openAction = welcomeOpenAction({ mode, computer, emptyDashboard: shown.length === 0 && !customizing, startShown });
  const hiddenKeys = new Set(prefs.hidden);
  const gridRef = useRef<HTMLDivElement>(null);

  // C opens Customize; the shell skips it while typing or with a dialog or menu open.
  usePageShortcuts([{ key: CUSTOMIZE_KEY, label: t('customize.key'), run: () => go(homeLinks.customize) }]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"]')) return;
    const links = Array.from(gridRef.current?.querySelectorAll<HTMLElement>('header a[href]') ?? []);
    const current = links.indexOf(target);
    if (current < 0 && !['ArrowRight', 'ArrowDown'].includes(e.key)) return;
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    // Only a key pressed on a card's header link moves between cards; arrows elsewhere keep their own meaning.
    if (current < 0 && !target.closest('header')) return;
    const next = stepFocus(current, links.length, e.key);
    if (next >= 0) {
      e.preventDefault();
      links[next]?.focus();
    }
  };

  const own = (card: HomeCard): ReactNode => {
    switch (card.id) {
      case 'actions':
        return <QuickActions key={card.key} hasComputer={hasComputer} title={card.title} />;
      case 'steps':
        return (
          <FirstStepsCard
            key={card.key}
            steps={steps}
            tries={tries}
            computer={computer}
            onHide={() => {
              setHiddenChecklist(true);
              hide.mutate();
            }}
          />
        );
      case 'realms':
        return <RealmsCard key={card.key} title={card.title} />;
      case 'keys':
        return <ShortcutsCard key={card.key} title={card.title} />;
      default:
        return null;
    }
  };

  return (
    <div className={s.keys} ref={gridRef} onKeyDown={onKeyDown} role="presentation">
      {welcome && (
        <Welcome
          openAction={openAction}
          computer={mode === 'ready' ? computer : undefined}
          onHide={onHideWelcome}
        />
      )}
      {!welcome && computer && account && <AskStrip name={computer.name} fleet={ov.listWhole && !ov.bands.offline && !ov.bands.stale && !ov.bands.partial ? ov.computers : undefined} state={computer.running ? 'running' : computer.state === 'starting' ? 'starting' : computer.displayState === 'stopped' ? 'stopped' : 'down'} />}
      {customizing && (
        <Customize
          all={all}
          hiddenKeys={hiddenKeys}
          onToggle={(key, on) => (on ? show(key) : hideWidget(key))}
          onMove={(key, delta) => move(all, key, delta)}
          onMoveTo={(key, to) => moveTo(all, key, to)}
          add={<AddWidget onAdd={web.add} full={web.full} realmKnown={web.realmKnown} />}
          onReset={reset}
          isDefault={prefs.order.length === 0 && prefs.hidden.length === 0}
          onDone={onDoneCustomizing}
        />
      )}
      {displayCards.map((item) => {
        if (item === 'install') return (
          <ErrorBoundary key="install" fallback={() => null}>
            <Suspense fallback={null}><InstallApp placement="home" /></Suspense>
          </ErrorBoundary>
        );
        if (isUrlCard(item)) return <UrlWidgetCard key={item.key} card={item} web={web} onHide={hideWidget} />;
        return isHomeCard(item) ? own(item) : <WidgetFrame key={item.key} item={item} />;
      })}
      {shown.length === 0 && !customizing && (
        <section className={s.canvas}>
          {/* No card at all is every card hidden (Shortcuts is always offered): say so, with the way back. */}
          <EmptyState
            icon="home"
            title={t('widget.empty')}
            body={t('widget.emptyBody')}
            action={
              <Button variant="primary" icon="sliders" onPress={onCustomize}>
                {t('action.customize')}
              </Button>
            }
          />
        </section>
      )}
    </div>
  );
}
