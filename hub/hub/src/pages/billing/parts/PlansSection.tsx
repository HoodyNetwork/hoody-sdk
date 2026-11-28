// Plans on sale: one row of offer-first plan cards, Free first, each plan once with its one price, its offer and its one
// action at the top of the card, and its facts as label | value rows in the same order in every card (comparison(), so
// the eye reads across). No second set of cards and no table: the cards are the comparison, on every width (the grid
// wraps to one column on a phone). On top of the grid, one compact switch row (PlanGrid bar) says what the plans are for:
// "Buy a new server" (Choose buys one and changes none; the row says once that the free server stays as it is) or
// "Upgrade a server" (one of the paid servers that can upgrade now: ?sub=, view.tsx's target). Buying shows the billing
// term choice at the row's end; an upgrade keeps the server's own term, said there in one quiet line. A ?sub= that does
// not name such a server (still loading, unreadable, gone, or no longer able to upgrade) buys nothing: no card has an
// action until the person picks a server or Buy. Free is drawn beside every state of the catalogue, loading, failed and
// empty included.
import { Band, Button, CellLines, EmptyState, ErrorState, FaqLink, InfoTip, PlanCard, PlanGrid, type PlanCardProps, ScaleBar, SegmentedControl, Select, Skeleton, SrOnly, Stack, StatusLine, StatusPill, countryFlag, useGo } from '@kit';
import { useMemo, useRef, useState } from 'react';
import { useFreeServer, usePlans, usePlansRegions, useServerKinds, useSubs, useUsage } from '../data';
import { pageFaq } from '../faq';
import {
  cardTerm,
  cardTermLines,
  cents,
  checkoutPlan,
  paidServers,
  pickTerm,
  rowKeepsCents,
  termBadge,
  termName,
  termUnion,
  upgradeTermOf,
  columnMode,
  comparison,
  freeName,
  day,
  hostLabel,
  isSuggested,
  ownCatalogue,
  plansForSubs,
  priceShort,
  serversOn,
  subByWholeId,
  subLabels,
  upgradeCandidates,
  refusedHere,
  type CompareCell,
  type PlanCard as Plan,
} from '../logic';
import { links } from '../links';
import { usePlace } from '../pagelinks';
import { aiMultiple, aiScale } from '../plans-compare-logic';
import { nextHint } from '../plans-next';
import { type PlanRegions, REGIONS_UNKNOWN, planRegions } from '../plans-regions';
import type { AiTier, RawSub } from '../types';
import { Section, say, type T } from './Bits';
import { PlansCompare } from './PlansCompare';
import { BareBand, type BareFactsCell, BareFactsRead, useBareFactsCell, useReadBareFacts } from './PlansExtras';
import { PlansMore } from './PlansMore';
import s from './parts.module.css';

export interface PlansSectionProps {
  t: T;
  banned: boolean;
  /** The plan the hand-off suggests (family or version id). */
  want: string | null;
  /** The paid server the plans speak about, when it can upgrade. */
  target: RawSub | null;
  /** The ?sub= the link carries, null without one. Present while `target` is null: nothing is bought from the columns. */
  asked: string | null;
  /** The ?term= the address carries (months), null without one: the billing term the prices are shown for, while some plan
   *  sells it (else the shortest on sale). */
  term?: string | null;
  titleRef?: (el: HTMLElement | null) => void;
}

/** The two things the plans can be for: buy a new server, or upgrade one of yours (the server is ?sub=). */
type Intent = 'new' | 'upgrade';

/** The catalogue facts a plan card shows: how many computers and the size of the server. Every other fact (disk speed,
 *  network, snapshots, addresses) is a row of the Compare plans table under the cards, so a card stays short. */
const CARD_FACTS: readonly string[] = ['computers', 'cores', 'ram', 'disk'];

/** The Bare metal band over the screen's one market read (the cell BareFactsRead files it in). */
function BandOverRead({ t, open, quiet, cell }: { t: T; open: () => void; quiet: boolean; cell: BareFactsCell }) {
  return <BareBand t={t} open={open} facts={useReadBareFacts(cell)} quiet={quiet} />;
}

