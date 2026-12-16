// Onboarding: a new account's setup page ("Getting started"). Home shares the arrival card.
// this view only says what the reads proved (logic.ts stageOf / stepsOf) and offers the way out. It never traps: Skip
// is always there, and when the computer runs the one accent button opens it. Setup sends nothing; a state that needs
// the person hands over to Home, which holds the action. The optional questions are the only writes (ask.ts). While the
// person waits in line for a free server, a choice under the large line offers a paid server now (Skip the queue): it
// swaps the topics for the paid plans (planChooser.tsx), and each plan's Choose opens Billing's own checkout.
import { isFramed, proxyDomain, useCan } from '@core';
import { Band, Button, CanvasPage, CHAT_SLOTS, ChatNames, CopyButton, CountryFlag, ErrorDetails, Heading, InfoTip, Link, LinkButton, Row, RowNote, Stack, errorSentence, formatDateTime, SegmentedControl, TextButton, useContainerNarrow, useErrorInfo, usePageLink, useStrings, type IconName, type ActionCard, type LoadTourProps, type PageLink, type TourAction } from '@kit';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Arrival, WaitDetails, sceneFor } from './arrival';
import { Opportunities } from './options';
import { Questions, Tour } from './Learning';
import s from './arrival.module.css';
import { useAsking } from './ask';
import { useAskBlock } from './askCard';
import { links as billing } from '../billing/links';
import { links as bots } from '../bots/links';
import { links as computers } from '../computers/links';
import { links as guide } from '../guide/links';
import { links as home } from '../home/links';
import { links as keys } from '../keys/links';
import { links as programs } from '../programs/links';
import { links as support } from '../support/links';
import { useOnboarding, usePlans } from './data';
import { links as own } from './links';
import { CARDS, FIRST_GOAL_NEXT, FIRST_GOAL_TOPICS, headlineOf, lowestMonthly, nextActions, planOffers, pollDelay, priceText, programsExampleHost, promoted, sellsYearly, skipShown, stageOf, waitNote, yearlyFreeMonths, type CardId, type NextId, type Stage } from './logic';
import { PlanChooser } from './planChooser';
import strings from './strings.en.json';

const CARD_ICON: Readonly<Record<CardId, IconName>> = {
  computers: 'computer',
  programs: 'hoody-services',
  files: 'files',
  agent: 'sparkle',
  bots: 'bot',
  scripts: 'scripts',
  realms: 'realm',
  keys: 'key',
};

const NEXT_ICON: Readonly<Record<NextId, IconName>> = {
  program: 'programs',
  bot: 'bot',
  chat: 'telegram',
  terminal: 'terminal',
  key: 'key',
  guide: 'guide',
};

