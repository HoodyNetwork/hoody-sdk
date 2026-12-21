// Find a domain: the person types up to 10 names, sees each name's answer (available, taken, premium, ...) with what
// it costs a year, and opens one available name's checkout (Checkout.tsx): the price for 1 or more years, the owner, and
// Buy. A name without a price says why in its row. While buying is switched off the price shows with Buy off.
// A name typed without its ending is checked under the endings on sale once they are read (never sent as typed), most
// likely first (the endings the name suggests, then the popular ones, then the rest), the names typed alone taking
// turns; the cheapest available first year among the answers is marked. A full name is checked as typed. The checks go
// up to ten names a request, one request after another (useCheckRun): the first ten by themselves, then ten more per
// Load more. A name being checked shows at once as "Checking…" and gets its answer in place; a name
// whose check was refused shows "Not checked yet" until Try again. With no ending on sale a name typed alone is not sent
// at all: the full names typed with it are checked, and the page says why.
import {
  Band, Button, CellLines, DataTable, DetailPage, Form, Icon, Lead, PageLinkTo, Row, RowNote, Stack, StatusPill, SubSection, TextField, createColumnHelper, formatDate, statusPillMetrics, useDataView, useDrawerParam, useGo, useStrings, type ViewFilter,
} from '@kit';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { runCursor, useCheckRun, useTlds, useWrite, type BuyVars } from '../data';
import {
  CHECK_MAX, FIND_BATCH, QUOTABLE, cheapestEndings, findQueue, isChecked, firstBatches, firstYearCents, isBareName, lowestFirstYear, namesOf, popularEndings, priceWords, renewJumps, tldFor, turnsAnswered,
  type CheckResult, type FindQueue, type Tld,
} from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import { Amount, Globe, LowestPrice, Name, POPULAR, RenewalNote } from './Collection';
import { Orbit } from './Orbit';
import s from './Domains.module.css';
import { CheckoutDrawer } from './Checkout';
import { CHECK_TONE, heldFor, refusalText, useViews, type T } from './common';

