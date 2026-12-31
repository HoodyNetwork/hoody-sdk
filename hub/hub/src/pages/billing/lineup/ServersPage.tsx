// The page Plans on the web: the website's pricing page in the Hub. What one has, in one line, then Plus, Pro and Bare metal with
// all they can do, then every machine for rent. Nothing is asked and nothing is put forward; "Ask what fits me" hands the facts to the person's agent.
import { Band, Button, EmptyState, ErrorState, Link, Skeleton, TextButton, lazyPanel, useContainerNarrow, useLiveLocation, useLocationHash, usePageLink, useSearchParam, useShellData, useStrings, useWindow } from '@kit';
import { askOn, focusAskDock, openAskDock } from '@kit/ask';
import { Area } from '@kit/look';
import { PLANS_PATH } from '@kit/plansAddress';
import { capture, useCan, useCore, type Ctx, type HubError } from '@core';
import { type ComponentType, Suspense, lazy, useEffect, useRef, useState } from 'react';
import { loadServerRequest } from '../../support/links';
import { links } from '../links';
import { refusedHere } from '../logic';
import { say, type T } from '../parts/Bits';
import { CodeField } from '../parts/CodeField';
import { useHave } from '../parts/have/Have';
import { Mine, hasNone } from '../parts/have/Mine';
import { OpenNotice } from '../parts/OpenNotice';
import { OrdersWindow } from '../parts/orders/OrdersWindow';
import { ordersHref, useOrders } from '../parts/orders/orders.data';
import { BareFactsRead, useBareFactsCell, useReadBareFacts } from '../parts/PlansExtras';
import { Included, Policies } from '../parts/included/Included';
import { Cards } from './Cards';
import { EndedServer } from '../free/EndedServer';
import { FreeCard } from '../free/FreeCard';
import { useFreePart } from '../free/part';
import { FreeMachine } from '../free/FreeArt';
import { PlanFacts } from '../free/PlanFacts';
import freeStrings from '../free/strings.en.json';
import f from '../free/free.module.css';
import { Machine } from './Machine';
import { CannotBuy } from './MayBuy';
import { Opened } from './Opened';
import { PlansFoot } from './PlansFoot';
import { RentList } from './RentList';
import { Safety } from './Safety';
import { TermSwitch } from './TermSwitch';
import { useOffers } from './offers.data';
import { cheapest } from './offers.pure';
import { useSuspension, type SuspensionProps } from './suspended';
import { useAtPlan } from './useAtPlan';
import { question } from './words';
import strings from './strings.en.json';
import s from './lineup.module.css';

const ServerRequest = lazyPanel(loadServerRequest, 'ServerRequest');
// They stand under the first screen, so they come after it is drawn. Without their file the page stands without them.
const WithoutServer = lazy(() => import('../free/WithoutServer').then((m) => ({ default: m.WithoutServer })).catch(() => ({ default: () => null })));
const WhatYouCanDo = lazy(() => import('../free/WhatYouCanDo').then((m) => ({ default: m.WhatYouCanDo })).catch(() => ({ default: () => null })));
const Answers = lazy<ComponentType<{ t: T }>>(() => import('../answers/Answers').then((m) => ({ default: m.Answers })).catch(() => ({ default: () => null })));

/** Whose request the address holds open. Another account mounts the page anew while the address still says so: it outlives that. */
let asker: Ctx | null = null;

