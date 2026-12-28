// Pure functions of the onboarding page (no React, no I/O): what the loading screen shows, worked out only from
// what the Hub read. Nothing here counts time as progress: a step is done when a read proves it.
//
// What a read can prove, coarsest first:
//   account   the Hub is signed in (always true on this page)
//   server    the account has its server: a computer row exists, or the free-tier status says its server is claimed
//   computer  a computer row exists in the list
//   running   that row's status is "running"
import { commerceRules, type SetupState } from '@core';
import { hubDir } from '@kit/pure';

/** A computer row's status in the list answer, parsed: anything this page does not know is 'other', never a guess. */
export type Phase = 'running' | 'making' | 'stopped' | 'failed' | 'other';

/** The statuses of a computer on its way to running: being made (creating, claiming, copying) or coming up (core's
 *  computerState 'starting' words). */
const MAKING: ReadonlySet<string> = new Set(['creating', 'claiming', 'copying', 'starting', 'provisioning', 'pending', 'restarting']);

/** The one parser of a list row's `status` for this page. */
export function phaseOf(status: unknown): Phase {
  if (typeof status !== 'string') return 'other';
  const v = status.toLowerCase();
  if (v === 'running') return 'running';
  if (MAKING.has(v)) return 'making';
  if (v === 'stopped' || v === 'paused') return 'stopped';
  if (v === 'failed') return 'failed';
  return 'other';
}

export interface Row {
  id: string;
  name: string;
  /** name.last4: how a link names it, never the full id. */
  handle: string;
  phase: Phase;
  /** While it is made: still being added (creating, copying) or coming up (every other making word). */
  work?: Work;
  /** Where it runs, as the list row says it (any part may be missing). */
  place?: { city?: string; flag?: string; server?: string };
}

/** The setup step a computer that is being made is at: Add computer, or Start computer. */
export type Work = 'add' | 'start';

/** The step of a making status: the row is still being added (creating, copying), or it is assigned and coming up. */
export function workOf(status: unknown): Work {
  const v = typeof status === 'string' ? status.toLowerCase() : '';
  return v === 'creating' || v === 'copying' ? 'add' : 'start';
}

/** What blocks the first computer and needs the person; Home's setup panel holds the action for each. */
export type Block = 'invite' | 'waiting' | 'capacity' | 'mailbox' | 'review' | 'reviewDenied' | 'held' | 'emailChange' | 'expired' | 'reinstalled' | 'unclaimed'
  | 'checkWaiting' | 'checkRequired' | 'checkAhead' | 'checkPhone' | 'checkPassed' | 'checkReview' | 'checkRefused';

export type Stage =
  | { kind: 'choose'; mode: 'unavailable' | 'unknown' | 'replacing' | 'paidReserved' | 'owned' }
  /** The first list read is out. */
  | { kind: 'loading' }
  /** The first list read failed: nothing is known. */
  | { kind: 'unread' }
  /** No computer row yet and nothing says why: the setup state is unread, unreadable, or says nothing either way. */
  | { kind: 'looking' }
  /** No computer row yet; the account has a server to add one on: its free server, claimed, or (paid) the server of a
   *  paid plan, where nothing says a free server is claimed and no free-server wording fits. */
  | { kind: 'reserved'; paid?: true }
  /** No computer row yet; a paid plan was bought and its server is still being set up (core 'paidSetup'): the server
   *  step is under way, and the first computer can be added once it is ready. Never a free-server word. */
  | { kind: 'planSetup' }
  /** A row exists and is being made. */
  | { kind: 'making'; computer: Row }
  | { kind: 'ready'; computer: Row }
  /** A row exists and is stopped (an account that has been here before). */
  | { kind: 'stopped'; computer: Row }
  | { kind: 'failed'; computer: Row }
  /** A row exists in a state this page does not know (ending, expired, a new word): Computers says what it is. */
  | { kind: 'unknown'; computer: Row }
  /** A shared (token) session that shows no computer: nothing about an account's setup is read for it. */
  | { kind: 'shared' }
  /** This realm holds no computer; another realm of the account does. */
  | { kind: 'elsewhere' }
  | { kind: 'blocked'; why: Block };