export default function OnboardingPage() {
  const t = useStrings(strings);
  const { reads, name, error, stale, staleError, reread } = useOnboarding();
  const stage = stageOf(reads);
  const [polls, setPolls] = useState(0);
  // The count is of reads that changed nothing: a stage that moved starts its own wait (5 s reads again, no "slow" note).
  const moved = stage.kind === 'making' ? `making.${stage.computer.work ?? 'start'}.${stage.computer.id}` : stage.kind;
  const [counted, setCounted] = useState(moved);
  if (counted !== moved) {
    setCounted(moved);
    setPolls(0);
  }

  // While a later read can still move the stage, read again: every 5 s at first, then every 30 s, then not at all.
  const delay = pollDelay(stage, polls);
  useEffect(() => {
    if (delay === null) return;
    const timer = setTimeout(() => {
      setPolls((n) => n + 1);
      reread();
    }, delay);
    return () => clearTimeout(timer);
  }, [delay, polls, reread]);

  const computersLink = usePageLink('computers');
  const homeLink = usePageLink('home');
  const guideLink = usePageLink('guide');
  const supportLink = usePageLink('support');
  // A page this load does not serve gets no button.
  const to = (link: PageLink | null, hubPath: string): string | null => (link ? hubPath : null);

  // The optional questions follow the tour. Saved goals order its topics and the first tasks.
  const asking = useAsking(stage.kind === 'ready');
  const firstGoal = asking.saved.get('first_goal');
  const picks = useMemo(() => (firstGoal?.state === 'answered' ? firstGoal.options : []), [firstGoal]);
  const order = useMemo(() => promoted<CardId>(CARDS, picks, FIRST_GOAL_TOPICS), [picks]);

  const exampleHost = programsExampleHost(proxyDomain());
  const [topicPage, setTopicPage] = useState(0);
  const topics = useMemo<ActionCard[]>(
    () =>
      order.map((id) => ({
        id,
        icon: CARD_ICON[id],
        title: t(`card.${id}`),
        body: id === 'bots'
          ? <ChatNames text={t('card.bots.body', CHAT_SLOTS)} />
          : id === 'programs' && exampleHost
            ? t('card.programs.bodyExample', { host: exampleHost })
            : t(`card.${id}.body`),
      })),
    [t, exampleHost, order],
  );

  // What next: only once the computer runs, each a link into the page that holds it. The tour itself sends nothing.
  const links: Readonly<Record<string, PageLink | null>> = { computers: computersLink, guide: guideLink, bots: usePageLink('bots'), programs: usePageLink('programs'), keys: usePageLink('keys') };
  const account = useCan('account');
  const nextIds = promoted<NextId>(nextActions({ stage, served: (p) => !!links[p], account }), picks, FIRST_GOAL_NEXT);
  const nextHref: Readonly<Record<NextId, string>> = {
    program: programs.list,
    bot: bots.newBot(),
    chat: bots.list,
    terminal: stage.kind === 'ready' ? computers.item(stage.computer.handle) : computers.list,
    key: keys.create,
    guide: guide.guide,
  };
  const nextItems: TourAction[] = nextIds.map((id) => ({
    id,
    icon: NEXT_ICON[id],
    label: t(`next.${id}`),
    href: nextHref[id],
    ...(id === 'chat' ? { description: <ChatNames text={t('tour.telegram', CHAT_SLOTS)} /> } : {}),
  }));

  const settled = stage.kind === 'ready';
  // Skip the queue: only while the person waits in line for a free server and may buy on Billing from here (the page is
  // served, the purchase permission held, the page not framed: as Home's waiting panel).
  const headline = headlineOf(stage, (p) => !!(p === 'home' ? homeLink : computersLink));
  const billingLink = usePageLink('billing');
  const mayBuy = useCan('financial.subscriptions.purchase') && !isFramed();
  const skip = !stale && skipShown(headline, !!billingLink && mayBuy);
  const { choice, panel } = useSkipTour(skip, billingLink);
  const blocked = stage.kind === 'blocked' ? stage.why : undefined;
  const setup = reads.setup;
  const claim = blocked === 'unclaimed' && setup?.kind === 'held' && setup.claim;
  const invite = blocked === 'invite' || blocked === 'reviewDenied';
  const check = blocked === 'checkRequired' || blocked === 'checkPhone' || blocked === 'checkAhead';
  const actionOnHome = !!homeLink && !stale && (check || invite || claim);
  const toComputer = settled || stage.kind === 'failed' || stage.kind === 'stopped' || stage.kind === 'unknown' || stage.kind === 'reserved' || stage.kind === 'elsewhere';
  const ask = useAskBlock(asking, { accent: !actionOnHome && !(toComputer && computersLink) && !panel && stage.kind !== 'unread' });
  const note = waitNote(stage, polls);
  const helpHref = to(supportLink, support.list);
  const guideHref = to(guideLink, guide.guide);
  const narrow = useContainerNarrow(600);
  const errorInfo = useErrorInfo(error);
  const again = () => {
    setPolls(0);
    reread();
  };
  const notice = stale ? (
    // A read again failed over a kept answer: say so, and offer a read-only Check again.
    <Band tone="warn" error={staleError} actions={<TextButton onPress={again}>{t('note.again')}</TextButton>}>
      {t('note.stale')}
    </Band>
  ) : undefined;
  // Once automatic updates stop, a manual check can resume them.
  const waitShown = note !== null && !stale && stage.kind !== 'unread';
  const statusActions =
    waitShown ? (
      <>
        {note === 'paused' ? <TextButton onPress={again}>{t('note.again')}</TextButton> : null}
        {helpHref !== null ? (
          <Link variant="nav" iconEnd="chevron-right" href={helpHref}>
            {t('note.help')}
          </Link>
        ) : null}
      </>
    ) : undefined;

  const row = 'computer' in stage ? stage.computer : undefined;
  const place = row?.place;
  const computerHref = to(computersLink, row ? computers.item(row.handle) : computers.list);
  const waiting = blocked === 'waiting' || blocked === 'checkWaiting' || blocked === 'checkPassed';
  const reason = claim ? 'heldClaim'
    : blocked === 'held' && setup?.ended ? 'heldEnded'
    : blocked === 'invite' && setup?.signupCodeFailed ? 'inviteFailed'
    : blocked;
  const longName = row && row.name.length > 28 ? row.name : undefined;
  const shownName = longName ? `${longName.slice(0, 22)}…` : row?.name ?? '';
  const hero = reason ? t(`hero.${reason}`)
    : stage.kind === 'reserved' ? t(stage.paid ? 'hero.plan' : 'hero.reserved')
    : stage.kind === 'making' ? t(stage.computer.work === 'add' ? 'hero.adding' : 'hero.making', { name: shownName })
    : 'computer' in stage ? t(`hero.${stage.kind}`, { name: shownName })
    : stage.kind === 'blocked' ? t('started') : t(`hero.${stage.kind}`);
  const description = stage.kind === 'unread'
    ? (errorInfo ? errorSentence(errorInfo) : t('now.unread'))
    : reason ? t(`now.blocked.${reason}`)
    : stage.kind === 'loading' ? null
    : statusOf(stage, t, shownName);
  const release = reason === 'held' && setup?.releaseAt ? t('wait.release', { time: formatDateTime(setup.releaseAt) }) : undefined;
  const blockedWait = waiting || reason === 'held' || reason === 'review' || reason === 'checkReview';
  const liveSetup = stage.kind === 'planSetup' || stage.kind === 'making';
  const metaParts: string[] = [];
  if (liveSetup) {
    metaParts.push(t('wait.timeShort'));
    if (!stale && !waitShown) metaParts.push(t('wait.autoShort'));
  }
  const metaText = metaParts.join(' · ');
  const checkHere = blocked === 'capacity' || blocked === 'held' || blocked === 'emailChange' || blocked === 'review';
  const homeHref = blocked === 'invite' ? `${home.setup}&open_realm=all` : blocked ? home.setup : home.home;
  const choiceRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const previouslyOpen = useRef(false);
  const open = !!panel;
  useEffect(() => {
    if (previouslyOpen.current === open) return;
    previouslyOpen.current = open;
    if (open) backRef.current?.focus();
    else choiceRef.current?.querySelector('button')?.focus();
  }, [open]);

  return (
    <CanvasPage title={t('title')}>
      <div className={s.scroll} data-tour-scroll="" data-load-screen={settled ? 'done' : stage.kind}>
        <div className={s.column}>
        <Stack gap={narrow ? 3 : 4}>
          <Row justify="between" wrap>
            <Heading>{name ? t('head.named', { name }) : t('head')}</Heading>
            {homeLink && !actionOnHome && <Link variant="nav" href={homeHref} iconEnd="arrow-right">
              {blocked || settled || toComputer || stage.kind === 'shared' ? t('action.home') : t('action.skip')}
            </Link>}
          </Row>
          {notice}
          <Arrival stage={stage} polls={polls} scene={sceneFor(stage)} title={hero} description={description}>
            {(place || longName || metaText) && (
              <Row gap={2} wrap align="center">
                {place && (
                  place.city ? (
                    <CountryFlag code={place.flag}>
                      {place.server ? (
                        <InfoTip text={t('place.server', { server: place.server })} subject={place.city}>
                          {place.city}
                        </InfoTip>
                      ) : (
                        place.city
                      )}
                    </CountryFlag>
                  ) : place.flag ? (
                    <CountryFlag code={place.flag} />
                  ) : place.server ? (
                    <RowNote>{place.server}</RowNote>
                  ) : null
                )}
                {longName && (
                  <>
                    {place && <RowNote>·</RowNote>}
                    <InfoTip text={longName} subject={shownName}>{t('hero.fullName')}</InfoTip>
                    <CopyButton text={longName} label={t('hero.copyName')} />
                  </>
                )}
                {metaText && <RowNote>{place || longName ? `· ${metaText}` : metaText}</RowNote>}
              </Row>
            )}
            {blockedWait && (
              <WaitDetails
                mail={waiting ? t(blocked === 'checkWaiting' ? 'wait.invitation' : 'wait.email') : undefined}
                time={release ?? t('wait.time')}
              />
            )}
            {blocked === 'reviewDenied' && setup?.deniedReason ? (
              <RowNote>{t('wait.reason', { reason: setup.deniedReason })}</RowNote>
            ) : blocked === 'checkRefused' && setup?.refusedMessage ? (
              <RowNote>{setup.refusedMessage}</RowNote>
            ) : waitShown ? (
              <RowNote>{t(`note.${note}`)}</RowNote>
            ) : null}
            <Row wrap gap={3} align="center">
              {stage.kind === 'unread' && <Button variant="primary" onPress={reread}>{t('note.retry')}</Button>}
              {stage.kind === 'unread' && <ErrorDetails error={error} mode="button" />}
              {actionOnHome && <LinkButton variant="primary" iconEnd="arrow-right" href={homeHref}>
                {t(check ? 'go.check' : invite ? 'go.code' : 'go.claim')}
              </LinkButton>}
              {toComputer && computerHref && <LinkButton variant="primary" icon="computer" href={computerHref}>
                {settled ? t('action.open') : t('action.computers')}
              </LinkButton>}
              {checkHere && !stale && <Button variant={blocked === 'capacity' && !ask.ask ? 'primary' : 'secondary'} onPress={again}>{t('go.recheck')}</Button>}
              {(blocked === 'review' || blocked === 'checkRefused') && helpHref && <LinkButton variant="secondary" href={helpHref}>{t('go.support')}</LinkButton>}
              {guideHref && !settled && (
                waiting && !panel && !ask.ask ? (
                  <LinkButton variant="primary" icon="guide" href={guideHref}>{t('action.guide')}</LinkButton>
                ) : (
                  <Link variant="nav" iconEnd="arrow-right" href={guideHref}>{t('action.guide')}</Link>
                )
              )}
              {choice && <div ref={choiceRef} data-tour-choice="">{choice.action}</div>}
              {statusActions}
            </Row>
          </Arrival>
          {panel ? (
            <div data-tour-panel="" role="group" aria-label={panel.label}>
              <Stack>
                <Row wrap justify="between">
                  <Button ref={backRef} literal icon="arrow-left" onPress={panel.back.onPress}>{panel.back.label}</Button>
                  {panel.end}
                </Row>
                <Heading>{panel.label}</Heading>
                {panel.children}
              </Stack>
            </div>
          ) : (
            <>
              {stage.kind !== 'loading' && stage.kind !== 'unread' && <Opportunities ready={settled} />}
              <Tour topics={topics} next={nextItems} page={topicPage} onPage={setTopicPage} />
            </>
          )}
          <Questions ask={ask.ask} answers={ask.answers} />
        </Stack>
        </div>
      </div>
    </CanvasPage>
  );
}

