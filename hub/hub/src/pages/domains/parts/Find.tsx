// Find a domain: the person types up to 10 names, sees each name's answer (available, taken, premium, ...) with what
// it costs a year, and opens one available name's checkout (Checkout.tsx): the price for 1 or more years, the owner, and
// Buy. A name without a price says why in its row. While buying is switched off the price shows with Buy off.
// A name typed without its ending is checked under the endings on sale once they are read (never sent as typed), most
// likely first (Suggested: the endings the name suggests, then the popular ones, then the rest) or the lowest first
// year first (Cheapest first year: the answers then show by price), the names typed alone taking turns; the cheapest
// available first year among the answers is marked. A full name is checked as typed. The checks go
// up to ten names a request, one request after another (useCheckRun): the first ten by themselves, then ten more per
// Load more. A name being checked shows at once as "Checking…" and gets its answer in place; a name
// whose check was refused shows "Not checked yet" until Try again. With no ending on sale a name typed alone is not sent
// at all: the full names typed with it are checked, and the page says why.
import {
  ActionMenu, artDomain, Band, Button, CardEdge, CardScope, CellLines, DataTable, Drawing, Form, Icon, Lead, PageLinkTo, Row, RowNote, SegmentedControl, Stack, StatusLine, StatusPill, SubSection, TextField, createColumnHelper, focusSection, formatDate, statusPillMetrics, useCardCut, useContainerNarrow, useDataView, useDrawerParam, useGo, useLiveLocation, usePathname, useSearchParam, useStrings, type ViewFilter,
} from '@kit';
import { hostEnv } from '@core';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Frame } from './Frame';
import { useBuyable } from '../buying';
import { runCursor, useCheckRun, useTlds, useWrite, type BuyVars, type CheckRun } from '../data';
import {
  CHECK_MAX, FIND_BATCH, QUOTABLE, cheapestEndings, findQueue, isChecked, firstBatches, firstYearCents, isBareName, liveOffers, lowestFirstYear, namesOf, nextOfferEnd, popularEndings, priceWords, rankByFirstYear, renewJumps, tldFor, turnsAnswered,
  type CheckResult, type EndingMode, type FindQueue, type Tld,
} from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import { Amount, LowestPrice, Name, POPULAR, RenewalNote } from './Collection';
import s from './Domains.module.css';
import { CheckoutDrawer } from './Checkout';
import { CHECK_TONE, heldFor, refusalText, useViews, type T } from './common';
import { Endings, OtherWays } from './Endings';
import { PriceList } from './Prices';

/** One row of the results: a name's answer, or a name still being checked (`pending`), in its place in the search. */
interface FindRow extends CheckResult {
  readonly order: number;
  readonly pending: boolean;
}
/** A search: the names as typed and the endings they go under (its identity), and its whole queue of names. Its batches
 *  and answers are the runner's. */
interface Search {
  readonly id: number;
  readonly typed: readonly string[];
  /** The endings the names typed alone go under (full names only: `suggested`, as either choice checks them alike). */
  readonly mode: EndingMode;
  readonly queue: FindQueue;
}

const col = createColumnHelper<FindRow>();

/** Why a name has no price to open, by its status (an available name has one; a name still being checked has no answer). */
const whyNot = (t: T, r: Pick<FindRow, 'status' | 'pending'>): string => (r.pending || r.status === 'available' ? '' : t(`check.why.${r.status}`));
/** The answer column's words: the answer, or "Checking…" while it is out. */
const answerWords = (t: T, r: Pick<FindRow, 'status' | 'pending'>): string => (r.pending ? t('find.checking') : t(`check.status.${r.status}`));
/** Results in the order a person acts on them: available names first, then the rest in the search's order, the names
 *  still being checked last. */
const rowRank = (r: FindRow): number => (r.pending ? 2 : r.status === 'available' ? 0 : 1) * 100_000 + r.order;
/** Results of a Cheapest first year search: available names by the first year their check answered, lowest first, then
 *  an available name with no price, then the other answers, the names still being checked last; each in the search's
 *  order within its group (equal prices too). */
const cheapRank = (r: FindRow): number => {
  const cents = firstYearCents(r.price);
  const group = r.pending ? 3 : r.status !== 'available' ? 2 : cents === null ? 1 : 0;
  return group * 1e14 + (group === 0 ? Math.min(cents!, 999_999_999) * 1e5 : 0) + r.order;
};
/** A check of the search is on its way: a batch checked again by itself (a checkout's Check again) out or released, or,
 *  with none, one of the search's own batches (nothing refused). The same names asked again (Check, Enter, Refresh) then
 *  keep that check rather than send it again; a refused one is sent again. */
const onItsWay = (r: CheckRun): boolean =>
  r.target !== null ? r.target.state !== 'failed' : r.error === null && r.states.some((s) => s === 'pending' || s === 'waiting');
/** The names of the batch being checked now (out, or released and about to go), or null. */
const batchOut = (r: CheckRun): readonly string[] | null => {
  if (r.target && r.target.state !== 'failed') return r.batches[r.target.k] ?? null;
  const k = r.states.findIndex((s) => s === 'pending' || s === 'waiting');
  return k < 0 ? null : r.batches[k] ?? null;
};
/** An answer that says what the name is (not "couldn't check now", not "not checked yet", not unreadable): checked. */
const checkedFor = isChecked;
const sameNames = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((n, i) => n === b[i]);
/** The endings on sale, as the queue takes them. */
const onSale = (catalogue: readonly Tld[] | undefined): readonly Tld[] => (catalogue ?? []).filter((r) => r.registerCents !== null);

/** A priced name's first-year words: the price, or a running discount's price with its list price and end date. */
const firstWords = (t: T, r: CheckResult): string => {
  if (!QUOTABLE.has(r.status)) return '';
  const p = priceWords(r.price);
  if (!p.first) return t('notYet');
  return p.list && p.discountEnds ? t('price.discountedShort', { price: p.first, list: p.list, date: formatDate(p.discountEnds) }) : p.first;
};

/** A renewal that differs from the first year, said under it: with the warning when it is at least twice the first year
 *  (the icon and the amount say it without the tip). */
function RenewalDiffers({ first, renew, price }: { first: number | null; renew: number | null | undefined; price: string | null }) {
  const t = useStrings(strings);
  if (price && renewJumps(first, renew)) {
    return <StatusPill plain wrap icon="warn" tone="warn" tip={t('price.renewJumpTip')}>{t('price.renewsAt', { price })}</StatusPill>;
  }
  return <RenewalNote price={price} />;
}