export interface Reads {
  /** The computer list: undefined while its first read is out, null when that read failed. */
  rows: readonly Row[] | null | undefined;
  /** The list answer is the whole list (one page): only then does "no row" mean "no computer". */
  whole: boolean;
  /** The setup state: undefined while unread or not asked for, null when its read failed. */
  setup: SetupState | null | undefined;
  /** An account session (default). False: a shared (token) session, for which no setup state is read. */
  account?: boolean;
  /** The computer the shell shows, when it is one of the rows. */
  currentId?: string;
}

const ORDER: readonly Phase[] = ['running', 'making', 'stopped', 'failed'];

/** The computer the screen is about: the shell's own when it is usable, else the furthest along. */
export function pickRow(rows: readonly Row[], currentId?: string): Row | undefined {
  const usable = rows.filter((r) => r.phase !== 'other');
  const current = usable.find((r) => r.id === currentId && r.phase === 'running');
  if (current) return current;
  return [...usable].sort((a, b) => ORDER.indexOf(a.phase) - ORDER.indexOf(b.phase))[0];
}

function blockOf(s: SetupState): Block | null {
  if (s.kind === 'invite' || s.kind === 'waiting' || s.kind === 'capacity' || s.kind === 'mailbox' || s.kind === 'expired' || s.kind === 'reinstalled') return s.kind;
  // The free server is given after a review (pending or declined), is on hold for a while, or waits on an email change.
  if (s.kind === 'review') return s.denied ? 'reviewDenied' : 'review';
  if (s.kind === 'emailChange') return 'emailChange';
  // The free-server check: Home starts it and says what comes next.
  if (s.kind === 'checkRequired') return s.ahead ? 'checkAhead' : 'checkRequired';
  if (s.kind === 'checkWaiting' || s.kind === 'checkPhone' || s.kind === 'checkPassed' || s.kind === 'checkReview' || s.kind === 'checkRefused') return s.kind;
  // A hold that has ended is a free server to claim: Home has the button.
  if (s.kind === 'held') return s.claim ? 'unclaimed' : 'held';
  // The account can still get its free computer and nothing has claimed it: Home offers it.
  if (s.kind === 'empty' && s.freeSetup === true) return 'unclaimed';
  return null;
}

export function stageOf(r: Reads): Stage {
  if (r.rows === undefined) return { kind: 'loading' };
  if (r.rows === null) return { kind: 'unread' };
  const computer = pickRow(r.rows, r.currentId);
  if (computer) {
    if (computer.phase === 'running') return { kind: 'ready', computer };
    if (computer.phase === 'making') return { kind: 'making', computer };
    if (computer.phase === 'stopped') return { kind: 'stopped', computer };
    return { kind: 'failed', computer };
  }
  // A computer is there in a state this page cannot name: never "looking for your first computer".
  const odd = r.rows.find((x) => x.id === r.currentId) ?? r.rows[0];
  if (odd) return { kind: 'unknown', computer: odd };
  if (r.account === false) return { kind: 'shared' };
  // The list is whole and empty, and the read that says why failed: that is a failed read, not a wait.
  if (r.whole && r.setup === null) return { kind: 'unread' };
  // Rows beyond the first page may exist, or the setup state is not read yet: no claim either way.
  if (!r.whole || !r.setup) return { kind: 'looking' };
  // A paid plan being set up: its own wait, never a free-server block.
  if (r.setup.kind === 'unavailable' || r.setup.kind === 'paidReserved' || r.setup.kind === 'replacing' || r.setup.kind === 'owned') return { kind: 'choose', mode: r.setup.kind };
  if (r.setup.kind === 'paidSetup') return { kind: 'planSetup' };
  const why = blockOf(r.setup);
  if (why) return { kind: 'blocked', why };
  if (r.setup.kind === 'empty') {
    if (r.setup.accountComputers === true) return { kind: 'elsewhere' };
    // All realms: 'empty' without free setup is the free-tier status saying the server is claimed. In a realm that
    // answer says nothing about the server (accountComputers false or unknown): keep looking.
    // Only an answer that says the free server is owned (claimed) is the free server; without it the state comes from a
    // live paid plan (core/setup.ts), and the page says so in the plan's words.
    if (r.setup.freeSetup === false && r.setup.accountComputers === undefined) return r.setup.claimed === true ? { kind: 'reserved' } : { kind: 'reserved', paid: true };
  }
  return { kind: 'looking' };
}

