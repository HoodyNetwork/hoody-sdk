// The Feed's page: which of its places is shown. No Feeds here (switched off, an agent too old), no Feed yet
// (three questions, parts/Begin.tsx), a Feed not started (the start page), or the running Feed (parts/Run.tsx).
//
// The address: `feed` is the Feed shown, `sheet` the open sheet, `begin` a new Feed, `view=card` only the card. An address
// changes nothing and starts nothing: `goal`, `tone` and `bot` only fill the fields of a Feed that is not started, and
// `theme` is the look of the one card.
import { AgentSignIn, checksItself, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { agentLogin, agentSignedOut, Button, CanvasPage, ComputerRequired, ErrorState, RestartFrame, Row, Stack, followPageLink, showToast, useDrawerParam, useGo, usePageLink, useRestartGoesOn, useSearchParam, useShellData, useStrings } from '@kit';
import { Drawing, artFeed, artKey, artLostPage } from '@kit';
import { useCore, useRealms } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useBots } from './bots';
import { changes, useAccess, useAt, useChange, useFeeds, useWaitingAnswers, type At } from './data';
import { useKept } from './keep';
import { links, type FeedSheet } from './links';
import { Begin } from './parts/Begin';
import { BetaTag } from './parts/BetaTag';
import { ChangeOutcome } from './parts/ChangeOutcome';
import { Frame, Reading, Said, Stop } from './parts/Frame';
import { NeedsYou } from './parts/NeedsYou';
import { Run } from './parts/Run';
import { SettingsSheet } from './parts/SettingsSheet';
import { Start } from './parts/Start';
import { RealmTip } from './parts/Tips';
import { refusedOf } from './parse';
import { useRoom } from './room';
import { useTheme } from './useTheme';
import { TONES, type Feed, type Tone } from './types';
import strings from './strings.en.json';
import s from './feed.module.css';

/** A new core generation (another account or realm) starts the page afresh. */
export default function FeedPage() {
  const { gen } = useCore();
  return <Place key={gen} />;
}

function Place() {
  const t = useStrings(strings);
  const at = useAt();
  const { computers } = useShellData();
  // Restarted from the frame below, the computer is down for a moment: the frame stays and says how far it is.
  const restarts = useRestartGoesOn(at === 'none' ? undefined : at.target.container.id);
  const header = { title: t('title'), meta: <BetaTag /> };
  if (at === 'none') return <ComputerRequired state="none" header={header} body={t('computer.none')} />;
  const computer = computers.find((c) => c.id === at.target.container.id);
  if (computer?.running === false && !restarts) return <ComputerRequired state="stopped" header={header} name={computer.name} {...(computer.lifecycle ? { lifecycle: computer.lifecycle } : {})} />;
  return (
    <CanvasPage title={t('title')}>
      <Gate key={at.key} at={at} />
    </CanvasPage>
  );
}

/** With All realms shown these are the Feeds of Global (data.ts useAt). Whoever has realms can have Feeds in them too: one line
 *  over the page says how they show. The page measures the room that is left below it. */
function UnderAll({ children }: { children: ReactNode }) {
  const t = useStrings(strings);
  const { realm } = useCore();
  const { rows } = useRealms();
  const [view] = useSearchParam('view');
  if (realm !== 'all') return children;
  return (
    <div className={s.all}>
      {view !== 'card' && rows !== null && rows.length > 0 && <div className={`${s.workLine} ${s.small} ${s.realmLine}`} data-feed-realm=""><span>{t('realm.title')}</span><RealmTip /></div>}
      {children}
    </div>
  );
}