/** The line under Results: it mounts empty and gets its words on the next render (a live region that mounts together
 *  with its words may go unheard), so the first batch of every search is heard too; then it changes only its words. */
function ResultsLine({ children }: { children: string | undefined }) {
  const [heard, setHeard] = useState(false);
  useEffect(() => setHeard(true), []);
  return <StatusLine>{heard ? children : null}</StatusLine>;
}

/** One ending's card under an empty search: its first year, a different renewal and a longer least term. A card as the
 *  kit's are: the look's corner and, outermost, its cut (useCardCut, the line drawn by CardEdge). Its "Lowest here" mark
 *  wraps inside a narrow card (a long translation on a phone) rather than run past its edge. */
function EndingCard({ card: { ending, first, then, offer }, lowest = false }: { card: { ending: string; first: string; then: string | null; offer: Tld }; lowest?: boolean }) {
  const t = useStrings(strings);
  const cut = useCardCut();
  return (
    <div {...cut} className={s.tld}>
      <CardEdge />
      <CardScope>
        <Stack gap={2}>
          <Row gap={1} wrap justify="between">
            <Lead><bdi>{ending}</bdi></Lead>
            {lowest && <LowestPrice popular wrap />}
          </Row>
          <Amount value={t(offer.discount || then !== first ? 'find.available' : 'find.fee', { price: first })} />
          {then !== first && <RenewalDiffers first={firstYearCents(offer)} renew={offer.renewCents} price={then} />}
          {offer.minYears && offer.minYears > 1 ? <RowNote>{t('find.minimum', { count: offer.minYears })}</RowNote> : null}
        </Stack>
      </CardScope>
    </div>
  );
}