export type StepId = 'account' | 'server' | 'computer' | 'running';
export type StepState = 'done' | 'now' | 'next' | 'stuck';
export interface Step {
  id: StepId;
  state: StepState;
}

const STEPS: readonly StepId[] = ['account', 'server', 'computer', 'running'];
const line = (...states: StepState[]): Step[] => STEPS.map((id, i) => ({ id, state: states[i] ?? 'next' }));

/** The four steps for a stage. A step is 'done' only when the stage proves it. */
export function stepsOf(stage: Stage): Step[] {
  switch (stage.kind) {
    // Nothing past the account is read yet: no step is claimed as under way.
    // No free plan for this account: the server step waits for the person to pick a paid one.
    case 'choose': return stage.mode === 'unavailable' ? line('done', 'stuck', 'next', 'next') : [];
    case 'loading':
    case 'shared':
      return line('done', 'next', 'next', 'next');
    case 'looking':
    // A paid plan's server is being set up: the server step is under way by itself.
    case 'planSetup':
      return line('done', 'now', 'next', 'next');
    // The read failed: nothing past the account is known, and nothing moves until the person tries again.
    case 'unread':
      return line('done', 'stuck', 'next', 'next');
    // The free server is claimed; nothing says a computer is being made on it (core/setup.ts): no step under way.
    case 'reserved':
      return line('done', 'done', 'next', 'next');
    case 'making':
      return stage.computer.work === 'add' ? line('done', 'done', 'now', 'next') : line('done', 'done', 'done', 'now');
    case 'ready':
      return line('done', 'done', 'done', 'done');
    case 'stopped':
    case 'elsewhere':
    case 'unknown':
      return line('done', 'done', 'done', 'next');
    case 'failed':
      return line('done', 'done', 'done', 'stuck');
    // On the list for a free server: the server step is under way by itself (nothing waits for the person, and no
    // read here polls for it: the server step moves on a later visit).
    case 'blocked':
      if (stage.why === 'waiting') return line('done', 'now', 'next', 'next');
      // Under review, on hold or waiting on an email change: no server is being reserved yet and nothing is asked of
      // the person: the server step is still to come.
      if (stage.why === 'review' || stage.why === 'held' || stage.why === 'emailChange') return line('done', 'next', 'next', 'next');
      // Not invited yet, or a check passed or under review: nothing is asked of the person now.
      if (stage.why === 'checkWaiting' || stage.why === 'checkPassed' || stage.why === 'checkReview') return line('done', 'next', 'next', 'next');
      return line('done', 'stuck', 'next', 'next');
  }
}

/** The stages a later read can still move without the person doing anything: no row yet (looking, a reserved
 *  server whose computer is still to come, or a paid plan's server being set up) or a row being made. */
export function waits(stage: Stage): boolean {
  return stage.kind === 'looking' || stage.kind === 'reserved' || stage.kind === 'planSetup' || stage.kind === 'making';
}

/** The step setup stopped on for good: the computer did not start, or no free server has room. Only these get hazard
 *  stripes; every other stop that waits on the person stays neutral. */