/** Whether this computer has Feeds, in words with a way on. */
function Gate({ at }: { at: At }) {
  const t = useStrings(strings);
  const access = useAccess();
  const enable = useChange(changes.enable);
  const go = useGo();
  const computers = usePageLink('computers');
  const shell = useShellData();
  const name = shell.computers.find((c) => c.id === at.target.container.id)?.name ?? '';
  switch (access.state) {
    case 'reading': return <Reading />;
    case 'failed': return <Said><ErrorState title={t('read.failed')} error={access.error} onRetry={access.retry} /></Said>;
    case 'old': return (
      <Said>
        <RestartFrame
          computer={{ id: at.target.container.id, name }}
          target={at.target}
          needs="feeds"
          onReady={access.retry}
          picture="feed"
          title={t('old.title')}
          body={t('old.body')}
          // `ended`: the main button is Check again by then, so a second one never stands beside it.
          secondary={(ended, opens) => (opens ? null : ended
            ? computers ? <Button chip={false} onPress={() => followPageLink(computers, go)}>{t('old.open')}</Button> : null
            : <Button busy={access.asking} chip={false} onPress={access.retry}>{t('begin.lookAgain')}</Button>)}
        />
      </Said>
    );
    case 'unread': return <Said><ErrorState title={t('unread.title')} body={t('unread.body')} onRetry={access.retry} /* noDetails: the agent answered, and says itself that it cannot read its Feeds */ /></Said>;
    case 'off': return (
      <Stop
        icon="page-feed"
        picture={<Drawing art={artFeed} />}
        title={t('off.title')}
        body={t('what')}
        action={<Button variant="primary" busy={enable.running} onPress={() => void enable.run(true)}>{t('off.on')}</Button>}
        secondary={enable.outcome ? <ChangeOutcome change={enable} /> : undefined}
      />
    );
    case 'on': return <UnderAll><Frame><Feeds at={at} /></Frame></UnderAll>;
  }
}

/** "1 needs you" for a Feed that is not started: its Bots work already, and what waits there waits. */
function Needs({ at, feed, wide }: { at: At; feed: Feed; wide: boolean }) {
  const waits = useBots(at).waits(feed.bots);
  if (waits.count === 0 && waits.known) return null;
  const needs = <NeedsYou at={at} feed={feed.id} waits={waits} framed={wide} />;
  return wide ? needs : <div className={s.top}><span className={s.on}>{needs}</span></div>;
}

const SHEETS: readonly FeedSheet[] = ['map', 'made', 'learned', 'improve', 'settings'];