/** Skip the queue: the choice under the large line, and once pressed the paid plans in the topics' place (the way back
 *  and the Monthly | Yearly switch in their head row). The plans are read only while the choice shows. The line names
 *  the lowest monthly price only from a plans read that answered; without one it names no price. */
function useSkipTour(skip: boolean, billingLink: PageLink | null): Partial<Pick<LoadTourProps, 'choice' | 'panel'>> {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState<'1' | '12'>('1');
  // The wait is over (or Billing is gone): the plans close with the choice, and a later wait starts on the topics.
  if (!skip && open) setOpen(false);
  const plans = usePlans(skip);
  const read = useMemo(() => (plans.data ? planOffers(plans.data) : undefined), [plans.data]);
  if (!skip || !billingLink) return {};
  // A read that failed counts as failed, also over plans an earlier read gave: no price in the line, no old prices or
  // term switch to buy with in the chooser.
  const offers = plans.isError ? undefined : read;
  const lowest = offers ? lowestMonthly(offers) : null;
  const yearly = !!offers && sellsYearly(offers);
  const shownTerm = yearly && term === '12' ? 12 : 1;
  const free = offers ? yearlyFreeMonths(offers) : null;
  if (!open)
    return {
      choice: {
        title: t('skip.title'),
        body: lowest !== null ? t('skip.body', { price: priceText(lowest) }) : t('skip.bodyNoPrice'),
        action: (
          <Button variant="secondary" iconEnd="arrow-right" literal onPress={() => setOpen(true)}>
            {lowest !== null ? t('skip.actionFrom', { price: priceText(lowest) }) : t('skip.action')}
          </Button>
        ),
      },
    };
  return {
    panel: {
      label: t('plans.label'),
      back: { label: t('plans.back'), onPress: () => setOpen(false) },
      // Monthly | Yearly only when some plan really sells a yearly term.
      ...(yearly
        ? {
            end: (
              <SegmentedControl<'1' | '12'>
                label={t('plans.term')}
                variant="pricing"
                fit="content"
                items={[
                  { id: '1', label: t('plans.monthly') },
                  { id: '12', label: t('plans.yearly'), ...(free !== null ? { badge: t('plans.yearlyFree', { count: free }) } : {}) },
                ]}
                value={term}
                onChange={setTerm}
              />
            ),
          }
        : {}),
      children: (
        <PlanChooser
          offers={offers}
          pending={plans.isPending}
          error={plans.error}
          onRetry={() => void plans.refetch()}
          term={shownTerm}
          // Billing's checkout for exactly this version; closing it comes back here.
          checkoutHref={(plan, months) => billing.checkout('buy', { plan, exact: true, term: months, from: own.page })}
          compareHref={billing.plans}
        />
      ),
    },
  };
}

function statusOf(stage: Stage, t: ReturnType<typeof useStrings<typeof strings>>, shownName: string): string {
  switch (stage.kind) {
    case 'making':
    case 'ready':
    case 'stopped':
    case 'failed':
    case 'unknown':
      return t(`now.${stage.kind}`, { name: shownName });
    case 'blocked':
      return t(`now.blocked.${stage.why}`);
    // A paid plan's server: never the free server's words.
    case 'reserved':
      return t(stage.paid ? 'now.plan' : 'now.reserved');
    default:
      return t(`now.${stage.kind}`);
  }
}
