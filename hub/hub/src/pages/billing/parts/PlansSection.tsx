import { useFreePlanStatus } from '@core';
import { links as computers } from '../../computers/links';
import { FreeCard } from '../free/FreeCard';
import { useFreePart } from '../free/part';
import freeStrings from '../free/strings.en.json';
// One account selection and a catalogue of paid servers. A review is always a separate step.
import { Band, Button, Disclosure, EmptyState, ErrorState, Facts, Link, SignText, type PlanCardProps, RowNote, SegmentedControl, Skeleton, Stack, useContainerNarrow, useGo, useStrings } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFreeServer, useKindsRead, useMailPlans, usePaysForServer, usePlans, usePlansRegions, useServerKinds, useSubs, useUsage } from '../data';
import {
  aiUsage,
  atListPrice,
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
  subPlaceName,
  subLabels,
  upgradeCandidates,
  refusedHere,
  type PlanCard as Plan,
} from '../logic';
import { links } from '../links';
import { emailValue, paidPlanLimits } from '../mail-plans';
import { usePlace } from '../pagelinks';
import { nextHint } from '../plans-next';
import { type PlanRegions, planRegions } from '../plans-regions';
import type { RawSub } from '../types';
import { say, type T } from './Bits';
import { ServerChoice } from './ServerChoice';
import { Announced } from './Announced';
import { CodeField } from './CodeField';
import { BrowseMachines } from './BrowseMachines';
import { type CompareChoice, HEAD_LEADS } from './CompareParts';
import { compareMinWidth } from '../plans-compare-logic';
import { gain, planFit } from './PlanFit';
import { OpenNotice } from './OpenNotice';
import { EmailLine, type PlanOfferProps } from './PlanOffer';
import type { IncludedEmail } from './PlanOffer.pure';
import { PlanOffers } from './PlanOffers';
import { PlansCompare } from './PlansCompare';
import { BareBand, type BareFactsCell, BareFactsRead, useBareFactsCell, useReadBareFacts } from './PlansExtras';
import { PlansLinks, PlansMore } from './PlansMore';
import { PlansLayout } from './Layout';
import s from './look.module.css';