export function hazardOf(stage: Stage): StepId | undefined {
  if (stage.kind === 'failed') return 'running';
  if (stage.kind === 'blocked' && stage.why === 'capacity') return 'server';
  return undefined;
}

/** Where a person with no computer stands while setup is blocked: 'wait' when nothing is asked of them (no step is
 *  stuck: they wait for their free server and are told when it moves), 'home' when Home holds their next step. null in
 *  every other stage (a computer row, a read under way or failed, a session or realm that shows none). */
export type Standing = 'wait' | 'home';

export function standingOf(stage: Stage): Standing | null {
  if (stage.kind !== 'blocked') return null;
  return stepsOf(stage).some((x) => x.state === 'stuck') ? 'home' : 'wait';
}

/** The large line on the left while there is no computer, by where the person stands: waiting for a free server
 *  ('queue'), its review pending ('review'), on hold or not claimable yet ('later'), the next step on Home ('home') or,
 *  with a reserved server and no computer, on Computers ('computers'). null: the product's promise stays (a computer
 *  row, a read under way or failed, a session or realm that shows none, and a refused check: the card says the
 *  decision, and no headline should read as a step to take). */
export type Headline = 'queue' | 'review' | 'later' | 'home' | 'computers';

export function headlineOf(stage: Stage, served: (page: 'home' | 'computers') => boolean): Headline | null {
  // A line that sends the person to a page this load does not serve is not said.
  if (stage.kind === 'reserved') return served('computers') ? 'computers' : null;
  if (stage.kind === 'blocked' && stage.why === 'checkRefused') return null;
  const standing = standingOf(stage);
  if (standing === 'home') return served('home') ? 'home' : null;
  if (standing === null) return null;
  const why = stage.kind === 'blocked' ? stage.why : null;
  if (why === 'review' || why === 'checkReview') return 'review';
  if (why === 'held' || why === 'emailChange') return 'later';
  return 'queue';
}

/** How the learning topics play: not before the first read (checking), on their own while setup runs or the person
 *  waits for a free server with nothing to do (the topics are what they can read meanwhile), and paused once it is
 *  ready or stopped on something the person must do (ready plays again on Play). */
export function playOf(stage: Stage): 'checking' | 'setup' | 'halted' | 'ready' {
  if (stage.kind === 'loading') return 'checking';
  if (stage.kind === 'ready') return 'ready';
  return waits(stage) || standingOf(stage) === 'wait' ? 'setup' : 'halted';
}

/** Reads again every 5 s for 3 minutes, then every 30 s for 30 more, then stops and offers Check again. */
export const FAST_POLLS = 36;
export const SLOW_POLLS = 60;
export const FAST_MS = 5000;
export const SLOW_MS = 30_000;

/** How long to wait before read number `polls + 1`, or null when the page stops reading on its own. */
export function pollDelay(stage: Stage, polls: number): number | null {
  if (!waits(stage)) return null;
  if (polls < FAST_POLLS) return FAST_MS;
  if (polls < FAST_POLLS + SLOW_POLLS) return SLOW_MS;
  return null;
}

/** The steps as shown: once the page has stopped reading on its own, the step under way waits for the person. */
export function shownSteps(stage: Stage, polls: number): Step[] {
  const steps = stepsOf(stage);
  return waitNote(stage, polls) === 'paused' ? steps.map((x) => (x.state === 'now' ? { ...x, state: 'stuck' as const } : x)) : steps;
}

/** What the status line says about the wait, whichever step it is on: nothing during the fast reads, "longer than
 *  usual" (with Get help) while the page reads slowly, then "stopped checking" once it stopped reading on its own. */
export function waitNote(stage: Stage, polls: number): 'slow' | 'paused' | null {
  if (!waits(stage) || polls < FAST_POLLS) return null;
  // A paid plan's server waits for the person to add a computer: nothing is being set up, so no note says setup goes on.
  if (stage.kind === 'reserved' && stage.paid) return null;
  return polls < FAST_POLLS + SLOW_POLLS ? 'slow' : 'paused';
}

