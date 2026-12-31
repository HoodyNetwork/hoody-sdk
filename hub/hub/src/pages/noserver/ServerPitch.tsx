// A page of an account with no server, the same part on every page: what the page does, shown with a real piece of it (marked as an
// example, nothing in it can be pressed), one sentence, the plan figures that matter on this page, and one way on: See plans. Under
// it what works without a server. The figures come from the plans the API sells now; with none read, none are said.
// Where the free server waits for the person (a claim, the short check: steps `claim` and `home`), that comes first and See plans second.
// Shown only to an account with no server. A server that is there or on its way, a read that failed and the terminal keep `before`,
// the page's own state.
import { hostEnv, useSetupState } from '@core';
import { FreePlanAvailability, LinkButton, Skeleton, Tag, noServerYet, serverStep, usePageLink, useServerStep, useShellData, useStrings, type ServerStep } from '@kit';
import { Surface, ThingTiles, type ThingTile } from '@kit/look';
import { PLANS_PATH } from '@kit/plansAddress';
import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { links as billing } from '../billing/links';
import { links as domains } from '../domains/links';
import { planOffers, priceText, shownTerm, useOfferWays, usePlans } from '../onboarding/links';
import s from './ServerPitch.module.css';
import strings from './pitch.strings.en.json';

/** The steps with a quiet line about the free server: a code helps, or the account is in line. */
const FREE: readonly ServerStep[] = ['invite', 'queue', 'status'];

type Fact = 'computers' | 'disk' | 'ram';
type Now = 'ready' | 'mail' | 'domain' | 'board' | 'vault';
const SIGN = { ready: 'bot', mail: 'mail', domain: 'web', board: 'board', vault: 'lock' } as const;

export interface ServerPitchProps {
  /** What the person gets, in the page's words. */
  title: string;
  /** One sentence. */
  why: string;
  /** The plan figure that matters here; none where no figure does. */
  fact?: Fact;
  /** A real piece of the page with sample data. */
  example: ReactNode;
  /** The same piece for a wide page: a larger cut of the Hub that fills its field from edge to edge. It is a flex row's child, up to
   *  430 px high, and brings no space around itself. */
  wide?: ReactNode;
  /** More of the page that works without a server, right under the example. */
  more?: ReactNode;
  /** What works without a server on other pages, closest to what the person came for first. */
  now?: readonly Now[];
  /** The page has a main action that works without a server: See plans is then a quiet button. */
  quiet?: boolean;
  /** Given by a page that knows from its own reads that the account has no server, in every realm (the kit says so in one realm only after a
   *  read of the whole account). True: the free server can be claimed at once. */
  claimable?: boolean;
  /** The page's own state: every other step, and the terminal. */
  before: ReactNode;
}

/** The plans on sale with their price a month and the figure that matters, cheapest first; two at most, so the line stays one line. */
function useFigures(fact: Fact | undefined, show: boolean): { plan: string; price: string; n: number | undefined }[] {
  const { shared } = useOfferWays();
  const plans = usePlans(show && shared);
  return useMemo(() => (plans.isError || !plans.data ? [] : planOffers(plans.data)).flatMap((p) => {
    const n = fact && p.facts[fact];
    return p.title && (!fact || n !== undefined) ? [{ plan: p.title, price: priceText(shownTerm(p, 1).perMonth), n }] : [];
  }).slice(0, 2), [plans.data, plans.isError, fact]);
}

function useNow(ids: readonly Now[]): ThingTile[] {
  const t = useStrings(strings);
  const page = { ready: usePageLink('bots'), mail: usePageLink('mail'), domain: usePageLink('domains'), board: usePageLink('board'), vault: usePageLink('vault') };
  return ids.flatMap((id) => {
    const to = page[id];
    if (!to) return [];
    const href = id === 'ready' ? `${to.href}/ready` : id === 'domain' ? domains.find : to.href;
    return [{ id, sign: SIGN[id], name: t(`now.${id}`), words: t(`now.${id}.why`), href }];
  });
}

const NONE: readonly Now[] = [];

/** Why the account has no server, or no mode where the page keeps its own state. `ended`: its last server ended, none is left
 *  beside it to pay or renew, and none is reserved (the kit names no step for it, since Computers has a page of its own for it). `reading`: the first answer is on its way.
 *  `claimable`: see the prop. */
