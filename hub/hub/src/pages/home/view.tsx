// Home: the first screen of the Hub. For an account Home saw being onboarded it teaches what Hoody is (one value
// line, the first useful action, how it fits together) and names its three first steps (Start here); for everyone it shows what needs them (only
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
  WidgetFootprint,
  WidgetList,
  WidgetRow,
  askOn,
  useContributions,
  useGo,
  usePageLink,
  useShellData,
  usePageShortcuts,
  useSearchParam,
  SR_ONLY,
  useStrings,
  useThemeLayout,
} from '@kit';
import { hostEnv, startingWaitMs, useAnyBot, useClaimCheck, useCore, useRealms } from '@core';
import { Fragment, lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Block, BlockAt, Blocks } from '@kit';
import { availabilityLinks } from '../billing/links';
import { links as computers } from '../computers/links';
import { HomeTile, HomeTiles, homeTilesHands, type HomeTilesHands } from '../dashboards/links';
import { links as guide } from '../guide/links';
import { BuyServer, links as tour, useOfferWays, useOnSale } from '../onboarding/links';
import { links as homeLinks } from './links';
import { ownedPoll, useOverview, useRetrySetup, useUnresolved, type HomeComputer, type Overview } from './data';
import { pageFaq } from './faq';
import {
  arrange,
  arrangementIsDefault,
  DEFAULT_PREFS,
  contextState,
  tileTarget,
  CUSTOMIZE_KEY,
  effectiveSetup,
  fitsTitleKey,
  greetingKey,
  homeMode,
  needsItems,
  observesOnboarding,
  offersTour,
  opensTour,
  shouldPoll,
  POLL_MS,
  listedBeyond,
  stepFocus,
  titleOf,
  startShownFor,
  welcomeOpenAction,
  welcomeVisible,
  widgetKey,
  type HomeMode,
} from './logic';
import { AskStrip } from './parts/AskStrip';
import {
  blockOfCard,
  cardsSequence,
  FULL_LEAD,
  isCardBlock,
  isPinned,
  leadOrder,
  pinnedInCards,
  spotOf,
  stateEntries,
  themeCards,
  themeSize,
  urlWidgetBlock,
  type Entry,
  type HomeScreen,
  type HomeTemplate,
} from './parts/arrangement';
import { Bands } from './parts/Bands';
import { HomeComposed, type PageParts } from './parts/HomeComposed';
import { useHomeArrangement, type HomeTheme } from './parts/useHomeArrangement';
import { homeCards, isHomeCard, QuietRows, toContributions, withoutRepeats, type Card, type HomeCard } from './parts/contributions';
import { Customize } from './parts/Customize';
import { EmptyRealm } from './parts/EmptyRealm';
import { ErrorBoundary } from './parts/ErrorBoundary';
import { FitsTogether } from './parts/FitsTogether';
import { cardFootprints, useHomeFootprints } from './parts/footprints';
import { NeedsYou } from './parts/NeedsYou';
import { QuickActions } from './parts/QuickActions';
import { RealmsCard } from './parts/RealmsCard';
import { ClaimOutcome, HeldSetup } from './parts/HeldSetup';
import { AfterSetup, SetupPanel } from './parts/SetupPanel';
import { ShortcutsCard } from './parts/ShortcutsCard';
import { StarOffer } from './parts/StarOffer';
import { startHidden } from './parts/start';
import { StartHere } from './parts/StartHere';
import { claimOf, startHoldsPrimary, useStart, type StartCard } from './parts/useStart';
import { useWidgetPrefs } from './parts/useWidgetPrefs';
import { Welcome } from './parts/Welcome';
import { WidgetFrame } from './parts/WidgetFrame';
import { usePageTarget } from './parts/usePageTarget';
import { AddWidget, isUrlCard, UrlWidgetCard, useUrlWidgets, type UrlCard } from './widgets';
import { focusIn, pageTitle, visibleHeaderControl } from './parts/focus';
import h from './parts/home.module.css';
import s from './parts/parts.module.css';
import strings from './strings.en.json';

const InstallApp = lazy(() => import('@shell/install/InstallApp').then((m) => ({ default: m.InstallApp })));

/** Home opened the tour in this page load (tests reset it). */
export const tourOpened = { now: false };

/** Whether Home shows the computers with the chosen one open (stage/). Off (28 December 2026): Home has its Ask box, what needs you and
 *  the cards one below the other. Nothing of stage/ is loaded or drawn while this is false. */
const SHOW_STAGE: boolean = false;
/** The computers with the chosen one open (stage/): a web page's part alone, so a terminal never loads its code or its reads. */
const loadStage = () => import('./stage/Stage');
const Stage = lazy(() => loadStage().then((m) => ({ default: m.Stage })));
const NowLine = lazy(() => loadStage().then((m) => ({ default: m.NowLine })));
const CardsHead = lazy(() => loadStage().then((m) => ({ default: m.CardsHead })));