/** The first word of the account name; an all-lowercase user name reads as a name ("ada" becomes "Ada"). */
export function firstName(name: string | undefined): string | undefined {
  const word = name?.trim().split(/\s+/)[0];
  if (!word) return undefined;
  return word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word;
}

/** The first steps once the computer runs: what the computer does first, then what belongs to the account. Each is a link
 *  into the page that holds it. */
export const NEXT = ['bot', 'chat', 'program', 'terminal', 'ai', 'key', 'mail', 'domains', 'guide'] as const;
export type NextId = (typeof NEXT)[number];

/** The page that holds each step: a step shows only when this load serves that page. */
export const NEXT_PAGE: Readonly<Record<NextId, string>> = { bot: 'bots', chat: 'bots', program: 'programs', terminal: 'computers', ai: 'ai', key: 'keys', mail: 'mail', domains: 'domains', guide: 'guide' };

/**
 * The first steps to offer. Only once the computer runs; only those whose page this load serves; making an API key only
 * in a session that may act on the account (`mayAct`: an access key session may not); connecting an AI account only when
 * that session is not framed either (`account`); and Hoody Email and domains only when their reads said there is
 * something to set up.
 */
export function nextActions(o: { stage: Stage; served: (page: string) => boolean; mayAct: boolean; account: boolean; mailbox: boolean; domain: boolean }): NextId[] {
  if (o.stage.kind !== 'ready') return [];
  const may: Partial<Record<NextId, boolean>> = { key: o.mayAct, ai: o.account, mail: o.mailbox, domains: o.domain };
  return NEXT.filter((id) => o.served(NEXT_PAGE[id]) && may[id] !== false);
}

/** Question 1's answer moves what it names up: its topics play next and its actions come first in What next (section
 *  44d). Order only: nothing is added, marked or left out. */
export const FIRST_GOAL_TOPICS: Readonly<Record<string, readonly CardId[]>> = {
  ai_agents: ['agent', 'bots'],
  browser: ['computers'],
  learn: ['computers'],
  files: ['files'],
  host_app: ['programs'],
  dev_env: ['computers', 'agent'],
  automation: ['scripts'],
  other: [],
};
export const FIRST_GOAL_NEXT: Readonly<Record<string, readonly NextId[]>> = {
  ai_agents: ['bot', 'chat'],
  browser: ['program'],
  learn: ['guide'],
  files: [],
  host_app: ['program'],
  dev_env: ['terminal'],
  automation: ['terminal'],
  other: ['guide'],
};

/** `base` with what the picks name first (in the picks' order, each once); the rest keep their order. Picks not in the
 *  table, and named ids not in `base`, change nothing. */
export function promoted<T extends string>(base: readonly T[], picks: readonly string[], table: Readonly<Record<string, readonly T[]>>): T[] {
  const first = picks.flatMap((p) => table[p] ?? []).filter((id) => base.includes(id));
  return [...new Set([...first, ...base])];
}

/** The cards, in the order a newcomer meets the ideas: a computer, what runs on it, who works on it, how it is kept apart. */
export const CARDS = ['computers', 'programs', 'files', 'agent', 'bots', 'scripts', 'realms', 'keys'] as const;
export type CardId = (typeof CARDS)[number];

/** A card's text stays a short read: the layout rule's budget for one region of explanation (anatomy `explain.budget`). */
export const CARD_BUDGET = 150;

/** The example address of the Programs topic's second chip: `*.` and the deployment's own programs domain, or nothing
 *  when that domain is not a plain host name. Display text only: the links come from the pages' own builders. */
