// Get a server, the part without drawing: what the address says, and which offer leads for which need.
import { PLANS_PATH } from '@kit/plansAddress';
import { returnPath } from '../links';
import { cheapestMonth, type Listing } from '../servers/logic';

/** What the person came for: a computer has no room, a server as such, more Hoody AI, or virtual machines. */
export type Need = 'room' | 'servers' | 'ai' | 'vm';
const NEEDS: readonly string[] = ['room', 'servers', 'ai', 'vm'];

export type Step = 'offer' | 'machines' | 'details';

/** What is chosen: a new server on a plan, a larger plan for a server of one's own, or a whole machine. */
export type Pick = { kind: 'plan'; plan: string } | { kind: 'up'; sub: string; plan: string } | { kind: 'machine'; id: string };

/** The window as its address says it. */
export interface Ask {
  need: Need;
  /** The page it was opened from, which it closes to. */
  from: string | null;
  /** The paid server it is about (a subscription's whole id). */
  sub: string | null;
  step: Step;
  pick: Pick | null;
  /** A region code; null: Automatic. */
  city: string | null;
  /** The billing term of a plan, in months; null: the shortest on sale. */
  months: number | null;
  /** The rental term of a machine, in days; null: the shortest. */
  days: number | null;
  /** Opened on this one thing, chosen before: the window shows no other ways. */
  only?: boolean;
}

type Search = Readonly<Record<string, string | undefined>>;

const count = (v: string | undefined): number | null => (v !== undefined && /^\d{1,4}$/.test(v) && Number(v) > 0 ? Number(v) : null);

/** `plan.<id>`, `up.<sub>.<plan>`, `machine.<id>`. Ids of plans and machines may hold a dot: only the first parts are cut. */
export function readPick(v: string | undefined): Pick | null {
  const [kind = '', ...rest] = (v ?? '').split('.');
  const id = rest.join('.');
  if (kind === 'plan' && id) return { kind, plan: id };
  if (kind === 'machine' && id) return { kind, id };
  if (kind === 'up' && rest.length > 1 && rest[0]) return { kind, sub: rest[0], plan: rest.slice(1).join('.') };
  return null;
}

export const pickText = (p: Pick): string => (p.kind === 'plan' ? `plan.${p.plan}` : p.kind === 'up' ? `up.${p.sub}.${p.plan}` : `machine.${p.id}`);

/** null: the address does not open the window. An unknown need opens it for a server as such. */
export function readAsk(q: Search): Ask | null {
  if (!q.get) return null;
  return {
    need: NEEDS.includes(q.get) ? (q.get as Need) : 'servers',
    from: returnPath(q.from),
    sub: q.gsub || null,
    step: q.gstep === 'machines' || q.gstep === 'details' ? q.gstep : 'offer',
    pick: readPick(q.gpick),
    city: q.gcity || null,
    months: count(q.gmonths),
    days: count(q.gdays),
    ...(q.gonly ? { only: true } : {}),
  };
}

/** The window's own address, over the plans. */
export function askHref(a: Ask): string {
  const q = new URLSearchParams({ get: a.need });
  if (a.sub) q.set('gsub', a.sub);
  if (a.step !== 'offer') q.set('gstep', a.step);
  if (a.pick) q.set('gpick', pickText(a.pick));
  if (a.city) q.set('gcity', a.city);
  if (a.months) q.set('gmonths', String(a.months));
  if (a.days) q.set('gdays', String(a.days));
  if (a.only && a.pick) q.set('gonly', '1');
  if (a.from) q.set('from', a.from);
  return `${PLANS_PATH}?${q.toString()}`;
}

/** The link that opens the window on one certain thing (or, with a need alone, on the recommended one). `from`: the page's
 *  whole address, which "Not now" and a finished purchase return to. */
export function openHref(what: Pick | Need, o: { from?: string | null; city?: string | null; months?: number | null; days?: number | null } = {}): string {
  const pick = typeof what === 'string' ? null : what;
  return askHref({
    need: typeof what === 'string' ? what : 'servers',
    from: o.from ?? null,
    sub: pick?.kind === 'up' ? pick.sub : null,
    step: 'offer',
    pick,
    city: o.city ?? null,
    months: o.months ?? null,
    days: o.days ?? null,
    ...(pick ? { only: true } : {}),
  });
}

/** Where a finished purchase returns to: the page the window was opened from, never the window again. Every other address
 *  stays as it is. */
export function afterBuying(from: string | null): string | null {
  // The window's old address was one of Billing: a purchase begun before may still return to it.
  if (!from || !/^\/(?:plans|billing)\?/.test(from)) return from;
  const q = new URLSearchParams(from.slice(from.indexOf('?')));
  return q.has('get') ? (returnPath(q.get('from')) ?? PLANS_PATH) : from;
}

/** The anchor of one plan on the page Plans (lineup/useAtPlan.ts). */
export const PLAN_ANCHOR = 'plan-';

/** Where "Get a server" and an order close to when nothing was bought: always Plans, at what they were about, whatever page they were
 *  opened from. An address of Plans is kept as it is (an opened machine, a filter), and so is the terminal's list of machines. */