function useStand(claimable?: boolean): { mode?: ServerStep | 'ended' | 'reading'; all: boolean } {
  const step = useServerStep();
  const { any } = useOfferWays();
  const { realmId, computers, computersRead } = useShellData();
  const can = hostEnv().browserPage === true && any && !computersRead && !computers.length;
  const { data, isLoading, errorUpdateCount } = useSetupState({ enabled: can });
  const all = realmId === 'all';
  // Only before the very first answer. The page's own state reads again as it mounts after a failed read: waiting for that one too would
  // take the state away again, and so on without end.
  if (can && isLoading && errorUpdateCount === 0) return { mode: 'reading', all };
  if (!can || !data) return { all };
  if (claimable) return { mode: 'claim', all };
  const mode = step?.mode ?? (claimable === false ? serverStep(data) : null);
  if (mode) return noServerYet(mode) ? { mode, all } : { all };
  const ended = data.kind === 'expired' && !data.standing && !data.reserved && !data.reservedUnread && (all || data.accountComputers === false);
  return ended ? { mode: 'ended', all } : { all };
}

/** The page's ServerPitch stands in place of its own state (`shown`), or waits to know (`reading`); null: the page keeps its own state.
 *  For a page that changes more than that one place. */
export function usePitched(): 'shown' | 'reading' | null {
  const { mode } = useStand();
  return !mode ? null : mode === 'reading' ? 'reading' : 'shown';
}

/** From this width of the page on, `wide` takes the place of `example`. */
const WIDE = 1140;

/** The element is at least `px` wide. Without a size (out of view, no layout) the last answer stays; the first one is no. */
function useAtLeast(el: HTMLElement | null, px: number): boolean {
  const [yes, setYes] = useState(false);
  useLayoutEffect(() => {
    if (!el) return;
    const measure = () => { if (el.clientWidth > 0) setYes(el.clientWidth >= px); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, px]);
  return yes;
}

export function ServerPitch({ title, why, fact, example, wide, more, now = NONE, quiet = false, claimable, before }: ServerPitchProps) {
  const t = useStrings(strings);
  const { mode, all } = useStand(claimable);
  const figures = useFigures(fact, !!mode && mode !== 'reading');
  const items = useNow(now);
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const cut = useAtLeast(box, WIDE) ? wide : undefined;
  if (!mode) return <>{before}</>;
  // Neither this part nor the page's own state is right before the answer. Under a page that works already nothing is said.
  if (mode === 'reading') return quiet ? null : <Skeleton rows={4} />;
  // The check and the claim stand on top of the plans, in All realms only.
  const free = mode !== 'claim' && mode !== 'home' ? null : `${PLANS_PATH}?setup=1${all ? '' : '&open_realm=all'}`;
  return (
    <div ref={setBox} className={s.pitch} data-server-pitch={quiet ? 'quiet' : ''} data-wide={cut ? '' : undefined}>
      <Surface label={title}>
        <div className={s.body}>
          <div className={s.words}>
            <h2 className={s.title}>{title}</h2>
            <p className={s.why}>{why}</p>
            {figures.length > 0 && (
              <dl className={s.figures}>
                {figures.map((f) => (
                  <div key={f.plan}>
                    <dt>{fact ? t('price', { plan: f.plan, price: f.price }) : f.plan}</dt>
                    <dd>{fact && f.n !== undefined ? t(`fact.${fact}`, { n: f.n }) : t('month', { price: f.price })}</dd>
                  </div>
                ))}
              </dl>
            )}
            {mode === 'ended' && <p className={s.why}>{t('ended')}</p>}
            <div className={s.ways}>
              {free && <LinkButton variant={quiet ? 'secondary' : 'primary'} href={free}>{t(mode === 'claim' ? 'claim' : 'check')}</LinkButton>}
              <LinkButton variant={quiet || free ? 'secondary' : 'primary'} href={billing.view('plans')}>{t('plans')}</LinkButton>
              {mode === 'ended' ? <FreePlanAvailability compact mode="owned" /> : FREE.includes(mode) && <FreePlanAvailability compact here="offers" mode={mode} />}
            </div>
          </div>
          <div className={s.example} role="group" aria-label={t('example')}>
            <span className={s.tag}><Tag>{t('example')}</Tag></span>
            {/* To look at only: no press, no focus. */}
            <div className={s.piece} inert>{cut ?? example}</div>
          </div>
        </div>
      </Surface>
      {more}
      {items.length > 0 && (
        <section className={s.now} aria-label={t('now')}>
          <h2 className={s.nowTitle}>{t('now')}</h2>
          <ThingTiles label={t('now')} items={items} />
        </section>
      )}
    </div>
  );
}