export function programsExampleHost(configured: string): string | undefined {
  const domain = configured.trim().toLowerCase().replace(/\.$/, '');
  const labels = domain.split('.');
  const label = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
  if (domain.length > 253 || labels.length < 2 || labels.some((x) => !label.test(x))) return undefined;
  return `*.${domain}`;
}

// ── Skip the queue: the paid plans beside the wait ────────────────────────────────────────────────────────────────

/** The choice to start a paid server now shows only while the person waits in line for a free server (the `queue`
 *  headline) and this session may buy there: this load serves Billing, where the purchase is made, the session holds
 *  the purchase permission and the page is not framed (as Home's waiting panel: a checkout that would be refused is
 *  left out). Never under review, on hold, at a step Home
 *  holds, with a reserved server or a computer, nor before the setup read answered. */
export function skipShown(headline: Headline | null, mayBuy: boolean): boolean {
  return headline === 'queue' && mayBuy;
}

/** One billing term of a plan as the plans read parses it (core's parsePlanBillingTerms). */
type Term = commerceRules.BillingTerm;

/** A paid plan as the chooser shows it: what the plans read says, nothing worked out beyond its own figures. */
export interface PlanOffer {
  /** The plan version id: the checkout link names exactly this version. */
  id: string;
  /** The plan (family id) that version is of: the checkout still opens the plan when a discount code changed its version. */
  family: string;
  /** The catalogue's title; empty when the read gives none (the view names it "Paid server"). */
  title: string;
  /** The monthly list price, in cents (above zero): the "was" beside a longer term's lower figure. */
  listCents: number;
  /** The normal monthly price, in cents, where a discount code of this account makes `listCents` lower; null without one. */
  normalCents: number | null;
  /** The monthly price where the plan is sold monthly (the monthly term's charge, or the list price of a plan the read
   *  lists no terms for: an older catalogue, billed monthly); null when it is sold only on longer terms. */
  monthlyCents: number | null;
  /** The plan's terms on sale, shortest first (the API's own figures); empty for an older catalogue (monthly). */
  terms: Term[];
  /** The yearly term when the plan sells one. */
  yearly: Term | null;
  /** The facts the card lists, from core's planFacts (a field the read leaves out is left out). */
  facts: { computers?: number; cores?: number; ram?: number; disk?: number };
}

const textOf = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/**
 * The plans on sale, cheapest first (the catalogue's own order between equal prices): core's validPlan (an id, a family,
 * a price above zero), each version once, and only a version whose id names it alone in the read (no other entry has it
 * as id or family), so the checkout opens exactly the card's plan (Billing's rule for its columns' links). The free
 * plan is not on sale (a price of zero) and never shows. A plan sold only on longer terms is offered on its own
 * shortest term (shownTerm); the line's "from ... a month" counts only plans sold monthly.
 */
export function planOffers(raw: unknown): PlanOffer[] {
  if (!Array.isArray(raw)) return [];
  const list = raw as unknown[];
  const named = (id: string) => list.filter((p) => !!p && typeof p === 'object' && ((p as { id?: unknown }).id === id || (p as { family_id?: unknown }).family_id === id));
  const offers: (PlanOffer & { sort: number })[] = [];
  for (const p of list) {
    if (!commerceRules.validPlan(p)) continue;
    const own = named(p.id);
    if (own.length !== 1 || own[0] !== p) continue;
    const r = p as Record<string, unknown>;
    const text = r.text && typeof r.text === 'object' ? (r.text as Record<string, unknown>) : {};
    const terms = Array.isArray(r.terms) ? (r.terms as Term[]) : [];
    const monthly = terms.find((x) => x.termMonths === 1);
    const facts: PlanOffer['facts'] = {};
    for (const f of commerceRules.planFacts(p)) if (f.id === 'computers' || f.id === 'cores' || f.id === 'ram' || f.id === 'disk') facts[f.id] = f.value;
    offers.push({
      id: p.id,
      family: p.family_id,
      title: textOf(text.title, 120) || textOf(text.type_label, 120),
      listCents: p.price_cents_per_month,
      normalCents: (r.sale as commerceRules.PlanSale | null | undefined)?.listCentsPerMonth ?? null,
      monthlyCents: monthly ? monthly.chargeCents : terms.length === 0 ? p.price_cents_per_month : null,
      terms,
      yearly: terms.find((x) => x.termMonths === 12) ?? null,
      facts,
      sort: typeof r.sort_order === 'number' && Number.isFinite(r.sort_order) ? r.sort_order : 0,
    });
  }
  const first = (o: PlanOffer) => shownTerm(o, 1).perMonth;
  return offers.sort((a, b) => first(a) - first(b) || a.sort - b.sort).map(({ sort: _sort, ...o }) => o);
}