export function closeTo(from: string | null, about: { plan?: string | null | undefined; machine?: boolean }): string {
  if (from && (/^\/plans[?#]/.test(from) || /^\/billing\?(?:[^#]*&)?view=servers(?:[&#]|$)/.test(from))) return from;
  return about.machine ? `${PLANS_PATH}#machines` : `${PLANS_PATH}#${about.plan ? PLAN_ANCHOR + encodeURIComponent(about.plan) : 'plans'}`;
}

/** The checkout link with the city chosen here. */
export const withRegion = (href: string, region: string | null): string => (region ? `${href}&region=${encodeURIComponent(region)}` : href);

export interface Choices {
  /** The plan recommended for a new server; null while none can be bought. */
  plan: string | null;
  /** Every plan that can be bought now, in the catalogue's order. */
  plans: readonly string[];
  /** The larger plans of the server the window is about, the recommended one first. */
  ups: readonly string[];
  upSub: string | null;
  machines: readonly Listing[];
}

const upOf = (c: Choices, i: number): Pick | null => (c.upSub && c.ups[i] ? { kind: 'up', sub: c.upSub, plan: c.ups[i] } : null);

/** The one offer that leads: for more AI the larger plan of that server, for virtual machines the cheapest whole machine,
 *  else a new server. What cannot be had gives way to the next that can. */
export function leadOf(need: Need, c: Choices): Pick | null {
  const plan: Pick | null = c.plan ? { kind: 'plan', plan: c.plan } : null;
  const best = cheapestMonth(c.machines)?.listing ?? c.machines.find((l) => l.terms.length > 0);
  const machine: Pick | null = best ? { kind: 'machine', id: best.id } : null;
  // Virtual machines run on a whole machine only: no plan is offered for them.
  if (need === 'vm') return machine;
  return (need === 'ai' ? upOf(c, 0) : null) ?? plan ?? upOf(c, 0) ?? machine;
}

/** The other ways, under the one that leads: at most `most`, the list of all machines not counted. */
export function othersOf(need: Need, shown: Pick, c: Choices, most = 3): Pick[] {
  const lead = leadOf(need, c);
  const plans = c.plans.map((plan): Pick => ({ kind: 'plan', plan }));
  const ups = c.ups.flatMap((_, i) => upOf(c, i) ?? []);
  const all = need === 'vm' ? [] : shown.kind === 'up' || need === 'ai' ? [...ups, ...plans] : [...plans, ...ups.slice(0, 1)];
  const seen = new Set([pickText(shown)]);
  return [...(lead ? [lead] : []), ...all].filter((p) => !seen.has(pickText(p)) && !!seen.add(pickText(p))).slice(0, most);
}

/** An upgrade was asked for whose plan can't be had (any more), for a server that has another one. */
export const upGone = (asked: Pick | null, c: Choices): boolean => asked?.kind === 'up' && c.upSub === asked.sub && c.ups.length > 0 && !c.ups.includes(asked.plan);

/** The pick the address names while it can still be had, else the lead. */
export function shownOf(need: Need, asked: Pick | null, c: Choices): Pick | null {
  const there = !!asked && (asked.kind === 'plan' ? need !== 'vm' && c.plans.includes(asked.plan)
    : asked.kind === 'up' ? c.upSub === asked.sub && c.ups.includes(asked.plan)
      : c.machines.some((l) => l.id === asked.id && l.terms.length > 0));
  if (there) return asked;
  // A larger plan that left the catalogue: the same server's next one.
  return (upGone(asked, c) ? upOf(c, 0) : null) ?? leadOf(need, c);
}

/** Something else stands where the pick should: the window has to say so, for it has another price. */
export const replaced = (asked: Pick | null, shown: Pick | null): boolean => !!asked && !!shown && pickText(asked) !== pickText(shown);

/** The list the pick would be in when it isn't there: it may only be unread. null: the pick is there, or none was made. */
export const missingIn = (asked: Pick | null, shown: Pick | null): 'plans' | 'servers' | 'machines' | null =>
  !asked || (shown && !replaced(asked, shown)) ? null : asked.kind === 'plan' ? 'plans' : asked.kind === 'up' ? 'servers' : 'machines';

export type MachineSort = 'price' | 'ram' | 'cores' | 'delivery';

const from = (l: Listing): number => Math.min(...l.terms.map((x) => x.totalCents), Number.MAX_SAFE_INTEGER);

/** The machines the choices leave, in order; one that is not for sale stands last. The search is the list's (Machines.tsx). */
export function machinesShown(all: readonly Listing[], o: { country: string; now: boolean; sort: MachineSort }): Listing[] {
  const by: Record<MachineSort, (l: Listing) => number> = {
    price: from,
    ram: (l) => -(l.ramGb ?? 0),
    cores: (l) => -(l.cores ?? 0),
    delivery: (l) => (l.kind === 'stock' ? 0 : (l.deliveryHours ?? Number.MAX_SAFE_INTEGER)),
  };
  return all
    .filter((l) => (!o.country || l.country === o.country) && (!o.now || (l.kind === 'stock' && l.terms.length > 0)))
    .sort((a, b) => Number(!a.terms.length) - Number(!b.terms.length) || by[o.sort](a) - by[o.sort](b) || from(a) - from(b));
}