export function ServersPage({ t, banned, want = null, titleRef, ...suspension }: { t: T; banned: boolean; /** ?plan= of a link: that plan is marked. */ want?: string | null; titleRef?: (el: HTMLElement | null) => void } & SuspensionProps) {
  const w = useStrings(strings);
  const location = useLiveLocation();
  const { plans, list, cards, shared, machines, months } = useOffers();
  useAtPlan(cards);
  const owned = useHave();
  const orders = useOrders();
  useSuspension(list, orders.read, suspension);
  const cell = useBareFactsCell();
  const bare = useReadBareFacts(cell);

  const here = (): string => PLANS_PATH + location().searchStr;

  // ── The question to the agent: only with a computer, where the agent runs ──
  const core = useCore();
  const askAgent = askOn() && !!core.target && !core.loggingOut;
  const fits = () => {
    const have = owned.machines.map(({ row: r, used, max }) => [
      r.host, r.kind === 'plan' ? r.title : w(r.kind === 'free' ? 'have.free' : r.kind === 'metal' ? 'have.whole' : 'have.server'), say(t, r.chip), r.dates ? say(t, r.dates) : '',
      typeof max === 'number' ? used === undefined ? w('have.upTo', { max }) : w('have.used', { used, max }) : used === undefined ? '' : w('computers', { count: used }),
    ].filter((x, i, all) => x && all.indexOf(x) === i).join(', '));
    openAskDock({ text: question(w, [...shared, ...machines], have), source: w('ask.source') });
    focusAskDock();
  };

  // ── Another machine, asked for in Support ──
  const member = useCan('account');
  const support = usePageLink('support');
  const [asking, ask] = useWindow('server-request');
  const mayAsk = !!support && member && !!core.account && !core.loggingOut && !core.identity?.banned && !banned;
  // The request names the country one was looking at when it was opened; a filter changed later does not change it.
  const [country] = useSearchParam('country');
  const looking = useRef('');
  looking.current = country ?? '';
  const [request, setRequest] = useState<{ ctx: Ctx; country: string } | null>(null);
  // It belongs to the account it was opened under: with another one, or none that may ask, it closes and the address follows.
  const mineStill = mayAsk && !!request && request.ctx.account === core.account && request.ctx.gen === core.gen;
  const { account, gen } = core;
  useEffect(() => {
    const begin = () => { const ctx = capture(); asker = ctx; setRequest({ ctx, country: looking.current }); };
    if (!asking) { asker = null; setRequest(null); }
    else if (request ? !mineStill : !!asker && (asker.account !== account || asker.gen !== gen)) ask(false);
    else if (!request && mayAsk) begin();
  }, [asking, mayAsk, request, mineStill, account, gen, ask]);
  // A press starts anew, also while the address is still closing the request of the account before.
  const askNow = () => { const ctx = capture(); asker = ctx; setRequest({ ctx, country: looking.current }); ask(true); };
  // Leaving by a link closes it too, and then the address is already another page's.
  const closeRequest = () => { asker = null; if (new URLSearchParams(location().searchStr).get('win') === 'server-request') ask(false); };

  const waiting = plans.isPending || list.isPending;
  const failed = plans.isError && !!list.error;
  const again = () => { void plans.refetch(); void list.refetch(); };
  // Everything that failed is closed to this sign-in: said, with nothing to try again.
  const lacking = [plans.error, list.error, list.railError].filter(Boolean);
  const closed = lacking.length > 0 && lacking.every(refusedHere);
  const soldOut = !waiting && shared.length > 0 && !list.error && !list.data?.failed.length && !machines.some((o) => o.onSale);
  const none = !waiting && !failed && !shared.length && !machines.some((o) => o.onSale);
  // The list of machines ends with "Share your specs"; without a list it stands up here. Never both.
  const askHere = mayAsk && !machines.length;
  // "See 3 machines" on another page (Brief.tsx) leads to the machines, once they are read.
  const toMachines = useLocationHash() === 'machines' && !waiting && machines.length > 0;
  useEffect(() => { if (toMachines) document.getElementById('machines')?.scrollIntoView({ block: 'start' }); }, [toMachines]);
  // One's own servers stand on top; without any, buying does, and only an order of the past still has its place below.
  // Orders that could not be read are said, except where this sign-in may not read them at all.
  const lost = orders.read.error as Partial<HubError> | null;
  const retry = lost && !banned && lost.kind !== 'forbidden' && !refusedHere(lost) ? () => void orders.read.refetch() : undefined;
  const ordered = { coming: orders.pending, any: orders.all.length > 0 || !!retry, href: (id?: string) => ordersHref(here(), id), retry };
  // While that is read, somebody without a computer is taken for new, so that nothing comes and goes over the plans.
  const noComputer = useShellData().computers.length === 0;
  // Not once a server of theirs is known: their line stands then through every later read. Coming and going with it, it would start the
  // failed read again each time it comes, without end.
  const buysFirst = hasNone(owned, ordered) || (owned.pending && noComputer && !ordered.any && !owned.machines.length);
  const mine = <Mine have={owned} banned={banned} from={here()} orders={ordered} />;
  // Free: over the plans for who has none yet; who has it reads in one line that it stays. It is never one of the columns (owner, 2026-12-31).
  const free = useFreePart(banned);
  const free$ = useStrings(freeStrings);
  // Its place is kept while it is read, for who has no computer; for anyone else it comes when it is known.
  const reading = free.view === 'reading' && buysFirst;
  // Free stands over the plans as an offer of its own: these are then the paid ones.
  const beside = reading || (free.view !== null && !['have', 'reading', 'unread'].includes(free.view));
  const lineUnder = free.view === 'list' || free.view === 'ready' || reading;
  // The Free card without its small line: the plans keep the room of that line.
  const apart = !lineUnder && beside && free.view !== 'not';
  const newHere = buysFirst && !banned && free.view !== null && free.view !== 'have' && free.view !== 'reading';
  // The two facts head the plans. Where those start below the first screen (a phone, or one's own servers over them), they head the page.
  const factsFirst = useContainerNarrow(745) || !buysFirst;
  const facts = <PlanFacts server={owned.machines.length > 0} inside={!factsFirst} />;
  return (
    <>
      <BareFactsRead cell={cell} />
      {factsFirst && facts}
      {noComputer && !banned && <EndedServer />}
      {!banned && <OpenNotice t={t} />}
      {!buysFirst && mine}
      <OrdersWindow orders={orders} />
      {/* A suspended account's refused read stands in the page's own band already. */}
      {!waiting && !failed && !banned && (plans.isError || !!list.error || !!list.data?.failed.length) && (
        <Band tone="warn" error={plans.error ?? list.error ?? list.railError} actions={closed ? undefined : <TextButton onPress={again}>{w('have.again')}</TextButton>}>
          {w(plans.isError ? 'part.plans' : machines.length ? 'part.machines' : 'part.machines.all')}
        </Band>
      )}
      <div className={f.choice}>
      {(free.view !== 'reading' || reading) && <FreeCard free={free} />}
      {lineUnder && <p className={f.under}>{free.view === 'list' ? free$('list.rent') : free.view === 'ready' ? free$('ready.rent') : '\u00a0'}</p>}
      <div ref={titleRef} tabIndex={-1} className={s.anchor} data-apart={apart ? '' : undefined}>
        <Area sign="server" id="plans" title={beside ? free$('paid') : w('cards')} tools={waiting || failed || none ? undefined : <TermSwitch plans={cards} months={months} />} action={askAgent && !waiting && !failed && !none ? <Button variant="secondary" size="sm" onPress={fits}>{w('ask')}</Button> : undefined}
          foot={waiting || failed || none ? undefined : <>{soldOut && <span className={s.quiet}>{w('sold')} {askHere && <TextButton onPress={askNow}>{w('none.ask')}</TextButton>}</span>}<PlansFoot vat={w('vat')} /></>}>
          {!factsFirst && facts}
          {free.view === 'have' && <div className={f.keeps}><FreeMachine /><p>{free$('have.stays')} <Link variant="nav" href={links.freeDetails(null, null, null)}>{free$('have.about')}</Link></p></div>}
          {waiting ? <div aria-busy="true" aria-label={w('loading')}><Skeleton variant="detail" rows={9} /></div>
            : failed ? <ErrorState size="sm" title={w('error')} error={lacking.find((e) => !refusedHere(e)) ?? plans.error} {...(closed ? {} : { onRetry: again })} />
              : none ? <EmptyState size="sm" icon="market" title={w('none')} body={w('none.why')} action={askHere ? <TextButton onPress={askNow}>{w('none.ask')}</TextButton> : undefined} />
                : <>{!banned && <div className={s.cannot}><CannotBuy /></div>}<Cards w={w} plans={shared} machines={machines} banned={banned} from={here()} months={months} want={want} /></>}
        </Area>
      </div>
      {newHere && <Suspense fallback={null}><WithoutServer /><WhatYouCanDo /></Suspense>}
      </div>
      {!waiting && machines.length > 0 && (
        <RentList w={w} offers={machines} banned={banned} from={here()} onAsk={mayAsk ? askNow : null} months={months}
          plan={shared.find((o) => o.plan?.mult && o.plan.mult === Math.max(...shared.map((x) => x.plan?.mult ?? 0))) ?? null}
          detail={(o) => (o.listing ? <Opened key={`${o.key}:${o.firstDays}`} listing={o.listing} days={o.firstDays} banned={banned} from={here()} /> : null)} />
      )}
      {buysFirst && ordered.any && mine}
      <Included plans={cards} bare={bare} draw={(kind) => <Machine kind={kind} />}
        prices={months === null ? undefined : { ...Object.fromEntries(shared.map((o) => [o.plan!.id, o.monthCents])), bare: cheapest(machines)?.monthCents ?? null }}><Safety /></Included>
      {!banned && cards.some((c) => c.sale !== undefined) && <CodeField t={t} onUsable={() => void plans.refetch()} />}
      <Suspense fallback={null}><Answers t={t} /></Suspense>
      <Policies t={t} />
      {asking && mineStill && <ServerRequest ctx={request.ctx} country={request.country} onClose={closeRequest} />}
    </>
  );
}