/** What one card shows for the term picked (Billing's cardTerm): that term where the plan sells it, else the plan's own
 *  shortest term (`fallback`, its checkout opening on that term); `only` when that is the one term it sells. An older
 *  catalogue's plan (no terms) is monthly at its list price. */
export interface ShownTerm {
  months: number;
  perMonth: number;
  charge: number;
  savings: number;
  freeMonths: number;
  fallback: boolean;
  only: boolean;
}
export function shownTerm(o: PlanOffer, picked: 1 | 12): ShownTerm {
  const own = o.terms.find((x) => x.termMonths === picked);
  const t = own ?? o.terms[0];
  if (!t) return { months: 1, perMonth: o.listCents, charge: o.listCents, savings: 0, freeMonths: 0, fallback: picked !== 1, only: true };
  return { months: t.termMonths, perMonth: t.effectiveCentsPerMonth, charge: t.chargeCents, savings: t.savingsCents, freeMonths: t.freeMonths, fallback: !own, only: !own && o.terms.length === 1 };
}

/** What a card shows a month on the term picked (shownTerm's per-month figure). */
export function shownMonthly(o: PlanOffer, term: 1 | 12): number {
  return shownTerm(o, term).perMonth;
}

/** The cards in the order the term picked shows them: cheapest a month first (so "Lowest price" and the one accent sit
 *  on the first card on either term), the monthly order between equal figures. */
export function rankOffers(offers: readonly PlanOffer[], term: 1 | 12): PlanOffer[] {
  return offers
    .map((o, i) => ({ o, i, c: shownMonthly(o, term) }))
    .sort((a, b) => a.c - b.c || a.i - b.i)
    .map((x) => x.o);
}

/** The Monthly | Yearly choice is offered only when the plans really sell both: some plan monthly and some yearly. */
export function sellsYearly(offers: readonly PlanOffer[]): boolean {
  return offers.some((o) => o.yearly !== null) && offers.some((o) => o.monthlyCents !== null);
}

/** The yearly term's offer when every plan on sale sells it with the same months free, two or more (the switch's badge,
 *  "2 months free"; its sentence has no singular form); else null. */
export function yearlyFreeMonths(offers: readonly PlanOffer[]): number | null {
  const sold = offers.map((o) => o.yearly).filter((x): x is Term => x !== null);
  const first = sold[0];
  if (!first || first.freeMonths < 2 || first.discountPercent > 0) return null;
  return sold.length === offers.length && sold.every((x) => x.freeMonths === first.freeMonths && x.discountPercent === 0) ? first.freeMonths : null;
}

/** An amount in cents as a card shows it: whole dollars drop ".00" ("$12", "$24.16"); in a right-to-left language the
 *  amount is one left-to-right run (as Billing shows it). Not an amount: a dash. */
export function priceText(cents: number, keepCents = false): string {
  const exact = commerceRules.centsText(cents);
  const shown = !keepCents && exact.endsWith('.00') ? exact.slice(0, -3) : exact;
  return hubDir() === 'rtl' && shown !== '—' ? `\u2066${shown}\u2069` : shown;
}