export function Find() {
  const t = useStrings(strings);
  const views = useViews('find');
  // The search panel is a card as the kit's are (the look's corner and, outermost, its cut).
  const discoverCut = useCardCut();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | undefined>(undefined);
  // The search shown (null before the first one). Kept on the page, never in the address.
  const [search, setSearch] = useState<Search | null>(null);
  const searches = useRef(0);
  const checks = useCheckRun();
  // Which endings a name typed alone is checked under (Suggested by default). Kept while the page is open, never in the
  // address or stored: a reload, or another account, realm or generation, starts again from Suggested.
  const [chosen, setChosen] = useState<{ mode: EndingMode; ctx: string } | null>(null);
  const mode: EndingMode = chosen && chosen.ctx === checks.ctx ? chosen.mode : 'suggested';
  /** The endings a search of `names` goes under: the choice, when a name is typed alone (full names are checked as typed
   *  under either, so their search is the same whatever the choice). */
  const modeFor = (names: readonly string[]): EndingMode => (names.some(isBareName) ? mode : 'suggested');
  const tlds = useTlds();
  // Whether a row's press opens a checkout that can take the order: buying is switched on and this Hub may charge. Not
  // known yet, or no: the row offers the price only.
  const buyable = useBuyable();
  const privacyKnown = (tlds.data ?? []).some((r) => r.whoisPrivacy !== null);
  // Below this the table would drop a price column: one card per name, which says the renewal and the least term.
  const cards = useContainerNarrow(privacyKnown ? 1070 : 900);
  const [quoteRaw, openQuote, closeQuote] = useDrawerParam('quote');
  // The name a link asks the price of, as the check names it (lower case, no trailing dot): "Example.COM" opens too.
  const quoteName = quoteRaw ? namesOf(quoteRaw)[0] : undefined;
  const quoteOf = quoteName ?? quoteRaw;
  const go = useGo();
  // An order the checkout placed: opened once the checkout has closed (its name, and the order's id when it named one),
  // also when closing it brought back an earlier price link (its checkout was opened over that link).
  const [placed, setPlaced] = useState<{ name: string; order: string | null } | null>(null);
  useEffect(() => {
    if (placed && quoteOf !== placed.name) go(placed.order ? links.order(placed.order) : links.domain(placed.name));
  }, [placed, quoteOf, go]);
  // A link (or a reload) that opens a name's price checks that name again: the names typed before are not kept anywhere.
  /** Starts a search over `queue` (the one shown, and its request, end at once). */
  const begin = (typed: readonly string[], queue: FindQueue, endings: EndingMode) => {
    searches.current += 1;
    setSearch({ id: searches.current, typed, mode: endings, queue });
    checks.start(searches.current, queue.names, firstBatches(queue));
  };
  useEffect(() => {
    if (quoteOf && search === null && searches.current === 0 && namesOf(quoteOf).length === 1) {
      const name = namesOf(quoteOf)[0]!;
      setText(quoteOf);
      begin([name], { names: [name], turns: [-1], turnNames: [], bare: 0, endings: 0, noEndings: false }, 'suggested');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a link asks a name's price; begin only starts a search
  }, [quoteOf, search]);
  // Names typed alone, waiting for the endings on sale (the catalogue) before they are checked, with the account, realm
  // and generation they were typed in: another one drops them.
  const [waitingFor, setWaitingFor] = useState<{ typed: string[]; ctx: string } | null>(null);
  const waiting = waitingFor && waitingFor.ctx === checks.ctx ? waitingFor.typed : null;
  const setWaiting = (typed: string[] | null) => setWaitingFor(typed ? { typed, ctx: checks.ctx } : null);
  useEffect(() => {
    if (waitingFor && waitingFor.ctx !== checks.ctx) setWaitingFor(null);
  }, [waitingFor, checks.ctx]);
  const searchFor = (typed: readonly string[], catalogue: typeof tlds.data) => {
    // A name typed alone ("example") is checked under the endings on sale, most likely first or the lowest first year
    // first (the choice), each such name in turn; with none on sale it is not sent at all (the field says why when
    // nothing else is left to check).
    const endings = modeFor(typed);
    const same = search !== null && checks.run.id === search.id && search.mode === endings && sameNames(search.typed, typed);
    // The same names under the same endings while a check of their search is on its way: that check is kept, whatever
    // the catalogue says now. Sent again, it would be answered twice (the API finishes a request the page has left) and
    // count twice against the check limit.
    if (same && onItsWay(checks.run)) return;
    // The endings as on sale now (an offer that ended since the catalogue was read no longer ranks by its price).
    const queue = findQueue(typed, onSale(liveOffers(catalogue, Date.now())), endings);
    if (queue.names.length === 0) {
      checks.stop();
      setSearch(null);
      return setProblem(t('find.noEndings'));
    }
    // The same names again, answered, and the same queue: every batch asked is read again, one request after another.
    // A queue the catalogue has changed since (other prices, other endings) is a new search, from its first batch.
    if (same && search && sameNames(search.queue.names, queue.names)) return checks.rerun();
    begin(typed, queue, endings);
  };
  const typed = useMemo(() => namesOf(text), [text]);
  // A name half typed: no ending, and not a name alone either ("my-"). The pause sends nothing while one is there (it
  // would only answer invalid, and count against the check limit); Check still sends it as typed. An ending alone (".dev",
  // picked from the list) still waits for its name, and Check asks for one.
  const endingOnly = typed.some((n) => n.startsWith('.'));
  const halfTyped = endingOnly || typed.some((n) => !isBareName(n) && !n.includes('.'));
  // Checked as the person types: a short pause after the last key (or a change of the endings choice) starts the search
  // (once the endings are read, so a name typed alone is never sent as typed). The same names under the same endings as
  // the search shown are not sent again.
  const [editing, setEditing] = useState(false);
  // Another account, realm or generation (the page stays mounted through a generation change): the runner dropped the
  // search shown, and the names left in the box are not checked again until the person asks (an edit, a choice, Check).
  const [shownCtx, setShownCtx] = useState(checks.ctx);
  if (shownCtx !== checks.ctx) {
    setShownCtx(checks.ctx);
    setEditing(false);
    setSearch(null);
  }
  const typedMode = modeFor(typed);
  useEffect(() => {
    if (!editing || quoteOf || typed.length === 0 || typed.length > CHECK_MAX) return;
    if (halfTyped) return;
    // A name typed alone waits for the endings (this runs again when they arrive); full names alone need none.
    if (!tlds.data && typed.some(isBareName)) return;
    if (search && sameNames(search.typed, typed) && search.mode === typedMode) return;
    const timer = setTimeout(() => searchFor(typed, tlds.data), 420);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- searchFor only starts a search; it runs on what was typed
  }, [editing, quoteOf, typed, typedMode, tlds.data, search]);
  // The endings choice: a name typed alone is checked under the new endings after the same short pause as typing, and
  // the search shown ends at once (no answer under the old endings shows under the new choice). An empty box or full
  // names only send nothing: the cards under an empty box follow the choice.
  const chooseEndings = (next: EndingMode) => {
    if (next === mode) return;
    setChosen({ mode: next, ctx: checks.ctx });
    // A sort picked in View options was for the answers under the old endings (or left in the address before any): the
    // next search opens in the choice's own order.
    if (view.sort?.id !== 'status' || view.sort.desc) view.setSort({ id: 'status', desc: false });
    // Too many names are refused at the field, also when never sent (full names too): nothing is sent until they are fewer.
    if (typed.length > CHECK_MAX) return setProblem(t('find.problem.many', { max: CHECK_MAX }));
    if (!typed.some(isBareName)) return;
    setEditing(true);
    setProblem(undefined);
    // Names waiting for the endings go under the new choice after the same pause as typing, never at once.
    setWaiting(null);
    // A price link whose name has no checkout to show (taken now) gives way to the new search.
    if (quoteOf && !open) closeQuote();
    if (search !== null) {
      checks.stop();
      setSearch(null);
    }
  };
  // An ending pressed in the list: the names typed get it and are checked; with none typed it goes into the field, with
  // the cursor before it.
  const field = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState(0);
  const pickEnding = (ending: string) => {
    const names = [...new Set(typed.map((n) => n.replace(/^www\./i, '').split('.')[0]!).filter(Boolean))];
    setProblem(undefined);
    setEditing(names.length > 0);
    setText(names.length > 0 ? names.map((n) => `${n}.${ending}`).join(', ') : `.${ending}`);
    setPicked((n) => n + 1);
  };
  useEffect(() => {
    if (picked === 0) return;
    field.current?.focus();
    field.current?.setSelectionRange(0, 0);
  }, [picked]);
  const submit = () => {
    if (typed.length === 0 || endingOnly) return setProblem(t('find.problem.none'));
    if (typed.length > CHECK_MAX) return setProblem(t('find.problem.many', { max: CHECK_MAX }));
    setProblem(undefined);
    setEditing(false);
    // A name typed alone is never sent as typed while the endings are still being read: it is checked once they are. The
    // search shown ends now (nothing more of it is sent while the new one waits).
    if (!tlds.data && typed.some(isBareName)) {
      checks.stop();
      setSearch(null);
      setWaiting(typed);
      if (tlds.error) void tlds.refetch();
      return;
    }
    setWaiting(null);
    searchFor(typed, tlds.data);
  };
  useEffect(() => {
    if (waiting === null || !tlds.data) return;
    setWaiting(null);
    searchFor(waiting, tlds.data);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once when the endings arrive for the names waiting on them
  }, [waiting, tlds.data]);
  // The endings could not be read while names typed alone wait on them (Check or Enter, or a pause after an edit or a
  // choice): said so, with Try again.
  const wantsEndings = waiting !== null || (editing && typed.length <= CHECK_MAX && !halfTyped && typed.some(isBareName));
  const endingsFailed = wantsEndings && !tlds.data && !!tlds.error && !tlds.isFetching;
  // The run of the search shown (the runner drops it on another account, realm or generation).
  const run = search && checks.run.id === search.id ? checks.run : null;
  // Each name's row: the batches sent so far (also while one waits to be read again): its answer, "Checking…" while its
  // batch is out, or "Not checked yet" when its batch was refused or holds no answer for it (a refusal wins over an
  // earlier answer: no price is offered from it until the batch answers again). A batch never sent has no rows.
  const rows = useMemo<FindRow[] | undefined>(() => {
    if (!run) return undefined;
    let order = 0;
    return run.batches.flatMap((batch, i) => {
      // A batch checked again by itself shows as it stands (out, or refused); else as the search's order has it.
      const own = run.target?.k === i && run.target.state !== 'waiting' ? run.target.state : null;
      const state = own ?? run.states[i];
      if ((state === 'waiting' || state === 'held') && !run.sent[i]) return [];
      return batch.map((name): FindRow => {
        const at = order++;
        const found = run.answers.get(name);
        if (state === 'pending') return { name, status: 'unchecked', price: null, modes: [], order: at, pending: true };
        if (state === 'failed' || !found) return { name, status: 'unchecked', price: null, modes: [], order: at, pending: false };
        return { ...found, order: at, pending: false };
      });
    });
  }, [run]);
  const answered = useMemo(() => new Set([...(run?.answers.values() ?? [])].filter(checkedFor).map((r) => r.name)), [run]);
  const failedAt = run ? run.states.indexOf('failed') : -1;
  // A batch checked again by itself was refused: the same band and Try again (which sends that batch again, alone).
  const targetFailed = run?.target?.state === 'failed';
  // Paused: a batch answered every name "couldn't check now"; the batches behind it are held until Carry on (or Load
  // more) releases them, one at a time.
  const firstOpen = run?.states.find((s) => s !== 'done');
  // Only while there is something behind it to carry on to: held batches (also while one released by Carry on is out),
  // or names of the queue not asked yet behind the batch that paused.
  const paused = run !== null && failedAt < 0 && (run.states.includes('held') || (firstOpen === 'down' && runCursor(run) < run.queue.length));
  // Load more: the next FIND_BATCH names of the queue, offered only while the table will draw it (rows short of the
  // queue), no check is refused and nothing is paused (the pause has its own Carry on).
  const more = run !== null && failedAt < 0 && !targetFailed && !paused && runCursor(run) < run.queue.length && (rows?.length ?? 0) < run.queue.length;
  const loadMore = () => checks.more(FIND_BATCH);
  // Check more endings, Carry on or Try again pressed from the keyboard (or a screen reader) goes away once its batch is
  // released or answers (the last endings, a refusal, a pause), and the focus with it: Results takes it then. Only for
  // that button, and only while the focus stays on it: the person moving the focus, or a pointer press anywhere, ends it
  // (the page would scroll up to the heading). Web only: the terminal's buttons say no pointer type, and its focus moves
  // on by itself.
  const handOff = useRef<{ isConnected: boolean } | null>(null);
  const pressed = (e: { pointerType?: string; target?: unknown } | undefined, then: () => void) => {
    const keyed = e?.pointerType === 'keyboard' || e?.pointerType === 'virtual';
    handOff.current = keyed && hostEnv().browserPage === true && e?.target ? (e.target as { isConnected: boolean }) : null;
    then();
  };
  useEffect(() => {
    const moved = () => {
      handOff.current = null;
    };
    // The focus leaving the button: the person moved it (the button is still there once the leaving is done, and holds
    // the focus no more: ended), the button went with its batch (kept: the hand-off below takes it), or the window lost
    // the focus (the button keeps it: kept). Told apart once the leaving is done, before anything else runs.
    const left = (e: Event) => {
      const from = handOff.current;
      if (from === null || e.target !== (from as unknown)) return;
      queueMicrotask(() => {
        if (handOff.current === from && from.isConnected && hostEnv().browserPage === true && document.activeElement !== (from as unknown)) handOff.current = null;
      });
    };
    if (hostEnv().browserPage === true) document.addEventListener('pointerdown', moved, true);
    if (hostEnv().browserPage === true) document.addEventListener('focusout', left, true);
    return () => {
      if (hostEnv().browserPage === true) document.removeEventListener('pointerdown', moved, true);
      if (hostEnv().browserPage === true) document.removeEventListener('focusout', left, true);
    };
  }, []);
  // The search shown went under the lowest first years: its answers show by price.
  const cheapView = search?.mode === 'cheapest';
  // Compare actual available quotes, never the catalogue rate for a premium or taken name (nor a name being checked).
  const lowestName = lowestFirstYear(rows ?? [], (r) => (!r.pending && QUOTABLE.has(r.status) ? r.price : null))?.name;
  const columns = useMemo(() => {
    // The first year of a name with a price, in the table and in a list row alike. With the renewal column hidden
    // (`own`), its words come here: a different renewal (louder at twice the first year) and a longer least term (also
    // beside a first year not known yet).
    const firstLines = (r: FindRow, own: boolean) => {
      const p = priceWords(r.price);
      const min = own ? tldFor(r.name, tlds.data)?.minYears : undefined;
      const least = min && min > 1 ? <RowNote>{t('find.minimum', { count: min })}</RowNote> : null;
      // The renewal when it differs or is not known (never left out because the first year is not known).
      const renewal = own && (p.then === null || p.then !== p.first)
        ? <RenewalDiffers first={firstYearCents(r.price)} renew={r.price?.renewCents} price={p.then} />
        : null;
      if (!p.first && !renewal && !least) return t('notYet');
      return (
        <CellLines>
          {p.first ? <Amount value={p.first} /> : t('notYet')}
          {renewal}
          {p.first && p.list && p.discountEnds ? <RowNote>{t('prices.off', { price: p.list, date: formatDate(p.discountEnds) })}</RowNote> : null}
          {least}
        </CellLines>
      );
    };
    return [
      // Keep a full line for the name, including endings longer than the usual three letters. A long name wraps, and one
      // cut in a narrow terminal keeps its ending (two endings of one name never read the same).
      col.accessor('name', { header: t('col.name'), meta: { pinned: true, minWidth: 160, wraps: true, listWraps: true, cut: 'start' }, cell: (c) => (
        <CellLines>
          <Name name={c.getValue()} />
          {c.getValue() === lowestName && <LowestPrice />}
        </CellLines>
      ) }),
      // The results' order: Cheapest first year by the price each check answered; else what a person acts on first, the
      // lowest first year at the top.
      col.accessor((r) => (cheapView ? cheapRank(r) : !r.pending && r.name === lowestName ? -1 : rowRank(r)), {
        id: 'status',
        header: t('col.answer'),
        meta: { size: 'fit', cut: 'never', fitMetrics: statusPillMetrics(true), fitText: (r: FindRow) => answerWords(t, r), priority: 1, list: 'status', listWraps: true },
        cell: (c) => <StatusPill plain wrap tone={c.row.original.pending ? 'neutral' : CHECK_TONE[c.row.original.status]} dot>{answerWords(t, c.row.original)}</StatusPill>,
      }),
      col.accessor((r) => firstYearCents(r.price), {
        id: 'first',
        header: t('col.firstYear'),
        // The table's First year column: the price (a running discount says its list price and end date, wrapping), or,
        // for a name without a price, why. List rows and cards use the list-only fields below instead, so a reason never
        // reads under the "First year" label.
        meta: { priority: 2, align: 'end', wraps: true, list: false, minWidth: 280 },
        cell: ({ row: { original: r }, table }) => (QUOTABLE.has(r.status) ? firstLines(r, !table.getColumn('then')?.getIsVisible()) : <RowNote>{whyNot(t, r)}</RowNote>),
      }),
      col.accessor((r) => firstYearCents(r.price), {
        id: 'firstList',
        header: t('col.firstYear'),
        meta: { table: false, list: 'meta', listLabel: true, listWraps: true, cut: 'never', fitText: (r: FindRow) => (QUOTABLE.has(r.status) ? firstWords(t, r) : '') },
        cell: ({ row: { original: r }, table }) => (QUOTABLE.has(r.status) ? firstLines(r, !table.getColumn('then')?.getIsVisible()) : ''),
      }),
      col.accessor((r) => r.price?.renewCents ?? null, {
        id: 'then',
        header: t('col.thenYear'),
        // On the web it always stands beside the first year.
        meta: { width: '150px', priority: hostEnv().browserPage === true ? 1 : 3, align: 'end', list: 'meta', listLabel: t('price.thenLabel'), listWraps: true },
        // Louder when it is at least twice the first year's price (a cheap first year that renews dear); multi-year minimums sit in the price meta here.
        cell: (c) => {
          const r = c.row.original;
          if (!QUOTABLE.has(r.status)) return '';
          const p = priceWords(r.price).then;
          const min = tldFor(r.name, tlds.data)?.minYears;
          // A renewal not known says so (never a zero); a longer least term shows whatever the renewal says.
          const figure = !p ? t('price.renewUnknown')
            : renewJumps(firstYearCents(r.price), r.price?.renewCents)
              ? <StatusPill plain icon="warn" tone="warn" tip={t('price.renewJumpTip')}>{p}</StatusPill>
              // Quieter than the first year beside it: that is the price paid now.
              : p;
          if (!min || min <= 1) return figure;
          return (
            <CellLines>
              {figure}
              <RowNote>{t('find.minimum', { count: min })}</RowNote>
            </CellLines>
          );
        },
      }),
      // WHOIS privacy included with the name's ending, once the catalogue says it for an ending.
      ...(privacyKnown
        ? [col.accessor((r) => (QUOTABLE.has(r.status) && tldFor(r.name, tlds.data)?.whoisPrivacy === true ? 1 : 0), {
            id: 'privacy', header: t('col.privacy'), meta: { width: '170px', priority: 4, list: 'meta' as const, listWraps: true },
            cell: (c) => (QUOTABLE.has(c.row.original.status) && tldFor(c.row.original.name, tlds.data)?.whoisPrivacy === true ? <StatusPill plain icon="check" tone="ok">{t('price.privacyIncluded')}</StatusPill> : ''),
          })]
        : []),
      // In cards, every answer uses the bottom band (the reason here, or the price action on available names).
      col.accessor((r) => (QUOTABLE.has(r.status) ? '' : whyNot(t, r)), {
        id: 'why',
        header: t('col.note'),
        meta: { table: false, list: 'meta', card: 'foot', listWraps: true },
      }),
    ];
  }, [t, privacyKnown, tlds.data, lowestName, cheapView]);
  // All | Available only: the names that can be bought now (a name still being checked joins once it answers
  // Available). Load more still checks more endings while only the available names show. Stable between renders (the
  // kit's contract): the view recounts only when the words change.
  const filters = useMemo<readonly ViewFilter<FindRow>[]>(() => [{
    id: 'only', label: t('find.filter.show'), display: 'segmented', required: true, defaultValue: 'all',
    value: (r) => (!r.pending && r.status === 'available' ? ['all', 'available'] : ['all']),
    options: [{ value: 'all', label: t('find.filter.all') }, { value: 'available', label: t('find.filter.availableOnly') }],
  }], [t]);
  // At the price list's own address its plain keys (sort, page) are that list's: the results keep theirs apart.
  const pricesOwnKeys = usePathname().endsWith('/tlds');
  const view = useDataView<FindRow>({
    ...(pricesOwnKeys && { param: 'found' }),
    rows,
    columns,
    getRowId: (r) => r.name,
    // The names typed just above and their endings: a second box would only filter them.
    search: false,
    filters,
    sort: 'status',
    // Every name asked so far shows (each appears at once as "Checking…"); Load more asks the next ones.
    isLoading: false,
    // One error surface: a check that could not be answered shows as one band in the results (the page's sentence, the
    // kit's Details, Try again), never also as the table's own failure.
    error: undefined,
  });
  const onlyShown = view.filterValue('only');
  const onlyAvailable = onlyShown?.kind === 'single' && onlyShown.value === 'available';
  // A check is out or released and about to go (a batch of the search, or one checked again by itself).
  const checking = checks.busy || (run !== null && ((run.error === null && run.states.includes('waiting')) || run.target?.state === 'waiting'));
  // The focus hand-off after a keyboard press of Results' own buttons (above), checked after every render: the button is
  // still there and focused (kept), there and not focused (the person moved on: ended), or gone (Results takes the focus
  // if it went to the page).
  useEffect(() => {
    const from = handOff.current;
    if (!from) return;
    if (from.isConnected) {
      if (hostEnv().browserPage !== true || document.activeElement !== (from as unknown)) handOff.current = null;
      return;
    }
    handOff.current = null;
    if (hostEnv().browserPage === true && (document.activeElement === null || document.activeElement === document.body)) focusSection('domains-results');
  });
  // Available only with nothing to show: still checking; no name has a definite answer yet; or none so far is available.
  const availableNone = checking
    ? { title: t('find.availableNone.checking'), body: t('find.availableNone.checkingBody') }
    : answered.size === 0
      ? { title: t('find.availableNone.unsure'), body: t('find.availableNone.unsureBody') }
      : { title: t('find.availableNone.title'), body: more ? t('find.availableNone.more') : t('find.availableNone.all') };
  // Busy while names typed alone wait for the endings (unless reading them failed). A check being out keeps the box open:
  // the rows say "Checking…", and a new search (Enter or Check) drops the one shown.
  const busy = waiting !== null && !endingsFailed;
  // The refusal Try again answers first: a batch checked again by itself, then the search's own refused batch.
  const err = run && targetFailed ? run.target!.error : run && failedAt >= 0 ? run.error : null;
  const errCode = err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string' ? (err as { code: string }).code : null;
  const failed = err ? (errCode === 'DOMAINS_TEMPORARILY_UNAVAILABLE' ? t('find.down') : (refusalText(t, errCode) ?? t('find.failed'))) : undefined;
  // A search whose first check failed before any answer: its band stands alone, with no table and no note under it.
  // Rows shown before stay (as "Not checked yet") through any later refusal.
  const downOnly = failed !== undefined && run !== null && !run.answeredOnce;
  // The note under the results, true to what shows: names typed alone left out; a refused check or a pause (each has its
  // own band and button, so the note names no button); how far the names typed alone got while Load more is drawn;
  // names that couldn't be checked; every ending checked (only when every name of the queue really was); or that the
  // price is checked again.
  const q = search?.queue;
  // The names typed without an ending, as typed: the note names the one every ending was checked for.
  const bareTyped = (search?.typed ?? []).filter(isBareName);
  const turns = q ? turnsAnswered(q, answered) : 0;
  const settled = run !== null && run.states.every((s) => s === 'done' || s === 'down');
  const unchecked = run !== null && run.batches.some((b) => b.some((n) => !checkedFor(run.answers.get(n))));
  // How far the names typed alone got, in the words of the endings they went under.
  const progress = (count: number, total: number): string => (cheapView
    ? t(q!.bare > 1 ? 'find.cheapMoreEach' : 'find.cheapMore', { count, total })
    : t(q!.bare > 1 ? 'find.moreEach' : 'find.more', { count, total }));
  const note = !q || !run || downOnly ? undefined
    : q.noEndings ? t('find.noEndings')
      : failedAt >= 0 || targetFailed || paused ? t('find.recheck')
        : q.bare > 0 && more && turns > 0 ? progress(turns, q.endings)
          : settled && unchecked ? t('find.someUnchecked')
            : q.bare > 0 && settled && runCursor(run) >= run.queue.length ? (q.bare > 1 ? t('find.allChecked') : t('find.allCheckedName', { name: bareTyped[0] ?? '' }))
              : t('find.recheck');
  // While a batch is being checked, the line under Results says so (its names answer together, and the slowest case
  // takes a while); then the note. Names typed alone left out (no ending on sale) are said first, also while the full
  // names are out. One live line, kept in place through the search.
  const out = run !== null && checking && !downOnly && !q?.noEndings ? batchOut(run) : null;
  const statusWords = out ? t('find.checkBatch', { count: out.length }) : note;
  // An order of this name whose answer was lost (held, here or before a reload): its checkout opens whatever the check
  // answers now (the order may have taken the name: "taken"), so its band and the same-order resend show.
  const buy = useWrite<BuyVars>('register');
  // Every name with a held order, link or not: its row offers the held checkout whatever the check answers now.
  const heldNames = new Set(heldFor(buy as never, () => true).map((h) => (h.identity as { n?: unknown } | null)?.n).filter((n): n is string => typeof n === 'string'));
  const heldBuy = quoteOf ? heldNames.has(quoteOf) : false;
  const found = quoteOf ? rows?.find((r) => r.name === quoteOf && !r.pending) : undefined;
  const offered = useMemo<CheckResult | undefined>(() => (quoteOf && found && (QUOTABLE.has(found.status) || heldBuy) ? found
    : quoteOf && heldBuy && namesOf(quoteOf).length === 1 ? { name: namesOf(quoteOf)[0]!, status: 'taken' as const, price: null, modes: [] }
      : undefined), [quoteOf, found, heldBuy]);
  // An opened checkout stays open while its row is checked again (Refresh, the same names again): only closing it,
  // another name's price, or another account, realm or generation ends it, so what the person chose or typed there is
  // never lost to a re-check.
  const [kept, setKept] = useState<{ result: CheckResult; ctx: string } | null>(null);
  const keptOk = kept !== null && !!quoteOf && kept.ctx === checks.ctx && kept.result.name === quoteOf;
  useEffect(() => {
    if (kept && !keptOk) setKept(null);
    else if (offered && (!kept || kept.result.name !== offered.name || kept.result.status !== offered.status || kept.result.price !== offered.price)) {
      setKept({ result: offered, ctx: checks.ctx });
    }
  }, [kept, keptOk, offered, checks.ctx]);
  const open = offered ?? (keptOk ? kept.result : undefined);
  // A price link whose name answered with no checkout to open (taken now, no order held, no checkout kept open) is used
  // up: closed, so a realm switch or a reload does not check it again; its answer stays shown. A refused check keeps it
  // (Try again may still open the checkout).
  const usedUp = !!quoteOf && !!found && checkedFor(found) && !QUOTABLE.has(found.status) && !heldBuy && !keptOk;
  // These clean-ups write the address after an answer comes in: only while it is still this page's address. Once the
  // person went to another page (this one stays drawn while that one loads), the address is that page's own.
  const liveAddress = useLiveLocation();
  const here = usePathname();
  useEffect(() => {
    if (!usedUp || !quoteRaw) return;
    const now = liveAddress();
    if (now.pathname === here && new URLSearchParams(now.searchStr).get('quote') === quoteRaw) closeQuote();
  }, [usedUp, quoteRaw, closeQuote, liveAddress, here]);
  // The checkout choices an Add funds return carries (`co`) belong to the name of the address that carries them: gone
  // with that price link, they never reach another name's checkout (the name's own checkout takes them as it opens).
  const [co, setCo] = useSearchParam('co');
  // The price (Buy, See the price, or a held order) of another name over them: its address is pushed with a copy of them (the link's
  // own address keeps them, for Back and Try again), and its checkout is drawn only once the copy left that address.
  const [pushedOver, setPushedOver] = useState<{ co: string; name: string } | null>(null);
  if (co === undefined && pushedOver !== null) setPushedOver(null);
  const seePrice = (name: string) => {
    setPushedOver(co !== undefined && quoteOf !== name ? { co, name } : null);
    openQuote(name);
  };
  const foreignCo = co !== undefined && pushedOver !== null && pushedOver.co === co && pushedOver.name === quoteOf;
  useEffect(() => {
    if (co === undefined || (quoteRaw && !foreignCo)) return;
    const now = liveAddress();
    const params = new URLSearchParams(now.searchStr);
    // An empty quote (`?quote=`) is no quote: the address the router writes leaves it out.
    if (now.pathname === here && params.get('co') === co && (params.get('quote') || undefined) === (quoteRaw || undefined)) setCo(undefined, { replace: true });
  }, [co, quoteRaw, foreignCo, setCo, liveAddress, here]);
  // What the search says of the open name now, from its last answer (kept while it is checked again): still available,
  // no longer available, or not known (no answer: never asked in this search, or its re-check was refused; or an answer
  // that couldn't check it). The checkout keeps its form and offers no new purchase until it is available again; a held
  // order of the name is still recovered there.
  const lastAnswer = quoteOf ? run?.answers.get(quoteOf) : undefined;
  const availability: 'ok' | 'gone' | 'unknown' = !lastAnswer || !isChecked(lastAnswer) ? 'unknown' : QUOTABLE.has(lastAnswer.status) ? 'ok' : 'gone';
  // A name not known now is checked again from the checkout itself (its form stays): its own batch, by the runner. Only
  // a name of the search shown has a batch; for another one (a held order's checkout opened over a different search)
  // the checkout offers no Check again, and its footer says to check the name first.
  const inSearch = !!quoteOf && !!run?.batches.some((b) => b.includes(quoteOf));
  const recheck = () => {
    if (quoteOf) checks.recheck(quoteOf);
  };
  // The cards under an empty box show the endings as on sale now: an offer that ends while the page is open leaves them
  // when it ends (the page reads the offers again then, as a new search does).
  const [offersAt, setOffersAt] = useState(() => Date.now());
  const nextEnd = nextOfferEnd(tlds.data, offersAt);
  useEffect(() => {
    if (nextEnd === null) return;
    const timer = setTimeout(() => setOffersAt(Date.now()), Math.min(Math.max(nextEnd - Date.now(), 0) + 50, 2_147_483_647));
    return () => clearTimeout(timer);
  }, [nextEnd, offersAt]);
  const offers = useMemo(() => liveOffers(tlds.data, offersAt), [tlds.data, offersAt]);
  // The catalogue's most wanted endings when it ranks them, else the page's own short list.
  const popular = popularEndings(offers, POPULAR).flatMap((ending) => {
    const offer = offers.find((r) => r.tld.toLowerCase() === ending);
    if (!offer) return [];
    const { first, then } = priceWords(offer);
    return first ? [{ ending: `.${ending}`, first, then, offer }] : [];
  });
  const lowestPopular = lowestFirstYear(popular, (r) => r.offer);
  const card = (offer: Tld | undefined) => {
    if (!offer) return [];
    const { first, then } = priceWords(offer);
    return first ? [{ ending: `.${offer.tld.toLowerCase()}`, first, then, offer }] : [];
  };
  // Under them, more low-priced endings: the cheapest first years of the rest, as many as the popular strip. One
  // that renews dear is shown too: its card says the renewal, with a warning.
  const cheapest = cheapestEndings(offers, popular.map((p) => p.ending.slice(1)), POPULAR.length).flatMap(card);
  // Under an empty box, what the choice checks: Suggested shows the popular strip and the more low-priced endings;
  // Cheapest first year the first endings it checks, in its order (a dear renewal included, and said).
  // Each card from the record the ranking took (the first priced one of its ending).
  const groups = (mode === 'cheapest'
    ? [{ id: 'cheapest', heading: t('find.cheapest'), cards: rankByFirstYear(offers).slice(0, POPULAR.length).flatMap((e) => card(onSale(offers).find((r) => r.tld.toLowerCase() === e))), lowest: undefined }]
    : [
        { id: 'popular', heading: t('find.popular'), cards: popular, lowest: lowestPopular?.offer },
        { id: 'more', heading: t('find.moreLowPrices'), cards: cheapest, lowest: undefined },
      ]).filter((g) => g.cards.length > 0);
  // The endings choice: off for full names only (each is checked as typed; never while a name is half typed, nor for
  // too many names, which the field refuses); its help says what a change does.
  const bareTypedNow = typed.some(isBareName);
  const fullOnly = typed.length > 0 && !endingOnly && typed.length <= CHECK_MAX && typed.every((n) => n.includes('.'));
  const web = hostEnv().browserPage === true;
  return (
    <Frame
      title={t(buyable ? 'buy.domain' : 'find.title')}
      {...(web ? { why: t('find.why') } : {})}
      views={views}
      notice={endingsFailed ? (
        <Band tone="warn" icon="warn" error={tlds.error} actions={<Button variant="secondary" size="sm" icon="reload" busy={tlds.isFetching} onPress={() => void tlds.refetch()}>{t('tryAgain')}</Button>}>
          {t('find.endingsFailed')}
        </Band>
      ) : undefined}
    >
      {/* On the web it has no ground and no line of its own, and the field stands at its edge: a cut would only take the field's focus ring. */}
      <div {...(web ? undefined : discoverCut)} className={s.discover} data-large={web ? '' : undefined}>
        <div className={s.entry}>
          <Stack gap={4}>
            {web ? <h2 className={s.ask}>{t('find.lead')}</h2> : <Stack gap={1}><Lead>{t('find.lead')}</Lead><RowNote>{t('find.subtitle')}</RowNote></Stack>}
            {/* The field stays free while names typed alone wait for the endings: an edit drops them (Check stays busy). */}
            <Form onSubmit={submit} layout="bare" busy={busy} lockFields={false}>
              <Row gap={2} align="start" className={s.asks}>
                <div className={s.query}>
                  <TextField
                    aria-label={t('find.names')}
                    value={text}
                    prefix={<Icon name="search" />}
                    onChange={(v) => {
                      setEditing(true);
                      setText(v);
                      setProblem(undefined);
                      // A change of the names ends the search shown (its request too) and drops names waiting for the
                      // endings; the new names are checked after a pause. One that leaves them as they were (a space, a
                      // capital) keeps both.
                      const next = namesOf(v);
                      if (search !== null && !(sameNames(search.typed, next) && search.mode === modeFor(next))) {
                        checks.stop();
                        setSearch(null);
                      }
                      if (waiting !== null && !sameNames(waiting, next)) setWaiting(null);
                      // A price link whose name has no checkout to show (taken now) gives way to what is typed.
                      if (quoteOf && !open && !sameNames(namesOf(quoteOf), next)) closeQuote();
                    }}
                    inputRef={field}
                    placeholder={t('find.placeholder')}
                    errorMessage={problem}
                    autoComplete="off"
                    spellCheck="false"
                  />
                </div>
                <Button variant="primary" type="submit" busy={busy}>
                  {t('find.check')}
                </Button>
              </Row>
            </Form>
            {/* The web keeps the choice of endings in one button under the field; it names what is chosen. */}
            {web ? (
              <div className={s.endings}>
                <ActionMenu
                  label={t('find.endings.label')}
                  trigger={<Button size="sm" icon="filter" iconEnd="chevron-down" chip={false}>{t('find.endings.now', { which: t(`find.endings.${mode}`) })}</Button>}
                  items={[{
                    id: 'endings', label: t('find.endings.label'), select: 'one', current: mode,
                    items: (['suggested', 'cheapest'] as const).map((id) => ({
                      id, label: t(`find.endings.${id}`), icon: id === 'suggested' ? 'globe' as const : 'wallet' as const /* not 'star': the menus draw GitHub's mark for it */, onAction: () => chooseEndings(id),
                      ...(fullOnly ? { isDisabled: true, disabledReason: t('find.endings.fullOnly') } : {}),
                    })),
                  }]}
                />
              </div>
            ) : null}
            {!web && <SegmentedControl<EndingMode>
              label={t('find.endings.label')}
              showLabel
              fit="content"
              items={[{ id: 'suggested', label: t('find.endings.suggested') }, { id: 'cheapest', label: t('find.endings.cheapest') }]}
              value={mode}
              onChange={chooseEndings}
              isDisabled={fullOnly}
              description={fullOnly ? t('find.endings.fullOnly') : bareTypedNow && !halfTyped && typed.length <= CHECK_MAX ? t('find.endings.change') : t('find.help')}
            />}
          </Stack>
        </div>
        {!web && <div className={s.art}><Drawing art={artDomain} grain={3} /></div>}
        {/* Its line (no card scope: it holds a form and the artwork, never a card). Last: the panel is a two-column grid,
            and in the terminal the line is an unsized node in flow, so first it would take the form's column. */}
        {!web && <CardEdge />}
      </div>
      {/* On the web the endings on offer stand here until names are checked; then the answers take their place. The price
          list's own address keeps the whole table, with its search, its fees and its terms. */}
      {web && search === null && (pricesOwnKeys ? <PriceList calm /> : (
        <>
          <Endings
            offers={tlds.data && offers}
            popular={popularEndings(offers, POPULAR)}
            mode={mode}
            chosen={typed.length === 1 && endingOnly ? typed[0]!.slice(1) : undefined}
            error={tlds.error}
            onRetry={() => void tlds.refetch()}
            onPick={pickEnding}
          />
          <OtherWays />
        </>
      ))}
      {!web && !text && !quoteOf && groups.length > 0 && (
        <Stack gap={3}>
          {/* Each group under its heading, the first one beside See all prices: one card drawing for all. */}
          {groups.map((g, i) => (
            <Fragment key={g.id}>
              {i === 0 ? (
                <Row justify="between" wrap>
                  <Lead>{g.heading}</Lead>
                  <PageLinkTo href={links.prices}>{t('find.explore')}</PageLinkTo>
                </Row>
              ) : <Lead>{g.heading}</Lead>}
              <div className={s.tlds}>
                {g.cards.map((c) => <EndingCard key={c.ending} card={c} lowest={c.offer === g.lowest} />)}
              </div>
            </Fragment>
          ))}
        </Stack>
      )}
      {search !== null && run !== null && (
        <SubSection
          id="domains-results"
          title={t('find.results')}
          state={{ kind: 'ready' }}
        >
          <Stack gap={3}>
            {/* One live line: the batch being checked, then the note (no description beside it says the same). */}
            <ResultsLine>{statusWords}</ResultsLine>
            {failed ? (
              <Band tone="warn" icon="warn" error={err} actions={<Button variant="secondary" size="sm" icon="reload" busy={checks.busy} onPress={(e) => pressed(e, checks.retry)}>{t('tryAgain')}</Button>}>
                {failed}
              </Band>
            ) : paused ? (
              // A pause has its own way on, also when every row already shows.
              <Band tone="neutral" icon="pause" actions={<Button variant="secondary" size="sm" busy={checks.busy} onPress={(e) => pressed(e, loadMore)}>{t('find.carryOn')}</Button>} /* noDetails: a state of the search, not a failed request */>
                {t('find.paused')}
              </Band>
            ) : null}
            {downOnly ? null : (
              <>
                <DataTable
                  fill={false}
                  label={t('find.results')}
                  // A table compares names and prices, where every price column has room.
                  presentation={cards ? 'cards' : undefined}
                  columns={columns}
                  view={view}
                  toolbarSize="32"
                  onRetry={checks.retry}
                  // A check of the search on its way is kept: read again, it would be answered twice.
                  onRefresh={() => (run && onItsWay(run) ? undefined : checks.rerun())}
                  noMatch={t('noMatch')}
                  countLabel={(n) => t('find.count', { count: n })}
                  // Only a name with a price has a checkout to open; the others say why in their footer. The card shows
                  // the price already, so the button says Buy wherever the checkout can take the order.
                  actions={(r) => (heldNames.has(r.name) ? [{ id: 'held', label: t('find.reviewHeld'), inline: true, onAction: () => seePrice(r.name) }]
                    : QUOTABLE.has(r.status) ? [{ id: 'price', label: buyable ? t('buy.ctaNoPrice') : t('find.seePrice'), inline: true, onAction: () => seePrice(r.name) }]
                      : [])}
                  storageKey="domains-results"
                  // Available only with no name available: still checking, no definite answer yet, or none so far.
                  {...(onlyAvailable ? { emptySpec: { icon: 'globe' as const, action: 'none' as const, ...availableNone } } : { empty: null })}
                />
                {/* The next endings of the names typed alone (only those leave more to check). */}
                {more ? (
                  <Row justify="end">
                    <Button variant="secondary" size="sm" busy={checks.busy} onPress={(e) => pressed(e, loadMore)}>
                      {search.queue.bare > 0 ? t('find.checkMore') : t('find.loadMore')}
                    </Button>
                  </Row>
                ) : onlyAvailable && checking && view.matched > 0 ? (
                  // Available only, the last endings out: the names shown stay, and this says more may join them.
                  <RowNote>{t('find.stillChecking')}</RowNote>
                ) : null}
              </>
            )}
          </Stack>
        </SubSection>
      )}
      {open && !foreignCo && (
        <CheckoutDrawer
          key={open.name}
          result={open}
          availability={availability}
          {...(inSearch ? { recheck: { run: recheck, busy: checks.busy } } : {})}
          onClose={closeQuote}
          onDone={(order) => {
            setPlaced({ name: open.name, order });
            closeQuote();
          }}
        />
      )}
    </Frame>
  );
}