export interface PlansSectionProps {
  t: T;
  banned: boolean;
  payFirst?: boolean;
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

/** The Bare metal band over the screen's one market read (the cell BareFactsRead files it in). */
function BandOverRead({ t, open, quiet, cell, email }: { t: T; open: () => void; quiet: boolean; cell: BareFactsCell; email: IncludedEmail }) {
  return <BareBand t={t} open={open} facts={useReadBareFacts(cell)} quiet={quiet} email={email} />;
}

/** The Compare plans section over the screen's one market read; without one its Bare metal column has no numbers. */
function CompareOverRead({
  t,
  cell,
  regions,
  term,
  listPrices,
  choices,
  next,
  lead,
}: {
  t: T;
  cell: BareFactsCell;
  regions: Readonly<Record<string, PlanRegions>>;
  term: number | null;
  listPrices: boolean;
  choices: Readonly<Record<string, CompareChoice>>;
  next: readonly { label: string; value: string }[];
  /** The comparison leads the view, so it is open. */
  lead: boolean;
}) {
  const bare = useReadBareFacts(cell);
  const table = <PlansCompare t={t} bare={bare} regions={regions} term={term} listPrices={listPrices} choices={choices} />;
  const guide = next.length > 0 && <Disclosure title={t('fit.next')}><Facts items={next} columns={1} /></Disclosure>;
  if (lead) return <>{table}{guide}</>;
  return (
    <Disclosure id="compare" level={2} title={t('plans.cmp.title')} description={t('story.together')}>
      <Stack gap={3}>
        {table}
        {guide}
      </Stack>
    </Disclosure>
  );
}

export function PlansSection({ t, banned, payFirst, want, target, asked, term = null, titleRef }: PlansSectionProps) {
  const plans = usePlans();
  const subs = useSubs();
  const free = useFreeServer();
  // The free server's name: freeName over the usage read, the checkout's own (one display helper for the nested name).
  const usage = useUsage();
  const kinds = useServerKinds();
  const go = useGo();
  const market = usePlace('market');
  const bare = useBareFactsCell();
  const mailPlans = useMailPlans();
  // The email of an account with no server at all (GET /mail/plans); undefined while it is read or when the read failed.
  const noServerMail = mailPlans.data?.no_server;
  // The cards speak of an upgrade (a server picked, or one asked for that cannot upgrade now): normal prices, since an
  // upgrade never uses a discount code. Its checkout reads the exact price for that server.
  const upgradeView = !!target || asked !== null;
  const cmp = useMemo(() => (plans.data ? comparison(upgradeView ? plans.data.map(atListPrice) : plans.data) : null), [plans.data, upgradeView]);
  // The catalogue's columns, for the column modes (the server's own plan is judged against the plans on sale).
  const cols = cmp?.plans ?? [];
  // The whole catalogue read, entries no column shows included: the server's own entry is judged against it.
  const raw = plans.data ?? [];
  const ups = useMemo(
    () => (target && plans.data ? new Set(upgradeCandidates(target, plans.data).map((p) => p.id)) : new Set<string>()),
    [target, plans.data],
  );
  // Where each plan on sale can run now: the API's list, read for the plan version the column's checkout would buy
  // (a column the checkout cannot buy reads nothing). Checkout lists locations. The offers and Compare retain availability warnings;
  // while a list is being read, or cannot be, they say so and name no location.
  const sold = useMemo(
    () => (cmp && !plans.isError ? cmp.plans : []).map((c) => ({ column: c.id, plan: checkoutPlan(c, plans.data ?? []) })).filter((x): x is { column: string; plan: string } => x.plan !== null),
    [cmp, plans.isError, plans.data],
  );
  const regionReads = usePlansRegions(useMemo(() => sold.map((x) => x.plan), [sold]));
  const regionsNow = sold.map((x, i) => [x.column, planRegions(regionReads[i], refusedHere(regionReads[i]?.error))] as const);
  // A version refused there is not this account's any more (a discount code used or over): the plans are read again, once
  // per version refused.
  const refusedPlans = sold.filter((_, i) => regionReads[i]?.error?.code === 'PLAN_NOT_AVAILABLE').map((x) => x.plan).join(' ');
  const { refetch: refetchPlans } = plans;
  useEffect(() => {
    if (refusedPlans) void refetchPlans();
  }, [refusedPlans, refetchPlans]);
  // One object per content: the table below is memoised on it.
  const regionsSig = JSON.stringify(regionsNow);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const regionsBy = useMemo<Readonly<Record<string, PlanRegions>>>(() => Object.fromEntries(regionsNow), [regionsSig]);
  const choices = useMemo(() => plansForSubs(subs.data?.subs), [subs.data]);
  // Every paid server the account holds (held, unpaid and setting up included): Upgrade waits for one of them.
  const paid = useMemo(() => paidServers(subs.data?.subs), [subs.data]);
  // A ?sub= that names no server able to upgrade now: no column buys anything, and the line says why.
  const blocked = asked !== null && !target;
  const availability = useFreePlanStatus();
  const pays = usePaysForServer();
  const part = useFreePart(banned);
  const f = useStrings(freeStrings);
  const freeId = useKindsRead().data?.servers.find((x) => x.kind === 'free')?.serverId;
  const status = availability.status;
  const freeData = status && (status.holding || status.policy === 'legacy') ? free.data ?? null : null;
  const showFree = !!status && (status.holding || status.offer);
  const freeServer = freeData ? freeName(usage.data, kinds.data ?? {}, kinds.placements) : null;
  const serverName = target ? hostLabel(target) : '';
  // A card's price for the active term: the term's per-month figure (the API's effective_cents_per_month) with the
  // catalogue's monthly price struck beside it when the term's is lower, how it is billed, then the offer ribbon (the
  // term's offer and the API's savings_cents). A plan with no term read keeps its monthly price, said as before. For an
  // upgrade (a server picked or asked for) the catalogue's monthly price alone, and what the card means for that server:
  // the upgrade keeps the server's own term (the switch row says so), so no card speaks of another term's billing or
  // savings, and the amount an upgrade charges now is its checkout's quote, never a difference worked out here.
  const price = (c: Plan): NonNullable<PlanCardProps['price']> => {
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
    // With a discount code the normal price is struck and the ribbon says the code's reduction, on every term.
    const { sale } = c;
    const onlyMonthly = !sale && !lines.save && anyOffer && ct.only && ct.term.termMonths === 1;
    return {
      amount: priceShort(monthly, keepCents),
      per,
      ...(sale ? { was: priceShort(sale.listCentsPerMonth, keepCents) } : lowered && c.priceCents !== null ? { was: priceShort(c.priceCents, keepCents) } : {}),
      note: onlyMonthly ? t('term.billed', { count: 1, total: cents(ct.term.chargeCents) }) : say(t, lines.note),
      ...(onlyMonthly ? { band: say(t, lines.note) } : {}),
      ...(sale ? { offer: { label: t(sale.code ? 'sale.off' : 'term.off', { pct: sale.percentOff }) } } : lines.save ? { offer: { ...(lines.offer ? { label: say(t, lines.offer) } : {}), amount: say(t, lines.save) } } : {}),
    };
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

  // Keep the compact comparison action quiet. A single held server takes the main action.
  const actionOf = (c: Plan, place: 'card' | 'head' = 'card') => {
    const size = place === 'head' ? 'sm' : undefined;
    const title = c.title || t('buy.kicker');
    const mode = columnMode(c, target, ups, cols, raw);
    // The plan the checkout opens is this column's version, never another of its family: no handle that
    // the checkout resolves to it, no action.
    const plan = checkoutPlan(c, plans.data ?? []);
    if (blocked) {
      return (
        <Button literal variant="secondary" size={size} fullWidth isDisabled disabledReason={actionNoteOf(c)}>
          {t('up.toPlanShort', { plan: title })}
        </Button>
      );
    }
    if (plan === null || mode === 'current' || mode === 'notUp') return undefined;
    const variant = c.id !== pickId ? 'secondary' : payFirst || place === 'head' ? 'ink' : 'primary';
    if (mode === 'upgrade' && target)
      // The server's name is the user's, any length: the button says Upgrade to {plan}; its accessible name and the note
      // above it name the server.
      return (
        <Button
          literal
          variant={variant}
          size={size}
          iconEnd="arrow-up"
          fullWidth
          isDisabled={banned}
          disabledReason={t('mkt.suspended')}
          aria-label={t('up.toPlanNamed', { server: serverName, plan: title })}
          // The whole id the person picked (subByWholeId resolves only that): an 8-character ending could name another server,
          // or, when the picked one leaves the list, the one that shares its ending.
          onPress={() => go(links.checkout('upgrade', { view: 'plans', sub: target.id, plan, exact: true, family: c.family }))}
        >
          {t('up.toPlanShort', { plan: title })}
        </Button>
      );
    return (
      // The checkout opens on the term this card shows (its own shortest when it does not sell the one picked above).
      <Button literal variant={variant} size={size} iconEnd="arrow-right" fullWidth isDisabled={banned} disabledReason={t('mkt.suspended')} onPress={() => go(links.checkout('buy', { view: 'plans', plan, exact: true, family: c.family, sale: !!c.sale, term: cardTerm(c, activeTerm)?.term.termMonths ?? null }))}>
        {t('getNamed', { plan: title })}
      </Button>
    );
  };

  // Whole ids (subByWholeId resolves only those); a label that two servers share says which is which.
  const labels = subLabels(choices);
  // A server on the largest plan it can move to (no upgrade on sale for it): its label says so.
  const atTop = (x: RawSub): boolean => !!plans.data && !plans.isError && upgradeCandidates(x, plans.data).length === 0;
  // "name · plan": the catalogue's title of the server's own version, else the plan title its record carries (a version
  // no longer on sale keeps its name), else identify it as a server.
  const serverLabel = (x: RawSub, name: string): string => {
    const own = ownCatalogue(x, cmp?.plans ?? [], raw)?.title;
    const recorded = typeof x.plan?.title === 'string' ? x.plan.title.slice(0, 120) : '';
    const plan = [own, recorded].find((p) => p && !name.split(' · ').includes(p));
    return plan ? t(atTop(x) ? 'plans.forSubTop' : 'plans.forSub', { server: name, plan }) : t('fit.single', { name });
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
      variant="segments"
      fit="content"
      items={[
        { id: 'new', icon: 'plus', label: t('plans.intentBuy') },
        {
          id: 'upgrade',
          icon: 'arrow-up',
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
  const blockedReason = !blocked || subs.isPending || subs.isError
    ? undefined
    : choices.length > 0
      ? askedSub
        ? t('plans.forCantAt', { server: hostLabel(askedSub) })
        : t('plans.forGoneAt')
      : askedSub
        ? t('plans.forCantBuyOnly', { server: hostLabel(askedSub) })
        : t('plans.forGoneBuyOnly');
  // After the switch, upgrading only: the server, a Select with two or more (or when the link's server cannot upgrade and
  // another can), its name and plan as words with one. Buying, nothing: the Free card says the free server is kept.
  const serverNote = !upgradeOn
    ? undefined
    : choices.length > 1 || (blocked && choices.length > 0)
      ? (
          <div className={s.pick}>
            <ServerChoice
              t={t}
              servers={choices.map((x, i) => {
                const name = labels[i] as string, words = serverLabel(x, name);
                return {
                  id: x.id, name, words, plan: x.plan?.title ?? t('servers.paid'), place: subPlaceName(x), until: day(x.paid_through),
                  computers: x.plan?.resources?.max_computers ?? null, note: atTop(x) ? words : t('plans.upgradeNote', { server: name }),
                };
              })}
              value={target?.id}
              onChange={(v) => { if (v) go(links.plansOn(v), { replace: true }); }}
            />
            {blockedReason && <RowNote>{blockedReason}</RowNote>}
          </div>
        )
      : target && choices.length === 1
        ? // the one server that can upgrade is the target (choices holds it), its name unique among one
          <RowNote>{serverLabel(target, serverName)}</RowNote>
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
        variant="segments"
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
  // A link whose server cannot upgrade: real read errors stay in a Band with Details; pending or buy-only states sit as helper text.
  const blockedBand = !blocked ? undefined : subs.isPending ? (
    <RowNote>{t('plans.forPending')}</RowNote>
  ) : subs.isError ? (
    <Band error={subs.error}>
      {t('plans.forErrAt')}
    </Band>
  ) : choices.length === 0 && blockedReason ? (
    <RowNote>{blockedReason}</RowNote>
  ) : undefined;
  // Said once to a screen reader after the person picks a term (a polite status line; nothing is said on load).
  const [announced, setAnnounced] = useState<number | null>(null);
  // The optional guide retains each threshold for moving up. Only while the
  // plans are for a new server (with a server picked, or asked for, the note says what each column means for it), only
  // over a catalogue that answered (Free would point to bare metal while the plans are still on their way), and to bare
  // metal only when the band below is drawn. (`mode` stays a guard: a column smaller than a picked plan never hints.)
  const hintOf = (i: number): string | undefined => {
    if (target || blocked || !cmp || plans.isPending || plans.isError) return undefined;
    // A paid plan with the same computer limit as Free does not raise that limit.
    const cap = freeData?.max;
    const h = i === 0 && cap
      ? nextHint(onSale.filter((p) => p.computers !== null && p.computers > cap), i, cap, !!market)
      : nextHint(onSale, i, freeData?.max ?? null, !!market);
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

  // The recommendation uses only current, fully read subscriptions and the same eligible versions
  // as the actions. A hand-off's suggestion takes precedence. Never recommend a known full location.
  const usageView = target && !usage.isError && usage.data && !subs.isError && subs.data && !subs.data.partial
    ? aiUsage(usage.data, subs.data.subs, raw, kinds.data ?? {}, kinds.placements) : undefined;
  const readings = usageView && !usageView.truncated ? usageView.servers : [];
  const eligible = onSale.filter((c) => {
    const locations = regionsBy[c.id];
    if (!target && (locations?.state === 'refused' || (locations?.state === 'list' && !locations.regions.length))) return false;
    const mode = columnMode(c, target, ups, cols, raw);
    return !!checkoutPlan(c, raw) && (mode === 'get' || mode === 'upgrade');
  });
  const complete = !subs.isError && subs.data && !subs.data.partial ? paid : undefined;
  const suggested = !blocked && !banned ? eligible.find((c) => isSuggested(c, want)) : undefined;
  const fit = !want && !blocked && !banned && onSale.length
    ? planFit(t, eligible, readings, target, activeTerm, freeData, free.used, complete) : null;
  const pickId = suggested?.id ?? fit?.id;
  const narrow = useContainerNarrow(812);
  // Where every plan fits as a column, the comparison is the view; with less room each plan is a card of its own.
  const table = !useContainerNarrow(compareMinWidth(onSale.length + 1, HEAD_LEADS)) && HEAD_LEADS;
  const offers = [...onSale];
  const at = offers.findIndex((c) => c.id === pickId);
  // Put the recommendation within reach on a phone. Preserve the catalogue scale on a wide screen.
  if (narrow && at > 0) offers.unshift(...offers.splice(at, 1));
  const offerOf = (c: Plan): PlanOfferProps => {
    const mode = columnMode(c, target, ups, cols, raw);
    const regions = regionsBy[c.id];
    const ram = c.rows.find((r) => r.id === 'ram')?.gb;
    const typical = t(!ram ? 'story.any' : ram >= 16 ? 'story.max' : ram >= 8 ? 'story.mid' : 'story.entry');
    const n = subs.isError ? 0 : serversOn(c, subs.data?.subs, raw);
    const isPick = pickId === c.id;
    const linked = !!suggested && isPick;
    return {
      t,
      plan: c,
      owned: mode === 'current' ? t('yourPlan') : n ? t('story.on', { count: n }) : null,
      pick: isPick ? t(linked ? 'story.suggest' : 'story.pick') : undefined,
      reason: linked ? t('story.fromLink') : isPick ? fit?.why : undefined,
      layers: Math.min(3, onSale.indexOf(c) + 1),
      purpose: target && mode === 'upgrade' ? gain(t, target, c) ?? typical : typical,
      warning: !upgradeOn && regions?.state === 'list' && !regions.regions.length ? t('plans.regionsFull') : undefined,
      places: !upgradeOn && regions?.state === 'list' ? regions.regions : null,
      price: price(c),
      action: actionOf(c),
      actionNote: actionNoteOf(c),
      email: { limits: paidPlanLimits(mailPlans.data, c.tier) },
    };
  };
  // What each card offers, for the same plan's column in Compare plans.
  const shown = offers.map(offerOf);
  const heads: Record<string, CompareChoice> = {
    ...Object.fromEntries(shown.map((o) => [`plan:${o.plan.id}`, { action: actionOf(o.plan, 'head'), actionNote: o.actionNote, pick: o.pick, owned: target && columnMode(o.plan, target, ups, cols, raw) === 'current' ? o.owned ?? undefined : (subs.isError ? 0 : serversOn(o.plan, subs.data?.subs, raw)) ? t('plans.mine', { count: serversOn(o.plan, subs.data?.subs, raw) }) : undefined, purpose: o.warning ?? o.purpose }] as const)),
    ...(market ? { bare: { action: <BrowseMachines t={t} open={market.open} quiet place="head" />, purpose: t('plans.bareUse') } } : {}),
  };
  const next = (showFree ? [null, ...onSale] : onSale).flatMap((c, i) => {
    const value = hintOf(showFree ? i : i + 1);
    return value ? [{ label: c?.title ?? t('plans.free'), value }] : [];
  });
  const freeText = freeData && free.used !== undefined && freeData.max
    ? t('story.inUse', { used: free.used, max: freeData.max })
    : freeData?.max ? t('story.capacity', { count: freeData.max }) : null;
  const freeKept = freeData ? (freeServer ? t('story.kept', { server: freeServer }) : t('story.keep')) : null;
  // Who holds it: its line, and the way to it. Everyone else reads over the plans how to get it (FreeCard).
  const freeRow = part.view === 'have' && (
    <div className={s.free} role="group" aria-label={t('plans.free')}>
      <div className={s.freeWords}>
        <SignText sign={{ pixel: 'computer' }}><bdi className={s.use}>{t('free.name', { price: priceShort(0) })}</bdi></SignText>
        {freeText && <RowNote>{freeText}</RowNote>}
        {freeKept && <RowNote>{freeKept}</RowNote>}
        <EmailLine t={t} limits={mailPlans.data?.free_server} />
      </div>
      <Link href={freeId ? computers.server(freeId) : computers.servers}>{f('have.open')}</Link>
      <Link variant="nav" href={links.freeDetails(want, asked, term)}>{t('plans.freeDetails')}</Link>
    </div>
  );
  return (
    <>
      {market && <BareFactsRead cell={bare} />}
      <PlansLayout
        t={t}
        titleRef={titleRef}
        table={table}
        notice={(
          <>
            {/* Free, as on the web: what comes next for this account. While that is read, only who has no server is told so. */}
            {!upgradeOn && <FreeCard free={part.view === 'reading' && (paid.length > 0 || pays === true) ? { ...part, view: null } : part} />}
          </>
        )}
        controls={(
          <>
            {modeSwitch}
            {serverNote}
            {!upgradeOn && termControl}
          </>
        )}
        manage={<Link href={links.subscriptions} variant="nav">{t('overview.manage')}</Link>}
        offers={(
          <>
            {blockedBand}
            {upgradeOn && (keepsLine || (target && ups.size > 0)) && <RowNote>{keepsLine}{keepsLine && '. '}{target && ups.size > 0 && t('story.preview')}</RowNote>}
            {termRow && (
              <Announced words={announced === null ? null : announced === 3 ? t('term.announcedQuarterly') : announced === 12 ? t('term.announcedYearly') : t('term.announced', { count: announced })} />
            )}
            {table ? upgradeOn && fit?.why && pickId === fit.id && <RowNote>{t('plans.pickWhy', { plan: shown.find((o) => o.plan.id === pickId)?.plan.title ?? '', why: fit.why })}</RowNote> : <PlanOffers offers={shown} />}
            {table ? null : plans.isPending ? (
              <Skeleton variant="table" rows={5} columns={1} />
            ) : plans.isError || !cmp ? (
              <ErrorState size="sm" title={t('buy.loadErr')} error={plans.error} onRetry={refusedHere(plans.error) ? undefined : () => void plans.refetch()} />
            ) : onSale.length === 0 ? (
              <EmptyState size="sm" icon="market" title={t('buy.noneOnSale')} />
            ) : null}
          </>
        )}
        free={freeRow}
        metal={market ? <BandOverRead t={t} open={market.open} cell={bare} email={{ limits: mailPlans.data?.server_rental }} quiet /> : null}
        compare={<CompareOverRead t={t} cell={bare} regions={regionsBy} term={upgradeView ? null : activeTerm} listPrices={upgradeView} choices={heads} next={next} lead={table} />}
        notes={(
          <>
            {/* Only an answer that knows discount codes (every plan then says whether it has one). */}
            {!banned && !upgradeView && onSale.some((c) => c.sale !== undefined) && <CodeField t={t} onUsable={() => void refetchPlans()} />}
            {/* With no server at all, in the same words as an offer's email line (said only once the read answered); a plan
                with no mailbox says there is no email without a server. */}
            {noServerMail && <RowNote>{noServerMail.max_mailboxes === 0 ? t('plans.emailNoServerNone') : t('plans.emailNoServer', { value: emailValue(noServerMail, t) })}</RowNote>}
            {!banned && <OpenNotice t={t} />}
          </>
        )}
        included={<PlansMore t={t} />}
        links={<PlansLinks t={t} />}
      />
    </>
  );
}
