// Onboarding: a new account's setup page ("Getting started"). The kit LoadScreen's tour variant draws it;
// this view only says what the reads proved (logic.ts stageOf / stepsOf) and offers the way out. It never traps: Skip
// is always there, and when the computer runs the one accent button opens it. Setup sends nothing; a state that needs
// the person hands over to Home, which holds the action. The optional questions are the only writes (ask.ts).
import { proxyDomain, useCan } from '@core';
import { Band, CanvasPage, CHAT_SLOTS, ChatNames, LinkButton, LoadScreen, TextButton, usePageLink, useStrings, type IconName, type LoadStage, type LoadTopic, type PageLink, type TourAction, type TourChip, type TourTile } from '@kit';
import { useEffect, useMemo, useState } from 'react';
import { useAsking } from './ask';
import { useAskBlock } from './askCard';
import { links as bots } from '../bots/links';
import { links as computers } from '../computers/links';
import { links as guide } from '../guide/links';
import { links as home } from '../home/links';
import { links as keys } from '../keys/links';
import { links as programs } from '../programs/links';
import { links as support } from '../support/links';
import { useOnboarding } from './data';
import { CARDS, FIRST_GOAL_NEXT, FIRST_GOAL_TOPICS, hazardOf, nextActions, playOf, pollDelay, programsExampleHost, promoted, shownSteps, stageOf, waitNote, type CardId, type NextId, type Stage } from './logic';
import strings from './strings.en.json';

type Key = keyof typeof strings;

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

/** The two chips of each topic's picture: what the idea plugs into the computer. */
const CARD_CHIPS = {
  computers: [{ label: 'tour.terminal', icon: 'terminal' }, { label: 'tour.desktop', icon: 'display' }],
  programs: [{ label: 'tour.webApp', icon: 'hoody-services' }, { label: 'tour.webLink', icon: 'link' }],
  files: [{ label: 'tour.upload', icon: 'upload' }, { label: 'tour.download', icon: 'download' }],
  agent: [{ label: 'card.agent', icon: 'hoody-ai-agent' }, { label: 'card.files', icon: 'files' }],
  bots: [{ label: 'card.bots', icon: 'bot' }, { label: 'tour.telegram', icon: 'telegram' }],
  scripts: [{ label: 'tour.script', icon: 'terminal' }, { label: 'tour.schedule', icon: 'schedules' }],
  realms: [{ label: 'tour.realm', icon: 'realm' }, { label: 'tour.project', icon: 'files' }],
  keys: [{ label: 'tour.apiKey', icon: 'key' }, { label: 'tour.permissions', icon: 'lock' }],
} as const satisfies Record<CardId, readonly { label: Key; icon: IconName }[]>;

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

  const steps = shownSteps(stage, polls);
  const stages: LoadStage[] = steps.map((x) => ({ id: x.id, state: x.state, label: t(`step.${x.id}`) }));
  const hazard = hazardOf(stage);

  // The optional questions, in the card: before the buttons while setup runs, after them otherwise; folded at Ready.
  const asking = useAsking(stage.kind === 'ready');
  const firstGoal = asking.saved.get('first_goal');
  const picks = useMemo(() => (firstGoal?.state === 'answered' ? firstGoal.options : []), [firstGoal]);
  const order = useMemo(() => promoted<CardId>(CARDS, picks, FIRST_GOAL_TOPICS), [picks]);

  const exampleHost = programsExampleHost(proxyDomain());
  const topics = useMemo<LoadTopic[]>(
    () =>
      CARDS.map((id) => ({
        id,
        icon: CARD_ICON[id],
        title: t(`card.${id}`),
        body: id === 'bots' ? <ChatNames text={t('card.bots.body', CHAT_SLOTS)} /> : t(`card.${id}.body`),
        chips: CARD_CHIPS[id].map(
          (c, i): TourChip => ({
            // The chat-app chip's ChatNames draws its own mark: no second icon beside it.
            ...(c.label === 'tour.telegram' ? {} : { icon: c.icon }),
            label: c.label === 'tour.telegram' ? <ChatNames text={t('tour.telegram', CHAT_SLOTS)} /> : t(c.label),
            ...(id === 'programs' && i === 1 && exampleHost ? { detail: exampleHost } : {}),
          }),
        ),
      })),
    [t, exampleHost],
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
  const ask = useAskBlock(asking, { accent: !((settled || stage.kind === 'failed') && computersLink) });

  const note = waitNote(stage, polls);
  const helpHref = to(supportLink, support.list);
  const again = () => {
    setPolls(0);
    reread();
  };
  const notice =
    stage.kind === 'unread' ? (
      // No sentence of its own: the band says what the rejection was (the kit's mapped sentence) and holds its details.
      <Band tone="warn" error={error} actions={<TextButton onPress={reread}>{t('note.retry')}</TextButton>} />
    ) : stale ? (
      // A read again failed over a kept answer: say so, and offer a read-only Check again.
      <Band tone="warn" error={staleError} actions={<TextButton onPress={again}>{t('note.again')}</TextButton>}>
        {t('note.stale')}
      </Band>
    ) : undefined;
  // A long wait is said in the status line itself (one line says where setup is), with Get help and, once the page
  // stopped reading, Check again under it.
  const waitShown = note !== null && !stale && stage.kind !== 'unread';
  const statusActions =
    waitShown ? (
      <>
        {note === 'paused' ? <TextButton onPress={again}>{t('note.again')}</TextButton> : null}
        {helpHref !== null ? (
          <LinkButton variant="ghost" size="sm" iconEnd="chevron-right" href={helpHref}>
            {t('note.help')}
          </LinkButton>
        ) : null}
      </>
    ) : undefined;

  // The picture's computer: the row the reads proved, the step it is at, and Open once it runs.
  const row = 'computer' in stage ? stage.computer : undefined;
  const active = steps.find((x) => x.state === 'now' || x.state === 'stuck');
  const computerHref = to(computersLink, row ? computers.item(row.handle) : computers.list);
  const tile: TourTile = {
    ...(row ? { name: row.name, ...(row.place ? { place: row.place } : {}) } : {}),
    ...(settled
      ? { status: { label: t('tour.running'), tone: 'complete' as const } }
      : active
        ? { status: { label: t(`step.${active.id}`), tone: active.id === hazard ? ('hazard' as const) : active.state === 'stuck' ? ('attention' as const) : ('running' as const) } }
        : {}),
    ...(settled && computerHref !== null ? { open: <LinkButton variant="secondary" size="sm" href={computerHref}>{t('action.open')}</LinkButton> } : {}),
  };

  return (
    <CanvasPage title={t('title')}>
      <LoadScreen
        title={t('started')}
        intro={name ? t('head.named', { name }) : t('head')}
        status={waitShown ? t(`note.${note}`) : statusOf(stage, t)}
        stages={stages}
        stagesLabel={t('steps.label')}
        waiting={stage.kind === 'loading'}
        itemsLabel={t('cards.label')}
        notice={notice}
        ask={ask.ask}
        actions={<Actions stage={stage} computersHref={to(computersLink, stage.kind === 'ready' || stage.kind === 'stopped' || stage.kind === 'failed' || stage.kind === 'unknown' ? computers.item(stage.computer.handle) : computers.list)} homeHref={to(homeLink, home.home)} guideHref={settled ? null : to(guideLink, guide.guide)} />}
        tour={{
          hero: t('intro.promise'),
          play: playOf(stage),
          ...(hazard ? { hazardStepId: hazard } : {}),
          topics,
          playOrder: order,
          playKey: picks.join('|'),
          tile,
          ...(nextItems.length > 0 ? { next: { title: t('next.title'), label: t('next.label'), actions: nextItems } } : {}),
          statusActions,
          askFirst: stage.kind === 'looking' || stage.kind === 'making' || stage.kind === 'loading',
          ...(ask.answers ? { answers: ask.answers } : {}),
          playLabel: t('tour.play'),
          pauseLabel: t('tour.pause'),
        }}
      />
    </CanvasPage>
  );
}