/** One row of the results: a name's answer, or a name still being checked (`pending`), in its place in the search. */
interface FindRow extends CheckResult {
  readonly order: number;
  readonly pending: boolean;
}
/** A search: the names as typed (its identity) and its whole queue of names. Its batches and answers are the runner's. */
interface Search {
  readonly id: number;
  readonly typed: readonly string[];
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

/** One ending's card under an empty search: its first year, a different renewal and a longer least term. */
function EndingCard({ card: { ending, first, then, offer }, lowest = false }: { card: { ending: string; first: string; then: string | null; offer: Tld }; lowest?: boolean }) {
  const t = useStrings(strings);
  return (
    <div className={s.tld}>
      <Stack gap={2}>
        <Row gap={1} wrap justify="between">
          <Lead>{ending}</Lead>
          {lowest && <LowestPrice popular />}
        </Row>
        <Amount value={t(offer.discount || then !== first ? 'find.available' : 'find.fee', { price: first })} />
        {then !== first && <RenewalNote price={then} />}
        {offer.minYears && offer.minYears > 1 ? <RowNote>{t('find.minimum', { count: offer.minYears })}</RowNote> : null}
      </Stack>
    </div>
  );
}

export function Find() {
  const t = useStrings(strings);
  const views = useViews('find');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string | undefined>(undefined);
  // The search shown (null before the first one). Kept on the page, never in the address.
  const [search, setSearch] = useState<Search | null>(null);
  const searches = useRef(0);
  const checks = useCheckRun();
  const tlds = useTlds();
  const privacyKnown = (tlds.data ?? []).some((r) => r.whoisPrivacy !== null);
  const [quoteRaw, openQuote, closeQuote] = useDrawerParam('quote');
  // The name a link asks the price of, as the check names it (lower case, no trailing dot): "Example.COM" opens too.
  const quoteName = quoteRaw ? namesOf(quoteRaw)[0] : undefined;
  const quoteOf = quoteName ?? quoteRaw;
  const go = useGo();
  // An order the checkout placed: opened once the checkout has closed (its name, and the order's id when it named one).
  const [placed, setPlaced] = useState<{ name: string; order: string | null } | null>(null);
  useEffect(() => {
    if (placed && !quoteOf) go(placed.order ? links.order(placed.order) : links.domain(placed.name));
  }, [placed, quoteOf, go]);
  // A link (or a reload) that opens a name's price checks that name again: the names typed before are not kept anywhere.
  /** Starts a search over `queue` (the one shown, and its request, end at once). */
  const begin = (typed: readonly string[], queue: FindQueue) => {
    searches.current += 1;
    setSearch({ id: searches.current, typed, queue });
    checks.start(searches.current, queue.names, firstBatches(queue));
  };
  useEffect(() => {
    if (quoteOf && search === null && searches.current === 0 && namesOf(quoteOf).length === 1) {
      const name = namesOf(quoteOf)[0]!;
      setText(quoteOf);
      begin([name], { names: [name], turns: [-1], turnNames: [], bare: 0, endings: 0, noEndings: false });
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
    // A name typed alone ("example") is checked under the endings on sale, most likely first, each such name in turn;
    // with none on sale it is not sent at all (the field says why when nothing else is left to check).
    const queue = findQueue(typed, onSale(catalogue));
    if (queue.names.length === 0) {
      checks.stop();
      setSearch(null);
      return setProblem(t('find.noEndings'));
    }
    // The same names again (as typed, and the same queue): every batch asked is read again, one request after another.
    if (search && checks.run.id === search.id && sameNames(search.typed, typed) && sameNames(search.queue.names, queue.names)) return checks.rerun();
    begin(typed, queue);
  };
  const typed = useMemo(() => namesOf(text), [text]);
  // Checked as the person types: a short pause after the last key starts the search (once the endings are read, so a
  // name typed alone is never sent as typed). The same names as the search shown are not sent again.
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    if (!editing || quoteOf || !tlds.data || typed.length === 0 || typed.length > CHECK_MAX) return;
    if (search && sameNames(search.typed, typed)) return;
    const timer = setTimeout(() => searchFor(typed, tlds.data), 420);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- searchFor only starts a search; it runs on what was typed
  }, [editing, quoteOf, typed, tlds.data, search]);
  const submit = () => {
    if (typed.length === 0) return setProblem(t('find.problem.none'));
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
  // The endings could not be read while names typed alone wait on them: said so, with Try again.
  const endingsFailed = waiting !== null && !tlds.data && !!tlds.error && !tlds.isFetching;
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
  // Compare actual available quotes, never the catalogue rate for a premium or taken name (nor a name being checked).
  const lowestName = lowestFirstYear(rows ?? [], (r) => (!r.pending && QUOTABLE.has(r.status) ? r.price : null))?.name;
  const columns = useMemo(
    () => [
      // Keep a full line for the name, including endings longer than the usual three letters. A long name cut in a
      // narrow terminal keeps its ending (two endings of one name never read the same).
      col.accessor('name', { header: t('col.name'), meta: { pinned: true, minWidth: 160, listWraps: true, cut: 'start' }, cell: (c) => (
        <Row gap={2} wrap>
          <Name name={c.getValue()} />
          {c.getValue() === lowestName && <LowestPrice />}
        </Row>
      ) }),
      col.accessor((r) => (!r.pending && r.name === lowestName ? -1 : rowRank(r)), {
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
        meta: { priority: 2, align: 'end', wraps: true, list: false, minWidth: 150 },
        cell: (c) => (QUOTABLE.has(c.row.original.status) ? firstWords(t, c.row.original) : whyNot(t, c.row.original)),
      }),
      col.accessor((r) => firstYearCents(r.price), {
        id: 'firstList',
        header: t('col.firstYear'),
        meta: { table: false, list: 'meta', listLabel: true, listWraps: true, cut: 'never', fitText: (r: FindRow) => (QUOTABLE.has(r.status) ? firstWords(t, r) : '') },
        cell: ({ row: { original: result }, table }) => {
          if (!QUOTABLE.has(result.status)) return '';
          const p = priceWords(result.price);
          if (!p.first) return t('notYet');
          return (
            <CellLines>
              <Amount value={p.first} />
              {p.then !== p.first && !table.getColumn('then')?.getIsVisible() && <RenewalNote price={p.then} />}
              {p.list && p.discountEnds ? <RowNote>{t('prices.off', { price: p.list, date: formatDate(p.discountEnds) })}</RowNote> : null}
            </CellLines>
          );
        },
      }),
      col.accessor((r) => r.price?.renewCents ?? null, {
        id: 'then',
        header: t('col.thenYear'),
        meta: { width: '150px', priority: 3, align: 'end', list: 'meta', listLabel: t('price.thenLabel'), listWraps: true },
        // Louder when it is at least twice the first year's price (a cheap first year that renews dear); multi-year minimums sit in the price meta here.
        cell: (c) => {
          const r = c.row.original;
          if (!QUOTABLE.has(r.status)) return '';
          const p = priceWords(r.price).then;
          if (!p) return t('notYet');
          const min = tldFor(r.name, tlds.data)?.minYears;
          const figure = renewJumps(firstYearCents(r.price), r.price?.renewCents)
            ? <StatusPill plain dot tone="warn" tip={t('price.renewJumpTip')}>{p}</StatusPill>
            : <Amount value={p} />;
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
    ],
    [t, privacyKnown, tlds.data, lowestName],
  );
  // All | Available only: the names that can be bought now (a name still being checked joins once it answers
  // Available). Load more still checks more endings while only the available names show. Stable between renders (the
  // kit's contract): the view recounts only when the words change.
  const filters = useMemo<readonly ViewFilter<FindRow>[]>(() => [{
    id: 'only', label: t('find.filter.show'), display: 'segmented', required: true, defaultValue: 'all',
    value: (r) => (!r.pending && r.status === 'available' ? ['all', 'available'] : ['all']),
    options: [{ value: 'all', label: t('find.filter.all') }, { value: 'available', label: t('find.filter.availableOnly') }],
  }], [t]);
  const view = useDataView<FindRow>({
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
  const note = !q || !run || downOnly ? undefined
    : q.noEndings ? t('find.noEndings')
      : failedAt >= 0 || targetFailed || paused ? t('find.recheck')
        : q.bare > 0 && more && turns > 0 ? (q.bare > 1 ? t('find.moreEach', { count: turns, total: q.endings }) : t('find.more', { count: turns, total: q.endings }))
          : settled && unchecked ? t('find.someUnchecked')
            : q.bare > 0 && settled && runCursor(run) >= run.queue.length ? (q.bare > 1 ? t('find.allChecked') : t('find.allCheckedName', { name: bareTyped[0] ?? '' }))
              : t('find.recheck');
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
  // The catalogue's most wanted endings when it ranks them, else the page's own short list.
  const popular = popularEndings(tlds.data, POPULAR).flatMap((ending) => {
    const offer = tlds.data?.find((r) => r.tld.toLowerCase() === ending);
    if (!offer) return [];
    const { first, then } = priceWords(offer);
    return first ? [{ ending: `.${ending}`, first, then, offer }] : [];
  });
  const lowestPopular = lowestFirstYear(popular, (r) => r.offer);
  // Under them, the cheapest first years of the rest, as many as the popular strip; an ending that renews dear is left out.
  const cheapest = cheapestEndings(tlds.data, popular.map((p) => p.ending.slice(1)), POPULAR.length).flatMap((offer) => {
    const { first, then } = priceWords(offer);
    return first ? [{ ending: `.${offer.tld.toLowerCase()}`, first, then, offer }] : [];
  });
  return (
    <DetailPage
      header={{ title: t('find.title'), subtitle: t('find.subtitle'), appearance: 'display', leading: <Globe large /> }}
      views={views}
      banner={endingsFailed ? (
        <Band tone="warn" icon="warn" error={tlds.error} actions={<Button variant="secondary" size="sm" icon="reload" busy={tlds.isFetching} onPress={() => void tlds.refetch()}>{t('tryAgain')}</Button>}>
          {t('find.endingsFailed')}
        </Band>
      ) : undefined}
      state={{ kind: 'ready' }}
    >
      <div className={s.discover}>
        <div className={s.entry}>
          <Stack gap={4}>
            <Lead>{t('find.lead')}</Lead>
            <Form onSubmit={submit} layout="bare" busy={busy}>
              <Row gap={2} align="start">
                <div className={s.query}>
                  <TextField
                    aria-label={t('find.names')}
                    value={text}
                    prefix={<Icon name="search" />}
                    onChange={(v) => {
                      setEditing(true);
                      setText(v);
                      setProblem(undefined);
                      // The search shown ends with the change (its request too); the new names are checked after a pause.
                      if (search !== null) {
                        checks.stop();
                        setSearch(null);
                      }
                    }}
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
            <RowNote>{t('find.help')}</RowNote>
          </Stack>
        </div>
        <Orbit />
      </div>
      {!text && !quoteOf && popular.length > 0 && (
        <Stack gap={3}>
          <Row justify="between" wrap>
            <Lead>{t('find.popular')}</Lead>
            <PageLinkTo href={links.prices}>{t('find.explore')}</PageLinkTo>
          </Row>
          {/* The popular strip, then the cheapest row under its own heading: one card drawing for both. */}
          {[popular, cheapest].map((cards, i) => cards.length > 0 && (
            <Fragment key={i}>
              {i > 0 && <Lead>{t('find.cheapest')}</Lead>}
              <div className={s.tlds}>
                {cards.map((card) => <EndingCard key={card.ending} card={card} lowest={i === 0 && card.offer === lowestPopular?.offer} />)}
              </div>
            </Fragment>
          ))}
        </Stack>
      )}
      {search !== null && run !== null && (
        <SubSection
          id="domains-results"
          title={t('find.results')}
          description={note}
          state={{ kind: 'ready' }}
        >
          <Stack gap={3}>
            {failed ? (
              <Band tone="warn" icon="warn" error={err} actions={<Button variant="secondary" size="sm" icon="reload" busy={checks.busy} onPress={checks.retry}>{t('tryAgain')}</Button>}>
                {failed}
              </Band>
            ) : paused ? (
              // A pause has its own way on, also when every row already shows.
              <Band tone="neutral" icon="clock" actions={<Button variant="secondary" size="sm" busy={checks.busy} onPress={loadMore}>{t('find.carryOn')}</Button>} /* noDetails: a state of the search, not a failed request */>
                {t('find.paused')}
              </Band>
            ) : null}
            {downOnly ? null : (
              <>
                <DataTable
                  fill={false}
                  label={t('find.results')}
                  columns={columns}
                  view={view}
                  presentation="cards"
                  toolbarSize="32"
                  onRetry={checks.retry}
                  onRefresh={checks.rerun}
                  noMatch={t('noMatch')}
                  countLabel={(n) => t('find.count', { count: n })}
                  // Only a name with a price has one to open; the others say why in their footer.
                  actions={(r) => (heldNames.has(r.name) ? [{ id: 'held', label: t('find.reviewHeld'), inline: true, onAction: () => openQuote(r.name) }]
                    : QUOTABLE.has(r.status) ? [{ id: 'price', label: t('find.seePrice'), inline: true, onAction: () => openQuote(r.name) }]
                      : [])}
                  storageKey="domains-results"
                  // Available only with no name available: still checking, no definite answer yet, or none so far.
                  {...(onlyAvailable ? { emptySpec: { icon: 'globe' as const, action: 'none' as const, ...availableNone } } : { empty: null })}
                />
                {/* The next endings of the names typed alone (only those leave more to check). */}
                {more ? (
                  <Row justify="end">
                    <Button variant="secondary" size="sm" busy={checks.busy} onPress={loadMore}>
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
      {open && (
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
    </DetailPage>
  );
}