export default function HomePage() {
  const t = useStrings(strings);
  const [setupParam] = useSearchParam('setup');
  const overview = useOverview({ setupAsked: setupParam === '1' });
  const ov = overview.data;
  const { prefs, status: prefsStatus, setFlag } = useWidgetPrefs();
  const hour = ov?.hour ?? new Date().getHours();
  const computer = ov?.computers.find((c) => c.id === ov.pickedId);
  const greeting = t(greetingKey(hour));
  const [customizeParam, setCustomize] = useSearchParam('customize');
  const [introParam, setIntro] = useSearchParam('intro');
  const customizing = customizeParam === '1';
  const mode: HomeMode | undefined = ov ? homeMode(ov) : undefined;
  const account = !!ov && !ov.shared;
  // A theme's Home arrangement (none in the default Hub: then Home draws as it always did). Setup mode draws the setup
  // screen, everything else (the skeleton and the read error too) the dashboard screen.
  const theme = useHomeArrangement();
  const screen: HomeScreen = mode === 'setup' ? 'setup' : 'dashboard';
  const themed = theme?.arrangement[screen] ? theme : undefined;
  // The stage: on a web page, in the Hub's own arrangement, with a computer to show. Everything else keeps its own screen.
  const web = hostEnv().browserPage === true;
  const staged = SHOW_STAGE && web && !themed && !!ov && ov.computers.length > 0 && (mode === 'ready' || mode === 'pick-one');
  useEffect(() => { if (SHOW_STAGE && web && !themed) void loadStage().catch(() => undefined); }, [web, themed]);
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
  // It waits until Start here is through or hidden: one card at a time says what to do first.
  const [startOpen, setStartOpen] = useState<boolean>();
  const offerTour = startOpen === false && autoTour && !!ov && !!tourLink && mode === 'ready' && offersTour({ prefsRead: ov.prefsRead === true, shared: ov.shared, toured: ov.toured === true, introHidden: ov.introHidden, firstRunning: ov.firstRunning === true });
  const [tourOffer, setTourOffer] = useState<'none' | 'shown' | 'closed'>('none');
  useEffect(() => {
    if (!offerTour || tourOffer !== 'none') return;
    setTourOffer('shown');
    setFlag('toured');
  }, [offerTour, tourOffer, setFlag]);
  const tourFirst = tourOffer === 'shown';
  const welcomeDue = !!ov && !!mode && welcomeVisible({ account, mode, onboarding, introHidden: ov.introHidden, asked: introParam === '1' || tourFirst });
  // By itself the Welcome never stands under an open Start here; "What is Hoody?" in the header opens it any time. The
  // setup screen keeps its own order (its Welcome explains Hoody while the server is made).
  const welcomeWaits = welcomeDue && introParam !== '1' && mode !== 'setup' && startOpen !== false;
  const welcome = welcomeDue && !welcomeWaits;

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
  const head = titleOf({ mode, setup: ov?.setup, firstRun: welcomeDue && onboarding && !!computer && mode === 'ready', userName: ov?.userName, computerName: computer?.name, computerRunning: computer?.running, hour });
  const title = t(head.key, { greeting, ...head.params });
  const reread = () => overview.refetch();
  const toggleCustomize = () => setCustomize(customizing ? undefined : '1', { replace: true });
  // Setup draws the Welcome only once its body shows (the setup panel): never over the skeleton or the read error.
  const setupBody = mode !== 'setup' || (!overview.error && !overview.isPending && !!ov?.setup);
  // A design whose bar leaves the realm and the computer out, and whose Home holds the person's own tiles alone, has none of
  // it in Home's head either, nor the way to the tour: whoever asked for so little gets their name and what they asked for. With
  // any of the Hub's cards there the head keeps the line, since those cards are of that realm and computer.
  const bar = useThemeLayout();
  const quiet = bar.quiet === true && themed?.arrangement.dashboard !== undefined && !themed.arrangement.dashboard.cards.some((c) => isCardBlock(c.block));
  const reopen = !quiet && ov?.setup !== 'unavailable' && account && setupBody && mode !== 'shared-empty' && !welcome;
  // A session without the Welcome (an access key) still gets a way back to the tour: the header links it.
  const tourEntry = !quiet && !account && !!tourTarget && !!mode && mode !== 'setup' && mode !== 'shared-empty';

  // Customize is the person's (it beats the theme); under a designer preview nothing may be stored, so it is not offered.
  // Nor in the head of such a quiet Home: there is no card of the Hub to arrange. Search and its key still open it.
  const canCustomize = ready && !theme?.preview && !quiet;
  // On phones "What is Hoody?" stays a labelled control of its own (under the title); only Customize folds into the menu.
  const menu = canCustomize ? [{ id: 'customize', label: t('action.customize'), icon: 'sliders' as const, onAction: toggleCustomize }] : [];

  // The star button: only while the person waits for a free server (the setup panel says so: calm) and is known
  // to pay for nothing, until its link or the Welcome panel's was followed once (Home's preference, which sign-out purges:
  // once per sign-in in this browser). Drawn once all of that is known, so it never flashes up and goes. None in a
  // terminal: the Welcome panel has its link.
  const [calm, setCalm] = useState(false);
  const star = calm && ov?.nothingPaid === true && hostEnv().browserPage === true && prefsStatus !== 'loading' && prefsStatus !== 'locked' && prefs.starHidden !== true;
  // The button goes with its press: the keyboard's place moves to the title beside it.
  const starFollowed = () => {
    setFlag('starHidden');
    pageTitle()?.focus({ preventScroll: true });
  };
  // It also goes by itself, when the state changes. If the keyboard was on it, the same title takes it: once the new page
  // stands (the header may be a new one), and only if nothing on that page took the focus itself.
  const starHeldFocus = useRef(false);
  const starGoing = useCallback(() => {
    if (focusIn('[data-star-button]')) starHeldFocus.current = true;
  }, []);
  useLayoutEffect(() => {
    if (!starHeldFocus.current) return;
    starHeldFocus.current = false;
    if (!focusIn('body *')) pageTitle()?.focus({ preventScroll: true });
  });

  const parts: PageParts = {
    faq: phoneStep ? { items: pageFaq(t).items } : undefined,
    header: {
        title,
        context: ov && !quiet ? (
          <>
            {/* An empty line keeps the place until the sentence is there. */}
            {staged ? <Suspense fallback={<span><br /></span>}><NowLine ov={ov} /></Suspense> : <HomeContext ov={ov} computer={computer} />}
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
        actions: (star || reopen || canCustomize || tourEntry) && (
          <>
            {/* First: it grows to its number, and goes, on the free side, so the controls after it keep their place. */}
            {star && <StarOffer onFollowed={starFollowed} onGoing={starGoing} />}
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
              {canCustomize && (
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
    },
    bands: ov ? <Bands bands={ov.bands} onRetry={() => void reread()} /> : undefined,
  };
  const checking = !!ov?.accountEmpty && !ov.shared;
  const listError = <ListError error={overview.error} onRetry={() => void reread()} retrying={overview.isFetching} />;
  const body = ov && mode && (
    <Body ov={ov} mode={mode} theme={themed} staged={staged} parts={parts} welcome={welcome} welcomeWaits={welcomeWaits} onStartOpen={setStartOpen} onHideWelcome={hideWelcome} customizing={customizing && !theme?.preview} onCustomize={toggleCustomize} onDoneCustomizing={() => setCustomize(undefined, { replace: true, gone: true })} onReread={reread} setupError={overview.error} retrying={overview.isFetching} onCalm={setCalm} />
  );

  if (themed?.arrangement.dashboard && (overview.isPending || !body)) {
    // Under a theme the skeleton and the read error are its required blocks: moved or resized, never left out.
    const block = overview.isPending ? 'home.loading' : 'home.error';
    const node = overview.isPending ? <LoadingParts checking={checking} one /> : listError;
    const at = stateEntries(themed.arrangement.dashboard, 'dashboard', [block]);
    return <HomeComposed theme={themed} screen="dashboard" parts={parts} lead={at.lead} cards={at.cards} blocks={{ [block]: stateBlock(node, overview.isPending ? <LoadingParts checking={checking} /> : undefined) }} />;
  }
  if (themed && body) return body;
  return (
    <DashboardPage
      // The person orders the cards (Customize): what they see is that order, and so is Tab.
      flow="ordered"
      faq={phoneStep ? { items: pageFaq(t).items } : undefined}
      // On a wide screen Home's column is 1440 px, centred; with the stage it takes the width it can use.
      centered
      className={staged ? s.staged : undefined}
      header={parts.header}
      notice={ov ? <Bands bands={ov.bands} onRetry={() => void reread()} /> : undefined}
    >
      {overview.isPending ? <LoadingParts checking={checking} /> : body || listError}
    </DashboardPage>
  );
}

/** The skeleton (with, for an account with no computer yet, the availability check and the held setup). `one`: a single
 *  placeholder card (the skeleton in a theme's lead, or at a theme's size). */
function LoadingParts({ checking, one = false }: { checking: boolean; one?: boolean }) {
  return checking ? <><Loading one={one} /><FreePlanAvailability compact mode="checking" destinations={availabilityLinks} /><HeldSetup /></> : <Loading one={one} />;
}

/** The list could not be read: nothing else on the page can be said. (With the list read, a failed setup read stands in
 *  its own place and the rest of the page stays: Body.) */
function ListError({ error, onRetry, retrying }: { error: unknown; onRetry: () => void; retrying: boolean }) {
  const t = useStrings(strings);
  return (
    <section className={s.canvas}>
      {/* A setup send that may have gone through is the account's hold, not the list's: its band and warned Stop
          tracking stay while no read answers (HeldSetup reads the setup locks only; nothing here sends again). */}
      <HeldSetup />
      <ErrorState title={t('failed.title')} body={t('failed.body')} error={error} onRetry={onRetry} retrying={retrying} />
    </section>
  );
}

/** A state block of a theme's screen: in the lead as it is; among the cards one grid item, spanning the tracks of its
 *  size (catalogue STATE_SIZES m, l, xl: home.module.css .stateSpan), its contents drawn at their own size. `inGrid`:
 *  what it draws as a grid item at the row's width (the skeleton's six cards), when that differs. */
function stateBlock(node: ReactNode, inGrid?: ReactNode): Block {
  return {
    node: (at: BlockAt) => {
      const span = at.slot === 'cards' && (at.size === 'm' || at.size === 'l' || at.size === 'xl') ? at.size : undefined;
      if (!span) return at.slot === 'cards' && inGrid !== undefined ? inGrid : node;
      return (
        <div className={h.stateSpan} data-span={span}>
          <WidgetFootprint.Provider value={undefined}>{node}</WidgetFootprint.Provider>
        </div>
      );
    },
  };
}

const NO_TILE_IDS: readonly string[] = [];

interface DashboardScreenArgs {
  tpl: HomeTemplate;
  /** Body's lead blocks by id (null: nothing to say now). */
  lead: ReadonlyMap<string, ReactNode>;
  startNode: ReactNode;
  welcomeNode: ReactNode;
  askNode: ReactNode;
  installNode: ReactNode;
  /** "Every card is hidden", with the way back; false while a card shows. */
  emptyNode: ReactNode;
  cardNode: (card: Card | UrlCard) => ReactNode;
  /** Every card in the effective order, and the ones that do not show. */
  all: readonly (Card | UrlCard)[];
  hiddenKeys: ReadonlySet<string>;
  offerInstall: boolean;
  /** The theme's own tiles: placed among the cards like a pinned block, never in Customize. */
  tileIds: readonly string[];
  /** Hands each tile what the one host beside the screen draws for it. */
  hands: HomeTilesHands;
}
/** The place of a tile while its code is on its way. */
const TILE_WAITS = <Widget title=""><Skeleton variant="widget" /></Widget>;

/** The theme's dashboard screen as the person adjusted it: the lead in the theme's order (the required blocks it left
 *  out back at FULL's place), then the shown cards in the effective order with the blocks the theme pins among them
 *  (the install offer, a state block it moved there) after their anchor cards, each at the theme's size. Customize is a
 *  drawer and needs no place (Dashboard draws it beside the screen). The "every card hidden" note has no block in the
 *  catalogue yet: the last lead block draws it after itself, else the install offer before itself (which loads late and
 *  would push it down). `notePlaced` is false where the screen has neither: Dashboard draws the note under it then. */
function dashboardScreen(a: DashboardScreenArgs): { lead: Entry[]; cards: Entry[]; blocks: Blocks; notePlaced: boolean } {
  const lead = new Map<string, ReactNode>(a.lead);
  lead.set('home.start', a.startNode || null);
  lead.set('home.welcome', a.welcomeNode || null);
  lead.set('home.ask', a.askNode || null);
  const blocks: Record<string, Block> = {};
  const ids = leadOrder(a.tpl, 'dashboard').filter((id) => lead.get(id) != null);
  const last = ids.at(-1);
  // Every block in one shape, with or without the note: hiding the last card must not build a block anew (a half-typed ask).
  for (const id of ids) blocks[id] = stateBlock(<>{lead.get(id)}{id === last ? a.emptyNode : null}</>);
  const leadEntries = ids.map((block): Entry => ({ block, size: 'default' }));
  const tileOf = (block: string): string | undefined => a.tileIds.find((id) => block === `home.${id}`);
  const pinned = pinnedInCards(a.tpl, isCardBlock).filter((p) => (p.block === 'home.install' ? a.offerInstall : tileOf(p.block) !== undefined || lead.get(p.block) != null));
  const cards: Entry[] = [];
  // The one host of all tiles comes with the first of them; it draws only their questions.
  const first = pinned.find((p) => tileOf(p.block) !== undefined)?.block;
  for (const x of cardsSequence<Card | UrlCard>(a.all, (k) => !a.hiddenKeys.has(k), pinned)) {
    if (isPinned(x)) {
      const tile = tileOf(x.block);
      blocks[x.block] = tile !== undefined ? { node: () => <Suspense fallback={TILE_WAITS}>{x.block === first && <HomeTiles hands={a.hands} />}<HomeTile id={tile} hands={a.hands} /></Suspense> } : x.block === 'home.install' ? { node: () => <>{last === undefined ? a.emptyNode : null}{a.installNode}</> } : stateBlock(lead.get(x.block));
      if (x.block !== 'home.install') cards.push({ block: x.block, size: x.size });
      continue;
    }
    const block = isUrlCard(x) ? urlWidgetBlock(x.id) : blockOfCard(x.key);
    blocks[block] = { node: () => a.cardNode(x) };
    cards.push({ block, size: themeSize(a.tpl, x.key) ?? 'default' });
  }
  // The install offer comes after every card wherever the theme names it: it loads late and would push them down.
  const install = pinned.find((p) => p.block === 'home.install');
  if (install) cards.push({ block: install.block, size: install.size });
  return { lead: leadEntries, cards, blocks, notePlaced: last !== undefined || install !== undefined };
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

function Loading({ one = false }: { one?: boolean }) {
  const t = useStrings(strings);
  return (
    <>
      <span className={SR_ONLY} role="status"> {/* one polite announcement for the whole skeleton; the placeholders say nothing */}
        {t('loading')}
      </span>
      {(one ? [0] : [0, 1, 2, 3, 4, 5]).map((i) => (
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
  /** A theme's Home arrangement with a template for this screen, and the page's own parts (the header, the bands, the
   *  question) its screen draws. Undefined in the default Hub: then HomePage draws the page and Body only its contents. */
  theme?: HomeTheme;
  /** The computers stand on the page with the chosen one open (stage/). */
  staged: boolean;
  parts: PageParts;
  welcome: boolean;
  /** The Welcome is due and waits for Start here: the install offer waits too, the Ask box stands under the open card. */
  welcomeWaits: boolean;
  /** Dashboard only: whether Start here is on the screen (undefined: not known yet). */
  onStartOpen: (open: boolean | undefined) => void;
  onHideWelcome: () => void;
  customizing: boolean;
  onCustomize: () => void;
  onDoneCustomizing: () => void;
  onReread: () => Promise<boolean>;
  /** Setup only: the setup state could not be read (the rejection), with nothing read before. */
  setupError?: unknown;
  retrying?: boolean;
  /** Setup only: whether the setup panel shows a calm state (the header's star button). */
  onCalm: (calm: boolean) => void;
}

/** A theme's screen as Home hands it to the kit: the screen's template and the page's parts. */
interface Themed {
  theme: HomeTheme;
  tpl: HomeTemplate;
  parts: PageParts;
}

/** Needs you, from reads already made: account sessions only. `rows`: a theme's screen has no place of its own for the
 *  rows other pages put on Home, so there they stand under it; the default screen draws them under the Ask box. */
function Needs({ ov, mode, rows, asked = 0 }: { ov: Overview; mode: HomeMode; rows: boolean; /** The Bots whose own question stands open beside the line: it counts the others. */ asked?: number }) {
  const all = useShellData().botsWaiting;
  const waiting = all === undefined ? undefined : Math.max(0, all - asked);
  // The setup sends are left out in every view: Home's own band (HeldSetup) shows them, with their Stop tracking.
  const { held, sending } = useUnresolved(true, ov.realm, ov.computers);
  const items = useMemo(
    () => needsItems({ botsWaiting: mode === 'setup' ? undefined : waiting, computers: ov.needLook, held, sending }),
    [waiting, ov.needLook, held, sending, mode],
  );
  return (
    <>
      <NeedsYou items={items} realm={ov.realm} />
      {rows && <QuietRows />}
    </>
  );
}

function Body({ ov, mode, theme, staged, parts, welcome, welcomeWaits, onStartOpen, onHideWelcome, customizing, onCustomize, onDoneCustomizing, onReread, setupError, retrying, onCalm }: BodyProps) {
  const t = useStrings(strings);
  // The dashboard's own state is the shown account's: keyed by its id, not by a display name two accounts may share.
  const shownAccount = useCore().account ?? '';
  // Start here on the dashboard screen (the setup panel holds its own). A free server that can be claimed with no setup
  // screen to say so is claimed on the card: the same send and lock as the panel's Claim.
  const rereadSoon = useCallback(() => void onReread(), [onReread]);
  const retry = useRetrySetup(rereadSoon, rereadSoon);
  const free = mode !== 'setup' && ov.noComputer === 'free';
  const start = useStart({ ov, mode, ...(free ? { claim: claimOf(retry) } : {}) });
  const { prefs } = useWidgetPrefs();
  const quiet = !startHidden(prefs) && startHoldsPrimary(start);
  // No card is an answer only once it is known whether the account has a Bot; an account Home saw from its first day has
  // the card until both of its last steps are done.
  const anyBot = useAnyBot();
  const startOpen = mode === 'setup' ? undefined : startHidden(prefs) ? false : start ? true : ov.onboarding || ov.botMade || anyBot !== undefined ? false : undefined;
  useLayoutEffect(() => onStartOpen(startOpen), [onStartOpen, startOpen]);
  const account = !ov.shared;
  const screen: HomeScreen = mode === 'setup' ? 'setup' : 'dashboard';
  const tpl = theme?.arrangement[screen];
  const themed: Themed | undefined = theme && tpl ? { theme, tpl, parts } : undefined;
  if (mode === 'shared-empty') {
    if (!themed) return <EmptyShared ov={ov} />;
    // Not a required block: a theme that leaves it out draws the header alone.
    const at = stateEntries(themed.tpl, 'dashboard', ['home.shared-empty']);
    return <HomeComposed theme={themed.theme} screen="dashboard" parts={parts} lead={at.lead} cards={at.cards} blocks={{ 'home.shared-empty': { node: () => <EmptyShared ov={ov} /> } }} />;
  }
  const needsBeside = (asked: number) => account && <Needs ov={ov} mode={mode} rows={themed !== undefined} asked={asked} />;
  const needs = needsBeside(0) || null;
  // A setup send that may have gone through outlives the setup panel (a retry that ran makes a computer): outside
  // setup its band stands here, so its Stop tracking stays reachable. The setup panel holds it in setup. A shared
  // session draws none (HeldSetup: no account state and no setup action there).
  const heldSetup = <><HeldSetup />{free && <ClaimOutcome retry={retry} />}</>;
  // The state's own control comes first (SetupPanel, the chooser), Needs you right after it.
  if (mode === 'setup')
    return <Setup key={shownAccount} ov={ov} themed={themed} onReread={onReread} needs={needs} welcome={welcome} onHideWelcome={onHideWelcome} error={setupError} retrying={retrying} onCalm={onCalm} />;
  const setupBand = setupError ? (
    <Band tone="warn" error={setupError} actions={<TextButton onPress={() => void onReread()} busy={retrying}>{t('setup.capacity.again')}</TextButton>}>
      {t('setupFailed.title')}
    </Band>
  ) : null;
  // The lead blocks, each written once (null is nothing to say now): without a theme drawn in FULL's order above the
  // dashboard, as always; under one handed to the dashboard, which gives them to the kit by block id with its own (the
  // Welcome, the Ask strip, the cards). The setup error: the list was read and the account's setup state was not (a
  // named realm with no computers), so the error says so in its own place, with what the server answered behind
  // Details, and every card stays.
  const lead = new Map<string, ReactNode>([
    // The stage's own shelf is the chooser, and what needs the person stands beside the open computer.
    ['home.chooser', mode === 'pick-one' && !staged ? <PickOne ov={ov} quiet={quiet} /> : null],
    ['home.held-setup', heldSetup],
    ['home.needs-you', staged ? null : needs],
    ['home.setup-error', setupBand],
    ['home.availability-replacing', ov.replacement ? <FreePlanAvailability compact mode="replacing" onRefresh={onReread} /> : null],
    ['home.availability-reserved', ov.reserved ? <FreePlanAvailability compact mode={ov.reservedMore ? 'reservedMore' : 'paidReserved'} onRefresh={onReread} /> : null],
    ['home.empty-realm', mode === 'empty-realm' ? <EmptyRealm realm={ov.realm} quiet={quiet} offered={quiet && start?.items.some((x) => x.id === 'computer' && x.button !== undefined) === true} /> : null],
  ]);
  return (
    <>
      {!themed && <FullLead parts={lead} screen="dashboard" />}
      <Dashboard key={`${shownAccount}|${ov.realm.id}`} ov={ov} mode={mode} start={start} themed={themed && { ...themed, lead }} staged={staged ? { needs: needsBeside } : undefined} welcome={welcome} welcomeWaits={welcomeWaits} onHideWelcome={onHideWelcome} customizing={customizing} onCustomize={onCustomize} onDoneCustomizing={onDoneCustomizing} />
    </>
  );
}

/** A screen's lead blocks as the default Hub draws them: in FULL's order (arrangement.ts FULL_LEAD), each by its block
 *  id; one `parts` lacks, or holds as null, draws nothing. */
function FullLead({ parts, screen }: { parts: ReadonlyMap<string, ReactNode>; screen: HomeScreen }) {
  return <>{FULL_LEAD[screen].map((id) => <Fragment key={id}>{parts.get(id)}</Fragment>)}</>;
}

function EmptyShared({ ov }: { ov: Overview }) {
  const t = useStrings(strings);
  return (
    <section className={s.canvas}>
      <EmptyState icon="computer" title={ov.realm.all ? t('shared.emptyAll') : t('shared.empty')} body={t('shared.emptyBody')} />
    </section>
  );
}

/** The all-realms account with no computer: provisioning polls until the first computer shows up; the Welcome (no
 *  computer to open yet) and how Hoody fits together sit right under the setup panel (whose
 *  own control stays first). */
function Setup({ ov, themed, onReread, needs, welcome, onHideWelcome, error, retrying, onCalm }: { ov: Overview; themed?: Themed; onReread: () => Promise<boolean>; needs: ReactNode; welcome: boolean; onHideWelcome: () => void; error?: unknown; retrying?: boolean; onCalm: (calm: boolean) => void }) {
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
    }, coming ? startingWaitMs(polls) : POLL_MS);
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
  // A claimed server that is being prepared has its band and no panel: Start here stands above the band (null otherwise).
  const { prefs } = useWidgetPrefs();
  const preparing = useStart({ ov, mode: 'setup', ...(shown === 'owned' ? { setup: shown } : {}) });
  // An account the Free plan is not open to sees the two paid offers, where it may buy here and something is on sale.
  const mayBuy = useOfferWays().any && shown === 'unavailable' && !ov.setupPreparing;
  const buys = useOnSale(mayBuy) && mayBuy;
  // The setup screen's blocks: the setup (the receipt, then the availability band, the panel or the read error), Needs
  // you, the Welcome, and How Hoody fits together (with an availability band: the Guide link in its place).
  const setup = (
    <>
      {receipt}
      {availability ? (
        <>
          {preparing && !startHidden(prefs) && <StartHere card={preparing} />}
          {buys ? <BuyServer /> : (
            <FreePlanAvailability destinations={availabilityLinks} onRefresh={recheck}
              mode={ov.setupPreparing ? 'preparing' : shown === 'owned' && ov.setupRoom === 'none' ? 'full' : shown} />
          )}
          <HeldSetup />
        </>
      ) : shown ? (
        <SetupPanel ov={ov} unknown={ov.setupUnknown} unknownError={ov.setupError} onRedeemed={() => setRedeemed(true)} canStart={ov.setupCanStart} inviteAllowed={ov.setupInviteAllowed} kind={shown} room={ov.setupRoom ?? null} releaseAt={ov.setupReleaseAt} deniedReason={ov.setupDeniedReason} refusedMessage={ov.setupRefusedMessage} ageSec={ov.setupAgeSec ?? 0} polls={polls} since={coming ? since : undefined} stopped={halted || over} onReread={recheck} onRestart={() => { setPolls(0); setHalted(false); }} onCalm={onCalm} />
      ) : (
        <section className={s.canvas}>
          <ErrorState title={t('setupFailed.title')} body={t('setupFailed.body')} error={error ?? undefined} onRetry={() => void onReread()} retrying={retrying} />
          <FreePlanAvailability compact mode="unknown" destinations={availabilityLinks} />
          {/* No panel to hold it: a setup send that may have gone through keeps its band and its Stop tracking. */}
          <HeldSetup />
        </section>
      )}
    </>
  );
  const welcomeBlock = !availability && shown && welcome ? <Welcome openAction="none" onHide={onHideWelcome} /> : null;
  const fits = availability ? (
    guideLink && <Link variant="nav" href={guideLink.href} iconEnd="arrow-right">{t('intro.guide')}</Link>
  ) : (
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
  );
  // Last on the page in every arrangement: it loads late, and nothing may stand below it to be pushed down.
  const late = !availability && shown ? <AfterSetup kind={shown} unknown={ov.setupUnknown} /> : null;
  // The lead blocks, each written once: in FULL's order without a theme, by block id under one.
  const lead = new Map<string, ReactNode>([
    ['home.setup', setup],
    ['home.needs-you', needs],
    ['home.welcome', welcomeBlock],
  ]);
  if (themed) {
    // A theme's arrangement: the lead in its order (the setup put back at FULL's place when it is left out), How Hoody
    // fits together where the theme keeps it, at its size.
    const order = leadOrder(themed.tpl, 'setup').filter((id) => lead.get(id) != null);
    const fitsAt = spotOf(themed.tpl, 'home.fits');
    // What comes late has no block of its own in the catalogue: the screen's last block draws it after itself, inside the
    // page's column, at its own size (not the one the theme gave that block).
    const last = fitsAt && fits ? 'home.fits' : order.at(-1);
    const own = (id: string): ReactNode => (id === 'home.fits' ? fits : lead.get(id));
    // Every block in one shape, with or without them: becoming the last must not build a block anew (a half-typed code).
    const node = (id: string): ReactNode => <>{own(id)}<WidgetFootprint.Provider value={undefined}>{id === last ? late : null}</WidgetFootprint.Provider></>;
    const blocks: Blocks = Object.fromEntries([...order, 'home.fits'].map((id) => [id, { node: () => node(id) }]));
    return (
      <HomeComposed
        theme={themed.theme}
        screen="setup"
        parts={themed.parts}
        lead={order.map((block) => ({ block, size: 'default' }))}
        cards={fitsAt && fits ? [{ block: 'home.fits', size: fitsAt.size }] : []}
        blocks={blocks}
      />
    );
  }
  return (
    <>
      <FullLead parts={lead} screen="setup" />
      {fits}
      {late}
    </>
  );
}

/** Pick-one's chooser: each computer opens its own place; with no Computers page in this load there is nothing to
 *  choose with here. `quiet`: the Start here card holds the screen's one primary button. */
function PickOne({ ov, quiet }: { ov: Overview; quiet: boolean }) {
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
            <LinkButton variant={quiet ? 'secondary' : 'primary'} iconEnd="arrow-right" href={list.href}>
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
  /** The Start here card while it applies, hidden by the person or not (Customize shows its switch either way). */
  start: StartCard | null;
  /** A theme's dashboard screen and the lead blocks Body drew for it (by block id; null: nothing to say now). Undefined
   *  in the default Hub: Body draws the lead itself, and the cards keep their own order and sizes. */
  themed?: Themed & { lead: ReadonlyMap<string, ReactNode> };
  /** The stage stands here, with what needs the person beside its open computer. */
  staged?: { needs: (asked: number) => ReactNode };
  welcome: boolean;
  /** BodyProps.welcomeWaits. */
  welcomeWaits: boolean;
  onHideWelcome: () => void;
  customizing: boolean;
  onCustomize: () => void;
  onDoneCustomizing: () => void;
}

function Dashboard({ ov, mode, start, themed, staged, welcome, welcomeWaits, onHideWelcome, customizing, onCustomize, onDoneCustomizing }: DashboardProps) {
  const t = useStrings(strings);
  const go = useGo();
  const realms = useRealms();
  const setRealm = useShellData().setRealm;
  const { prefs, hide: hideWidget, show, move, moveTo, reset, setStartHidden } = useWidgetPrefs();
  const web = useUrlWidgets();
  const [webFilled, setWebFilled] = useState(false);
  const startCard = startHidden(prefs) ? null : start;
  const startPrimary = startHoldsPrimary(startCard);
  const computer = ov.computers.find((c) => c.id === ov.pickedId);
  const account = !ov.shared;
  const hasComputer = ov.computers.length > 0;

  // Home's own cards join the page cards: one order, one Customize list, one DOM (= keyboard) order.
  const { widgets } = useContributions();
  const cards = useMemo<(Card | UrlCard)[]>(
    () => [
      ...toContributions(withoutRepeats(widgets, mode, listedBeyond(ov))),
      ...web.cards,
      ...homeCards(
        {
          actions: account,
          realms: account && !!setRealm && (realms.rows?.length ?? 0) >= 2,
          keys: true,
        },
        t,
      ),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- of `ov` only what listedBeyond reads
    [widgets, web.cards, account, mode, ov.computers.length, ov.listWhole, setRealm, realms.rows?.length, t],
  );
  // A theme's default for the cards (its order, the cards it leaves out), over the cards that apply now in their
  // default order. The person's Customize applies on top of it (arrange: explicit show / hide, then the person's order).
  const tpl = themed?.tpl;
  const themeDefault = useMemo(() => (tpl ? themeCards(tpl, arrange(cards, DEFAULT_PREFS).all.map((c) => c.key)) : undefined), [tpl, cards]);
  const { all, shown, hidden: hiddenKeys } = arrange(cards, prefs, themeDefault);
  // The one-time offer belongs to this browser, outside the account's saved dashboard order.
  const offerInstall = account && !welcome && !welcomeWaits && !customizing && hostEnv().browserPage;
  // Under the stage the cards are one press away, and read nothing until then. They stand open at once for a person who arranged
  // them or added one, and while they are being arranged.
  const [cardsAsked, setCardsOpen] = useState<boolean>();
  const cardsOpen = !staged || customizing || (cardsAsked ?? (!arrangementIsDefault(prefs) || web.cards.length > 0));
  // What stands on the default Home, in order: the footprints are counted over it.
  const displayCards = offerInstall ? [...shown, 'install' as const] : shown;
  // One primary per screen: Open leads unless another control holds it. A stopped or paused computer gets its Start or
  // Resume as the primary on the Your computer card (when that card is shown), and with every card hidden Customize is
  // the way back. With the Start here card above it the Welcome offers no Open: the card's own step does.
  const startShown = startShownFor({ widgetShown: shown.some((item) => item.key === widgetKey('computers', 'your-computer')), computer });
  const openAction = startCard ? 'none' : welcomeOpenAction({ mode, computer, emptyDashboard: shown.length === 0 && !customizing, startShown });
  const gridRef = useRef<HTMLDivElement>(null);
  // A fixture's footprints (?fxfp=), each card's as asked (none in the default Hub). The cards keep their order either way.
  const footprints = useHomeFootprints();
  const sized = footprints && !themed ? cardFootprints(displayCards, (c) => (c === 'install' ? c : c.key), footprints, (c) => c === 'install') : undefined;

  // C opens Customize; the shell skips it while typing or with a dialog or menu open.
  usePageShortcuts([{ key: CUSTOMIZE_KEY, label: t('customize.key'), run: () => go(homeLinks.customize) }]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    // The stage is no card: the Board in it has its own arrow keys.
    if (target.closest('input, textarea, [contenteditable="true"], [data-home-stage]')) return;
    // Under a theme the group holds the whole screen: the page's own header (its title, its links) is not a card.
    const pageHead = themed ? gridRef.current?.querySelector(':scope > div > header') : null;
    if (pageHead?.contains(target)) return;
    const links = Array.from(gridRef.current?.querySelectorAll<HTMLElement>('header a[href]') ?? []).filter((a) => !pageHead?.contains(a) && !a.closest('[data-home-stage]'));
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
      case 'realms':
        return <RealmsCard key={card.key} title={card.title} />;
      case 'keys':
        return <ShortcutsCard key={card.key} title={card.title} />;
      default:
        return null;
    }
  };

  // Hide only where Customize, its way back, is offered (a page with a computer).
  const startNode = startCard && <StartHere card={startCard} onHide={mode === 'ready' || mode === 'pick-one' ? () => setStartHidden(true) : undefined} />;
  const welcomeNode = welcome && (
    <Welcome
      openAction={openAction}
      computer={mode === 'ready' ? computer : undefined}
      onHide={onHideWelcome}
    />
  );
  // Under an open Start here the Ask box stands while the Welcome waits: a new account can ask from its first day. Not
  // while it is unknown whether the card shows: the Welcome could take the box's place a moment later.
  const askBox = (quiet: boolean) => !welcome && (!welcomeWaits || startCard !== null) && computer && account && <AskStrip name={computer.name} computer={computer.id} quiet={startPrimary || quiet} fleet={ov.listWhole && !ov.bands.offline && !ov.bands.stale && !ov.bands.partial ? ov.computers : undefined} state={computer.running ? 'running' : computer.state === 'starting' ? 'starting' : computer.displayState === 'stopped' ? 'stopped' : 'down'} />;
  const askNode = askBox(false);
  const customizeNode = customizing && (
    <Customize
      all={all}
      hiddenKeys={hiddenKeys}
      onToggle={(key, on) => (on ? show(key, themeDefault) : hideWidget(key, themeDefault))}
      onMove={(key, delta) => move(all, key, delta, themeDefault)}
      onMoveTo={(key, to) => moveTo(all, key, to, themeDefault)}
      add={<AddWidget onAdd={web.add} full={web.full} realmKnown={web.realmKnown} onFilled={setWebFilled} />}
      addFilled={webFilled}
      start={start ? { shown: startCard !== null, onToggle: (on) => setStartHidden(!on) } : undefined}
      onReset={reset}
      themed={themeDefault !== undefined}
      isDefault={arrangementIsDefault(prefs)}
      onDone={onDoneCustomizing}
    />
  );
  const installNode = (
    <ErrorBoundary key="install" fallback={() => null}>
      <Suspense fallback={null}><InstallApp placement="home" /></Suspense>
    </ErrorBoundary>
  );
  const cardNode = (item: Card | UrlCard): ReactNode =>
    isUrlCard(item) ? <UrlWidgetCard card={item} web={web} onHide={(key) => hideWidget(key, themeDefault)} /> : isHomeCard(item) ? own(item) : <WidgetFrame item={item} />;
  const layoutTiles = useThemeLayout().tiles;
  const tileIds = themed && layoutTiles ? layoutTiles.map((x) => x.id) : NO_TILE_IDS;
  const [hands] = useState(homeTilesHands);
  const emptyNode = shown.length === 0 && tileIds.length === 0 && !customizing && (
    <section className={s.canvas}>
      {/* No card at all is every card hidden (Shortcuts is always offered): say so, with the way back. */}
      <EmptyState
        icon="home"
        title={t('widget.empty')}
        body={t('widget.emptyBody')}
        action={
          <Button variant={startPrimary ? 'secondary' : 'primary'} icon="sliders" onPress={onCustomize}>
            {t('action.customize')}
          </Button>
        }
      />
    </section>
  );

  // Under a theme the keyboard group holds the whole screen (onKeyDown leaves the page's own header out).
  const screenBlocks = themed && tpl ? dashboardScreen({ tpl, lead: themed.lead, startNode, welcomeNode, askNode, installNode, emptyNode, cardNode, all, hiddenKeys, offerInstall: !!offerInstall, tileIds, hands }) : undefined;
  const screenNode = themed && screenBlocks ? <HomeComposed theme={themed.theme} screen="dashboard" parts={themed.parts} lead={screenBlocks.lead} cards={screenBlocks.cards} blocks={screenBlocks.blocks} /> : null;

  return (
    <div className={s.keys} ref={gridRef} onKeyDown={onKeyDown} role="presentation">
      {screenNode ? (
        <>
          {screenNode}
          {/* Customize is a drawer over the page: it needs no place in the theme's screen. */}
          {customizeNode}
          {/* No card shows (the theme leaves some out, the person hid the rest): the same note and way back as in Full. */}
          {!screenBlocks?.notePlaced && emptyNode}
        </>
      ) : (
        <>
          {startNode}
          {welcomeNode}
          {staged ? (
            <Suspense fallback={<Loading one />}>
              <Stage ov={ov} ask={askBox} needs={(asked) => <>{staged.needs(asked)}{account && <QuietRows />}</>} canAsk={account && askOn()} />
            </Suspense>
          ) : (
            <>
              {askNode}
              {account && <QuietRows />}
            </>
          )}
          {customizeNode}
          {staged && <Suspense fallback={null}><CardsHead open={cardsOpen} onToggle={() => setCardsOpen(!cardsOpen)} /></Suspense>}
          {/* A footprint only when a fixture sizes this card; otherwise none, and the card is drawn as it always was.
              The provider is always there (it adds no element), so a footprint coming or going never remounts the card. */}
          {cardsOpen && shown.map((item) => <WidgetFootprint.Provider key={item.key} value={sized?.get(item.key)}>{cardNode(item)}</WidgetFootprint.Provider>)}
          {cardsOpen && emptyNode}
          {/* Last: its program part loads after the page, and nothing may stand below it to be pushed down. */}
          {offerInstall && installNode}
        </>
      )}
    </div>
  );
}