function statusOf(stage: Stage, t: ReturnType<typeof useStrings<typeof strings>>): string {
  switch (stage.kind) {
    case 'making':
    case 'ready':
    case 'stopped':
    case 'failed':
    case 'unknown':
      return t(`now.${stage.kind}`, { name: stage.computer.name });
    case 'blocked':
      return t(`now.blocked.${stage.why}`);
    default:
      return t(`now.${stage.kind}`);
  }
}

/** The way out. One accent at most: Open, once the computer runs, or Computers when it did not start. A state Home must settle makes Home the main button. */
function Actions({ stage, computersHref, homeHref, guideHref }: { stage: Stage; computersHref: string | null; homeHref: string | null; guideHref: string | null }) {
  const t = useStrings(strings);
  const settled = stage.kind === 'ready';
  const toHome = stage.kind === 'blocked' || stage.kind === 'shared';
  const toComputers = stage.kind === 'stopped' || stage.kind === 'failed' || stage.kind === 'unknown' || stage.kind === 'elsewhere' || stage.kind === 'reserved';
  return (
    <>
      {settled && computersHref !== null ? (
        <LinkButton variant="primary" href={computersHref}>
          {t('action.open')}
        </LinkButton>
      ) : null}
      {toComputers && computersHref !== null ? (
        <LinkButton variant={stage.kind === 'failed' ? 'primary' : 'secondary'} href={computersHref}>
          {t('action.computers')}
        </LinkButton>
      ) : null}
      {homeHref !== null ? (
        <LinkButton variant="secondary" href={homeHref}>
          {settled || toHome || toComputers ? t('action.home') : t('action.skip')}
        </LinkButton>
      ) : null}
      {guideHref !== null ? (
        <LinkButton variant="ghost" iconEnd="chevron-right" href={guideHref}>
          {t('action.guide')}
        </LinkButton>
      ) : null}
    </>
  );
}