/** The Compare plans table over the screen's one market read; without one its Bare metal column has no numbers. */
function CompareOverRead({ t, cell, regions, term }: { t: T; cell: BareFactsCell; regions: Readonly<Record<string, PlanRegions>>; term: number | null }) {
  return <PlansCompare t={t} bare={useReadBareFacts(cell)} regions={regions} term={term} />;
}

export function PlansSection({ t, banned, want, target, asked, term = null, titleRef }: PlansSectionProps) {
  const plans = usePlans();
  const subs = useSubs();
  const free = useFreeServer();
  // The free server's name: freeName over the usage read, the checkout's own (one display helper for the nested name).
  const usage = useUsage();
  const kinds = useServerKinds();
  const go = useGo();
  const market = usePlace('market');
  const bare = useBareFactsCell();
  const cmp = useMemo(() => (plans.data ? comparison(plans.data) : null), [plans.data]);
  // The catalogue's columns, for the column modes (the server's own plan is judged against the plans on sale).
  const cols = cmp?.plans ?? [];
  // The whole catalogue read, entries no column shows included: the server's own entry is judged against it.
  const raw = plans.data ?? [];
  const ups = useMemo(
    () => (target && plans.data ? new Set(upgradeCandidates(target, plans.data).map((p) => p.id)) : new Set<string>()),
    [target, plans.data],
  );
  // Where each plan on sale can run now: the API's list, read for the plan version the column's checkout would buy
  // (a column the checkout cannot buy reads nothing). The cards and the Compare table show the locations with room;
  // while a list is being read, or cannot be, they say so and name no location.
  const sold = useMemo(
    () => (cmp && !plans.isError ? cmp.plans : []).map((c) => ({ column: c.id, plan: checkoutPlan(c, plans.data ?? []) })).filter((x): x is { column: string; plan: string } => x.plan !== null),
    [cmp, plans.isError, plans.data],
  );
  const regionReads = usePlansRegions(useMemo(() => sold.map((x) => x.plan), [sold]));
  const regionsNow = sold.map((x, i) => [x.column, planRegions(regionReads[i], refusedHere(regionReads[i]?.error))] as const);
  // One object per content: the table below is memoised on it.
  const regionsSig = JSON.stringify(regionsNow);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const regionsBy = useMemo<Readonly<Record<string, PlanRegions>>>(() => Object.fromEntries(regionsNow), [regionsSig]);
  const choices = useMemo(() => plansForSubs(subs.data?.subs), [subs.data]);
  // Every paid server the account holds (held, unpaid and setting up included): Upgrade waits for one of them.
  const paid = useMemo(() => paidServers(subs.data?.subs), [subs.data]);
  // A ?sub= that names no server able to upgrade now: no column buys anything, and the line says why.
  const blocked = asked !== null && !target;
  const freeData = free.data ?? null;
  const freeServer = freeData ? freeName(usage.data, kinds.data ?? {}) : null;
  const serverName = target ? hostLabel(target) : '';
  // The one column the page points at, and the only one framed: the hand-off's plan ("Suggested for you" says why).
  // Without a hand-off no column is framed and every action is secondary: the header's Add funds stays the screen's
  // one accent (a frame with no reason read as a suggestion nobody made).
  const framed = blocked ? undefined : cmp?.plans.find((c) => isSuggested(c, want) && columnMode(c, target, ups, cols, raw) !== 'current' && columnMode(c, target, ups, cols, raw) !== 'notUp')?.id;

  // A dash says which it is to a screen reader: a count of 0 is not included, a field left out is not listed.
  const dash = (why: 'notIncluded' | 'notListed') => (
    <span className={s.faint} role="img" aria-label={t(why === 'notIncluded' ? 'plans.notIncluded' : 'plans.notListed')}>
      —
    </span>
  );

  // The AI scale ends at the largest multiple on sale (Free counts 1), the Compare plans table's scale too.
  const scale = aiScale([{ kind: 'ai', tier: 'free', mult: null } as const, ...(cmp?.groups ?? []).flatMap((g) => g.rows).filter((r) => r.id === 'ai').flatMap((r) => r.cells)]);
  // Free AI: the tier and its multiple in words ("Plus 2×") over the multiple as bars; the tier alone when the
  // catalogue gives no multiple. Never a limit. The words explain Free AI where they are read (hover, focus or a tap):
  // the models it uses and that it comes without guarantees, as the website says it.
  const ai = (tier: AiTier | null, mult: number | null) => {
    const tierName = tier ? t(`aiu.tier.${tier}`) : null;
    const n = aiMultiple(tier, mult);
    const line = tierName && n !== null ? t('plans.aiTierMult', { tier: tierName, n }) : tierName ?? (n !== null ? t('plans.aiMult', { n }) : '');
    if (!line) return line;
    const words = (
      <InfoTip text={t('plans.aiTip')} subject={t('plans.aiLabel')}>
        {line}
      </InfoTip>
    );
    if (n === null) return words;
    return (
      <CellLines>
        {words}
        <ScaleBar value={n} max={scale} label={t(n === 1 ? 'plans.aiScaleBase' : 'plans.aiScale', { n })} />
      </CellLines>
    );
  };

  const cell = (c: CompareCell | undefined) => {
    if (!c) return dash('notListed');
    if (c.kind === 'none') return dash(c.why);
    if (c.kind === 'value') return typeof c.value === 'string' ? c.value : say(t, c.value);
    return ai(c.tier, c.mult);
  };

  // The plan's facts: the comparison's rows, the same in every column: computers first, then the rest of the server and
  // its network, the AI allowance last.
  const factRows = useMemo(() => {
    const all = (cmp?.groups ?? []).flatMap((g) => g.rows);
    return [...all.filter((r) => r.id === 'computers'), ...all.filter((r) => r.id !== 'computers' && r.id !== 'ai'), ...all.filter((r) => r.id === 'ai')];
  }, [cmp]);
  type Row = NonNullable<PlanCardProps['rows']>[number];
  // What the catalogue does not carry (the website's words): the kind of hardware, with its explanation, as a row; where
  // the server can run, as the card's regions part under the rows. A shared paid plan lists the locations that have
  // room for it now as tags (the API's list for that plan); Free has no choice of location.
  const hardwareRow: Row = {
    id: 'hardware',
    label: t('plans.hardware'),
    value: (
      <InfoTip text={t('plans.sharedTip')} subject={t('plans.shared')}>
        {t('plans.shared')}
      </InfoTip>
    ),
  };
  // The computers count explains itself where it is read (hover, focus or a tap): how many computers the server holds
  // (its limit, not what is left), one server's resources between them. Only a whole number gets the explanation; a dash keeps its own name.
  const computersValue = (shown: string) => {
    const count = /^\d+$/.test(shown) ? Number(shown) : 0;
    if (count < 1) return shown;
    return (
      <InfoTip text={t('plans.computersTip', { count })} subject={t('buy.resComputers')}>
        {shown}
      </InfoTip>
    );
  };
  const regionsOf = (c: Plan | null): PlanCardProps['regions'] => {
    if (!c) return { label: t('plans.regions'), note: t('plans.regionsNone') };
    const r = regionsBy[c.id] ?? REGIONS_UNKNOWN;
    if (r.state === 'loading') return { label: t('plans.regions'), note: t('plans.regionsLoading') };
    if (r.state === 'refused') return { label: t('plans.regions'), note: t('plans.regionsRefused') };
    if (r.state === 'unknown') return { label: t('plans.regions'), note: t('plans.regionsUnknown') };
    if (r.regions.length === 0) return { label: t('plans.regions'), note: t('plans.regionsFull') };
    return { label: t('plans.regions'), items: r.regions.map((x) => ({ id: x.id, flag: countryFlag(x.country), name: x.name })) };
  };
  // The AI allowance stays the last row of every column; the hardware row sits before it.
  const rowsOf = (pi: number): Row[] => {
    const fact = (r: (typeof factRows)[number]): Row => {
      const c = r.cells[pi];
      const value = r.id === 'computers' && c?.kind === 'value' && typeof c.value === 'string' ? computersValue(c.value) : cell(c);
      return { id: r.id, label: r.id === 'ai' ? t('plans.aiLabel') : t(r.label), value };
    };
    return [...factRows.filter((r) => CARD_FACTS.includes(r.id)).map(fact), hardwareRow, ...factRows.filter((r) => r.id === 'ai').map(fact)];
  };

  // A card's price for the active term: the term's per-month figure (the API's effective_cents_per_month) with the
  // catalogue's monthly price struck beside it when the term's is lower, how it is billed, then the offer ribbon (the
  // term's offer and the API's savings_cents). A plan with no term read keeps its monthly price, said as before. For an
  // upgrade (a server picked or asked for) the catalogue's monthly price alone, and what the card means for that server:
  // the upgrade keeps the server's own term (the switch row says so), so no card speaks of another term's billing or
  // savings, and the amount an upgrade charges now is its checkout's quote, never a difference worked out here.
  const price = (c: Plan): PlanCardProps['price'] => {
    const per = t('plans.perMonth');
    if (c.priceCents === null && !c.terms.length) return { amount: '—', per };
    if (upgradeView) {
      const note = noteOf(c);
      return c.priceCents === null ? { amount: '—', per, ...(note ? { note } : {}) } : { amount: priceShort(c.priceCents, keepCents), per, ...(note ? { note } : {}) };
    }
    const ct = cardTerm(c, activeTerm);
    if (!ct) return c.priceCents === null ? { amount: '—', per } : { amount: priceShort(c.priceCents, keepCents), per, note: t('term.billed', { count: 1, total: cents(c.priceCents) }) };
    const lines = cardTermLines(ct, activeTerm);
    const monthly = ct.term.effectiveCentsPerMonth;
    // The list price struck only where the API's per-month figure for this term is below the catalogue's monthly one.
    const lowered = c.priceCents !== null && monthly < c.priceCents;
    // A plan that sells monthly only, beside plans whose term carries an offer: how it is paid under the price, and that
    // it is monthly only in the ribbon's place (a neutral band), so the row's offer zone has no hole.
    const onlyMonthly = !lines.save && anyOffer && ct.only && ct.term.termMonths === 1;
    return {
      amount: priceShort(monthly, keepCents),
      per,
      ...(lowered && c.priceCents !== null ? { was: priceShort(c.priceCents, keepCents) } : {}),
      note: onlyMonthly ? t('term.billed', { count: 1, total: cents(ct.term.chargeCents) }) : say(t, lines.note),
      ...(onlyMonthly ? { band: say(t, lines.note) } : {}),
      ...(lines.save ? { offer: { ...(lines.offer ? { label: say(t, lines.offer) } : {}), amount: say(t, lines.save) } } : {}),
    };
  };

  const marksOf = (c: Plan) => {
    const n = serversOn(c, subs.data?.subs);
    const own = columnMode(c, target, ups, cols, raw) === 'current';
    const sugg = isSuggested(c, want) && !own;
    if (!n && !sugg && !own) return undefined;
    // One pill per card: a suggested plan that also holds the person's servers says both in one, so its marks line never
    // wraps to two pills and pushes the price below its neighbours'.
    if (sugg && n > 0) return <StatusPill tone="neutral">{t('plans.suggestedYours', { count: n })}</StatusPill>;
    return (
      <>
        {/* The picked server's own plan: "Your plan", and the column offers nothing (actionOf). Otherwise the count. */}
        {own ? <StatusPill tone="ok">{t('yourPlan')}</StatusPill> : n > 0 && <StatusPill tone="ok">{t('plans.yours', { count: n })}</StatusPill>}
        {sugg && <StatusPill tone="neutral">{t('suggested')}</StatusPill>}
      </>
    );
  };

  // The line under a card's price when a server is picked: what the card means for that server (its own plan, paid
  // until when; or an upgrade in place). A plan that is no upgrade for it says so in its action's place (actionOf).
  const noteOf = (c: Plan): string | undefined => {
    // A link whose server cannot upgrade: how the plan is paid (its catalogue monthly price), as the Free card's line
    // beside it, so the row has no hole under the prices.
    if (blocked) return t('term.billed', { count: 1, total: c.priceCents === null ? '' : cents(c.priceCents) });
    if (!target) return undefined;
    const mode = columnMode(c, target, ups, cols, raw);
    if (mode === 'current') {
      const until = day(target.paid_through);
      return until ? t('plans.onThisUntil', { server: serverName, date: until }) : t('plans.onThis', { server: serverName });
    }
    if (mode === 'notUp') return undefined;
    // The term the upgrade keeps is said once, in the switch row.
    return t('plans.upgradeNote', { server: serverName });
  };

  // What stands in a card's action place when it offers nothing to the picked server: its own plan, or a plan that is no
  // upgrade for it (a calm line, never a dead button).
  const actionNoteOf = (c: Plan): string | undefined => {
    // A link whose server cannot upgrade: each paid card points to the server choice above it, not a blank.
    // With no other server that can upgrade, the way on is Buy a new server.
    if (blocked) return choices.length > 0 ? t('plans.pickAbove') : t('plans.buyAbove');
    if (!target) return undefined;
    const mode = columnMode(c, target, ups, cols, raw);
    if (mode === 'current') return t('plans.currentPlan');
    if (mode === 'notUp') return t('plans.notUp', { server: serverName });
    return undefined;
  };

  const actionOf = (c: Plan) => {
    const title = c.title || t('buy.kicker');
    const mode = columnMode(c, target, ups, cols, raw);
    // The plan the checkout opens is this column's version, never another of its family: no handle that
    // the checkout resolves to it, no action.
    const plan = checkoutPlan(c, plans.data ?? []);
    if (blocked || plan === null || mode === 'current' || mode === 'notUp') return undefined;
    // One accent per screen, the header's Add funds: every card's action is secondary, the framed card included (its
    // frame says it is the one suggested).
    const variant = 'secondary';
    if (mode === 'upgrade' && target)
      // The server's name is the user's, any length: the button says Upgrade to {plan}; its accessible name and the note
      // above it name the server.
      return (
        <Button
          variant={variant}
          fullWidth
          isDisabled={banned}
          disabledReason={t('mkt.suspended')}
          aria-label={t('up.toPlanNamed', { server: serverName, plan: title })}
          // The whole id the person picked (subByWholeId resolves only that): an 8-character ending could name another server,
          // or, when the picked one leaves the list, the one that shares its ending.
          onPress={() => go(links.checkout('upgrade', { sub: target.id, plan, exact: true }))}
        >
          {t('up.toPlanShort', { plan: title })}
        </Button>
      );
    return (
      // The checkout opens on the term this card shows (its own shortest when it does not sell the one picked above).
      <Button variant={variant} fullWidth isDisabled={banned} disabledReason={t('mkt.suspended')} onPress={() => go(links.checkout('buy', { plan, exact: true, term: cardTerm(c, activeTerm)?.term.termMonths ?? null }))}>
        {t('getNamed', { plan: title })}
      </Button>
    );
  };

  // Whole ids (subByWholeId resolves only those); a label that two servers share says which is which.
  const labels = subLabels(choices);
  // A server on the largest plan it can move to (no upgrade on sale for it): its label says so.
  const atTop = (x: RawSub): boolean => !!plans.data && !plans.isError && upgradeCandidates(x, plans.data).length === 0;
  // "name · plan": the catalogue's title of the server's own version, else the plan title its record carries (a version
  // no longer on sale keeps its name), else the name alone.
  const serverLabel = (x: RawSub, name: string): string => {
    const own = ownCatalogue(x, cmp?.plans ?? [], raw)?.title;
    const recorded = typeof x.plan?.title === 'string' ? x.plan.title.slice(0, 120) : '';
    const plan = own || recorded;
    return plan ? t(atTop(x) ? 'plans.forSubTop' : 'plans.forSub', { server: name, plan }) : name;
  };
  // By whole id only, as the target: a short link names no server, so the line never says one it may not mean can't upgrade.
  const askedSub = blocked ? subByWholeId(subs.data?.subs, asked) : null;
  // A failed read shows no plan, even one an earlier read had (as before): its state is the cell after Free.
  const onSale = cmp && !plans.isError ? cmp.plans : [];
  // Billing terms: the lengths any plan on sale sells. The term choice is drawn only for a new server (an upgrade keeps
  // its term) and only when there is a choice (two lengths or more). The prices show the term the address asks for while
  // a plan sells it, else the shortest one; a plan that does not sell it shows its own shortest term and says so.
  const union = termUnion(onSale);
  const activeTerm = pickTerm(union, term);
  // The cards speak of an upgrade (a server picked, or one asked for that cannot upgrade now).
  const upgradeView = !!target || blocked;
  // Whether some card of the row shows an offer ribbon for the active term (Buy only).
  const anyOffer = !upgradeView && onSale.some((c) => {
    const ct = cardTerm(c, activeTerm);
    return !!ct && ct.term.savingsCents > 0;
  });
  // One precision for the row of prices, in both modes and on every term: cents on every paid card when any amount a card
  // can show has them (the catalogue's monthly prices and every term's per-month figure), so switching the term or Buy |
  // Upgrade never turns "$59.00" into "$59" (Free stays "$0").
  const keepCents = rowKeepsCents(onSale.flatMap((c) => [c.priceCents, ...c.terms.map((x) => x.effectiveCentsPerMonth)]));
  // What the plans are for: an upgrade whenever the address names a server (?sub=), else a new server.
  const intent: Intent = target || asked !== null ? 'upgrade' : 'new';
  // The last server picked and the last term chosen for a new server: switching back offers them again.
  const lastSub = useRef<string | null>(null);
  if (target) lastSub.current = target.id;
  const lastTerm = useRef<number | null>(null);
  if (intent === 'new') lastTerm.current = activeTerm !== null && activeTerm !== union[0] ? activeTerm : null;
  const termRow = union.length > 1 && intent === 'new';
  // Each longer term's offer chip: its offer, the same on every plan, or "Up to …" (termBadge: the plans' own figures).
  const badges = new Map(union.map((m) => [m, termBadge(onSale, m)] as const));
  // Upgrade a server: whether it can be chosen, and why not. It stays a choice while it is the one shown (a link's ?sub=),
  // whatever the read says, so the band under the row can explain.
  const upgradeOn = intent === 'upgrade';
  const upgradeOff: string | null = upgradeOn
    ? null
    : subs.isPending
      ? t('plans.upgradeChecking')
      : subs.isError
        ? t('plans.upgradeLoadErr')
        : paid.length === 0
          ? t('plans.upgradeNonePaid')
          : choices.length === 0
            ? t('plans.upgradeNoneActive')
            : null;
  // The switch: Buy a new server | Upgrade a server (with the count of servers that can upgrade now). A switch to Buy
  // restores the last term chosen; to Upgrade, the last server picked.
  const modeSwitch = (
    <SegmentedControl<Intent>
      label={t('plans.intentLabel')}
      variant="underline"
      items={[
        { id: 'new', label: t('plans.intentBuy') },
        {
          id: 'upgrade',
          label: t('plans.intentUpgrade'),
          ...(choices.length > 0 ? { count: choices.length } : {}),
          ...(upgradeOff ? { isDisabled: true, disabledReason: upgradeOff } : {}),
        },
      ]}
      value={intent}
      onChange={(v) => {
        if (v === 'new') {
          go(links.plansTerm(lastTerm.current !== null && union.includes(lastTerm.current) ? lastTerm.current : null, { plan: want }), { replace: true });
          return;
        }
        const pick = choices.find((x) => x.id === lastSub.current) ?? choices[0];
        if (pick) go(links.plansOn(pick.id), { replace: true });
      }}
    />
  );
  // After the switch, upgrading only: the server, a Select with two or more (or when the link's server cannot upgrade and
  // another can), its name and plan as words with one. Buying, nothing: the Free card says the free server is kept.
  const serverNote = !upgradeOn
    ? undefined
    : choices.length > 1 || (blocked && choices.length > 0)
      ? (
          <Select<string>
            aria-label={t('plans.pickServer')}
            placeholder={t('plans.pickServer')}
            size="toolbar"
            options={choices.map((x, i) => ({ value: x.id, label: serverLabel(x, labels[i] as string) }))}
            value={target?.id}
            onChange={(v) => go(links.plansOn(v), { replace: true })}
          />
        )
      : target && choices.length === 1
        ? // the one server that can upgrade is the target (choices holds it), its name unique among one
          serverLabel(target, serverName)
        : undefined;
  // What an upgrade keeps, at the row's end: the server's term for the period it has paid, in the term's own name (a
  // whole key each), and the brief restart in place; a server on the largest plan it can move to says that instead.
  const keptTerm = upgradeTermOf(target);
  // Only once the plans are read: before that (or when the read failed) no upgrade is known, which is not "already on the
  // biggest plan".
  const keepsLine = !target || !plans.data
    ? undefined
    : ups.size === 0
      ? t('up.topTitle')
      : keptTerm === 3
        ? t('plans.upKeepsQuarterly')
        : keptTerm === 12
          ? t('plans.upKeepsYearly')
          : keptTerm !== null
            ? t('plans.upKeeps', { count: keptTerm })
            : t('plans.upKeepsPlain');
  // Buying: the billing term, with each longer term's offer chip, only when some plan sells more than one term. It folds
  // to a Select when its whole labels do not fit the rest of the row.
  const termControl =
    termRow && activeTerm !== null ? (
      <SegmentedControl<string>
        label={t('term.label')}
        variant="pricing"
        fit="content"
        items={union.map((m) => {
          const b = badges.get(m) ?? null;
          return { id: String(m), label: say(t, termName(m)), ...(b ? { badge: say(t, b) } : {}) };
        })}
        value={String(activeTerm)}
        onChange={(v) => {
          const m = Number(v);
          // The shortest term is the default and leaves the address clean; the suggested plan stays.
          go(links.plansTerm(m === union[0] ? null : m, { plan: want }), { replace: true });
          setAnnounced(m);
        }}
      />
    ) : undefined;
  // A link whose server cannot upgrade: why, under the row (the switch's Buy a new server is right above it).
  const blockedBand = !blocked ? undefined : subs.isPending ? (
    <Band /* noDetails: the read is still running, nothing failed */>
      {t('plans.forPending')}
    </Band>
  ) : subs.isError ? (
    <Band error={subs.error}>
      {t('plans.forErrAt')}
    </Band>
  ) : (
    <Band /* noDetails: the server cannot upgrade now (its state), no request failed */>
      {choices.length > 0
        ? askedSub
          ? t('plans.forCantAt', { server: hostLabel(askedSub) })
          : t('plans.forGoneAt')
        : askedSub
          ? t('plans.forCantBuyOnly', { server: hostLabel(askedSub) })
          : t('plans.forGoneBuyOnly')}
    </Band>
  );
  // Said once to a screen reader after the person picks a term (a polite status line; nothing is said on load).
  const [announced, setAnnounced] = useState<number | null>(null);
  // The column's "Next" hint, the last sentence of its note (the line above its action). Only while the
  // plans are for a new server (with a server picked, or asked for, the note says what each column means for it), only
  // over a catalogue that answered (Free would point to bare metal while the plans are still on their way), and to bare
  // metal only when the band below is drawn. (`mode` stays a guard: a column smaller than a picked plan never hints.)
  const hintOf = (i: number, mode: string | null): string | undefined => {
    if (target || blocked || !cmp || plans.isPending || plans.isError || mode === 'notUp') return undefined;
    const h = nextHint(onSale, i, freeData?.max ?? null, !!market);
    if (!h) return undefined;
    if (h.kind === 'bare') return t('plans.nextBare');
    const head = t('plans.next', { plan: h.plan });
    const when =
      i === 0
        ? h.computers !== null
          ? t('plans.nextFree', { count: h.computers })
          : ''
        : h.ram && h.computers !== null
          ? t('plans.nextWhen', { ram: h.ram, count: h.computers })
          : h.ram
            ? t('plans.nextWhenRam', { ram: h.ram })
            : h.computers !== null
              ? t('plans.nextWhenComputers', { count: h.computers })
              : '';
    return when ? `${head} ${when}` : head;
  };

  const body = (
    <>
      {/* The plans, and under them in the same grid the Bare metal band when there is a way to the market. The page tab
          already says Plans: the section's title is for a screen reader and the page's focus only. */}
      <Section id="plans" title={t('plans')} titleHidden titleRef={titleRef}>
        <Stack gap={0}>
          <PlanGrid data-plans={onSale.length + 1} wide={!!market} bar={modeSwitch} barNote={serverNote} barEnd={upgradeOn ? keepsLine : termControl} notice={blockedBand}>
            {/* Free: not a catalogue plan (validPlan drops a price of 0), so only what the Hub knows: $0, the account's
                free server, its computers, the Free AI tier. Its other limits are the FAQ's answer. One map draws Free and the
                plans, so the page's explanation measure reads the columns as one list of unknown size. Free never waits for
                the catalogue: a loading, failed or empty catalogue shows in the cell after it. */}
            {[null, ...onSale].map((c, i) => {
              if (c === null)
                return (
                  <PlanCard
                    key="free"
                    name={t('plans.free')}
                    offerFirst
                    // The free server under the price (its billed line's place). Buying: you keep it when you buy more (the
                    // line above names it). While some paid card shows an offer ribbon, in the ribbon's place (the same
                    // height, so the actions still line up); with no ribbon in the row, under "Free server details", so no
                    // paid card holds an empty ribbon row and the link stays on the actions' row.
                    price={{
                      amount: priceShort(0),
                      per: t('plans.perMonth'),
                      note: freeServer ? t('plans.freeYours', { server: freeServer }) : t('plans.freeIncluded'),
                      ...(freeServer && !upgradeOn ? { keep: t('plans.freeKeep'), ...(anyOffer ? {} : { keepUnder: true }) } : {}),
                    }}
                    marks={freeData && !upgradeView ? <StatusPill tone="ok">{t('yourPlan')}</StatusPill> : undefined}
                    rows={[
                      ...(freeData?.max ? [{ id: 'computers', label: t('buy.resComputers'), value: computersValue(String(freeData.max)) }] : []),
                      hardwareRow,
                      { id: 'ai', label: t('plans.aiLabel'), value: ai('free', null) },
                    ]}
                    regions={regionsOf(null)}
                    fill="calm"
                    // In the action's place: what Free is no upgrade for, or where its limits are explained.
                    actionNote={target && !blocked ? t('plans.notUp', { server: serverName }) : <FaqLink item={pageFaq(t).byId.freeServer}>{t('plans.freeDetails')}</FaqLink>}
                    note={hintOf(0, null)}
                  />
                );
              const pi = i - 1;
              const mode = columnMode(c, target, ups, cols, raw);
              return (
                <PlanCard
                  key={c.id}
                  name={c.title || t('buy.kicker')}
                  offerFirst
                  tone={framed === c.id ? 'accent' : mode === 'current' ? 'current' : 'default'}
                  // Free calm, the paid plans the plan fill, the biggest on sale lifted (the card ladder, light and dark).
                  fill={pi === onSale.length - 1 ? 'lift' : 'plan'}
                  // The price is said once, at the top (one precision for the row), with how it is billed and its offer
                  // under it; for an upgrade, what the card means for the server.
                  price={price(c)}
                  marks={marksOf(c)}
                  rows={rowsOf(pi)}
                  regions={regionsOf(c)}
                  note={hintOf(i, mode)}
                  action={actionOf(c)}
                  actionNote={actionNoteOf(c)}
                />
              );
            })}
            {plans.isPending ? (
              <Skeleton variant="table" rows={5} columns={1} />
            ) : plans.isError || !cmp ? (
              // A refusal sent nowhere (an access-key session) offers no retry: the error's words say why.
              <ErrorState size="sm" title={t('buy.loadErr')} error={plans.error} onRetry={refusedHere(plans.error) ? undefined : () => void plans.refetch()} />
            ) : onSale.length === 0 ? (
              <EmptyState size="sm" icon="market" title={t('buy.noneOnSale')} />
            ) : null}
            {/* The Bare metal band, the grid's wide last card. */}
            {market && <BandOverRead t={t} open={market.open} cell={bare} quiet />}
          </PlanGrid>
          {/* Said once to a screen reader after the person picks a term (nothing is said on load). */}
          {termRow && (
            <StatusLine>
              {announced !== null && (
                <SrOnly>
                  {announced === 3 ? t('term.announcedQuarterly') : announced === 12 ? t('term.announcedYearly') : t('term.announced', { count: announced })}
                </SrOnly>
              )}
            </StatusLine>
          )}
        </Stack>
      </Section>
      {/* The band above and this table share the one market read. */}
      <CompareOverRead t={t} cell={bare} regions={regionsBy} term={upgradeView ? null : activeTerm} />
      {/* The lower sections, whether or not the band is drawn: what every plan includes first. */}
      <PlansMore t={t} />
    </>
  );
  // The market is the Bare metal view of this page (usePlace: every page link is a Hub page), never another site: the
  // band's one button is the tab's way to it. Only with a way to it is the market read, once for the band and the
  // table; without one no band is drawn and the table still draws, its Bare metal column without numbers.
  return (
    <>
      {market && <BareFactsRead cell={bare} />}
      {body}
    </>
  );
}