function Feeds({ at }: { at: At }) {
  const t = useStrings(strings);
  const go = useGo();
  const list = useFeeds();
  const kept = useKept(at.target.container.id);
  useWaitingAnswers(at, kept);
  const [id] = useSearchParam('feed');
  const [begin] = useSearchParam('begin');
  const [view] = useSearchParam('view');
  const [show] = useSearchParam('show');
  const [goal] = useSearchParam('goal');
  const [toneAsked] = useSearchParam('tone');
  const [botAsked] = useSearchParam('bot');
  // One step for all sheets: closing goes back over it, so Back afterwards leaves the page and opens no sheet again.
  const [sheetAsked, openSheet, closeSheet] = useDrawerParam('sheet');
  const [, setSheet] = useSearchParam('sheet');
  const [theme] = useSearchParam('theme');
  const { wide } = useRoom();
  const bots = useBots(at);
  useTheme(view === 'card' ? theme : undefined);
  /** The Feed shown at an address that names none. It stays when another one runs and this one does not: Pause changes no Feed. */
  const stays = useRef('');
  /** A Feed made here a moment ago: the list may not hold it yet. */
  const [made, setMade] = useState('');
  // Once the list has held it, the list is what counts: a Feed deleted after that is gone, not still on its way.
  const arrived = made !== '' && !!list.data?.some((f) => f.id === made);
  useEffect(() => { if (arrived) setMade(''); }, [arrived]);
  // The agent may have been signed in since, on another page or by somebody else: a refusal from before is asked again by whoever
  // comes to the page. While Check again asks, the words stay where they are.
  const { refetch } = list;
  const out = list.isError && !list.data && agentSignedOut(list.error);
  const [asks, setAsks] = useState(false);
  const readAgain = useCallback(async (): Promise<boolean> => {
    setAsks(true);
    try { return !(await refetch()).isError; } finally { setAsks(false); }
  }, [refetch]);
  const wasOut = useRef(out);
  useEffect(() => { if (wasOut.current) void refetch(); }, [refetch]);
  // The sign-in is kept here, above the list's own states: reading the list again must not start it over. The list answering is
  // what proves it.
  const computer = at.target.container.id;
  const name = useShellData().computers.find((c) => c.id === computer)?.name ?? '';
  // Kept while Check again asks: a query without data drops its error at every read, and the words must not change under the press.
  const [unsure, setUnsure] = useState(false);
  const unsureNow = out ? agentLogin(list.error) === 'unsure' : unsure;
  if (unsureNow !== unsure) setUnsure(unsureNow);
  const agent = useMemo<SignInComp>(() => ({ id: computer, name, agent: { writer: false, writerWhy: 'login', signIn: 'offer', unsure: unsureNow } }), [computer, name, unsureNow]);
  const signIn = useAgentSignIn(agent, null, readAgain);
  // Asking again never helps here: another account of this computer has them.
  if (list.isError && refusedOf(list.error).code === 'feeds_other_account') return <Stop icon="lock" picture={<Drawing art={artKey} />} title={t('other.title')} body={t('other.body')} />;
  // The agent is not signed in to Hoody: the sign-in is what helps, in the words Bots has for it. Check again is for whoever cannot
  // sign it in here, or did it elsewhere.
  if (out || (asks && !list.data && !list.isError)) return (
    <Said>
      <Stack gap={3}>
        <AgentSignIn comp={agent} state={signIn} place="own" />
        {checksItself(signIn) ? null : <Row><Button size="sm" variant="ghost" busy={asks} isDisabled={signIn.pressing} onPress={() => void readAgain()}>{t('begin.lookAgain')}</Button></Row>}
      </Stack>
    </Said>
  );
  if (list.isError && !list.data) return <Said><ErrorState title={t('read.failed')} error={list.error} onRetry={() => void list.refetch()} /></Said>;
  if (!list.data || !kept) return <Reading />;

  const feeds = list.data;
  const tone = TONES.find((x): x is Tone => x === toneAsked);
  const asked = { ...(goal ? { goal } : {}), ...(tone ? { tone } : {}) };
  const sheet = SHEETS.find((x) => x === sheetAsked) ?? null;
  const first = feeds.find((f) => f.id === stays.current) ?? feeds.find((f) => f.state === 'running') ?? feeds[0];
  stays.current = id ? '' : first?.id ?? '';
  const open = (feed: string): void => go(links.item(feed));

  if (begin || (!first && !id && !made)) {
    return <Begin {...asked} at={at} bot={botAsked} feeds={feeds} bots={bots} onFeed={open} onMade={(feed) => { setMade(feed); /* Back never leads to the three questions of a Feed that is made. */ go(links.item(feed), { replace: true }); }} onLeave={first ? () => go(links.list) : undefined} />;
  }
  const feed: Feed | undefined = id ? feeds.find((f) => f.id === id) : first;
  if (!feed) {
    if (id === made || !id) return <Reading />;
    return <Stop icon="page-feed" picture={<Drawing art={artLostPage} />} title={t('gone.title')} body={t('gone.body')} action={<Button variant="primary" onPress={() => go(links.list)}>{t('gone.open')}</Button>} />;
  }
  const gone = (): void => {
    showToast({ title: t('set.deleted', { name: feed.name }), tone: 'ok' });
    go(links.list);
  };
  if (feed.state === 'new') {
    return (
      <>
        <Start
          key={feed.id}
          feed={feed}
          feeds={feeds}
          bots={bots}
          {...asked}
          needs={<Needs at={at} feed={feed} wide={wide} />}
          onFeed={open}
          onNewFeed={() => go(links.begin)}
          onSettings={() => openSheet('settings')}
          onLeave={feeds.length > 1 && !wide ? () => go(links.list) : undefined}
        />
        {sheet === 'settings' && <SettingsSheet at={at} feed={feed} onClose={closeSheet} onGone={gone} />}
      </>
    );
  }
  return (
    <Run
      key={feed.id}
      at={at}
      feed={feed}
      feeds={feeds}
      sheet={sheet}
      onSheet={(x) => { if (!x) closeSheet(); else if (sheet) setSheet(x, { replace: true }); else openSheet(x); }}
      onFeed={open}
      onNewFeed={() => go(links.begin)}
      onGone={gone}
      alone={view === 'card' ? { line: !show || show.split(',').includes('line'), onBack: () => open(feed.id) } : undefined}
    />
  );
}
