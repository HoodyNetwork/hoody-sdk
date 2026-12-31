// The Feed's page: which of its places is shown. No Feeds here (switched off, an agent too old), no Feed yet
// (three questions, parts/Begin.tsx), a Feed not started (the start page), or the running Feed (parts/Run.tsx).
//
// The address: `feed` is the Feed shown, `sheet` the open sheet (made.<id> for a draft), `win` a preview or confirmation,
// `begin` a new Feed, `view=card` only the card. An address
// changes nothing and starts nothing: `goal`, `tone` and `bot` only fill the fields of a Feed that is not started, and
// `theme` is the look of the one card. `from` is the Bot beside whose conversation the page was made big: one press leads back.
import { AgentSignIn, checksItself, useAgentSignIn, type SignInComp } from '@app/AgentSignIn';
import { usePickRealm } from '@app/PickRealm';
import { agentLogin, agentSignedOut, Button, CanvasPage, ComputerRequired, ErrorState, Faq, RestartFrame, Row, Stack, TextButton, followPageLink, showToast, useDrawerParam, useGo, useNow, usePageLink, usePageShortcuts, useRestartGoesOn, useSearchParam, useShellData, useStrings } from '@kit';
import { Drawing, artFeed, artKey, artLostPage } from '@kit';
import { botKeyOf, hostEnv, useCore, useRealms } from '@core';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PageLead } from '@kit/look';
import { links as botLinks } from '../bots/links';
import { useBots } from './bots';
import { changes, useAccess, useAt, useChange, useFeeds, useWaitingAnswers, type At } from './data';
import { pageFaq } from './faq';
import { useKept } from './keep';
import { NEW, fromBot, links, type FeedSheet } from './links';
import { Begin } from './parts/Begin';
import beside from './parts/Beside.strings.en.json';
import { BetaTag } from './parts/BetaTag';
import { ChangeOutcome } from './parts/ChangeOutcome';
import { EmptyFeed } from './parts/Example';
import exampleStrings from './parts/Example.strings.en.json';
import { Frame, Reading, Said, Stop } from './parts/Frame';
import { NeedsYou } from './parts/NeedsYou';
import { Run } from './parts/Run';
import { SettingsSheet, useBegunActions, type FeedGone } from './parts/SettingsSheet';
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
  return (
    <>
      <Place key={gen} />
      {/* The page ends where the top bar ends (shell/AppShell.module.css), whatever it shows: nothing moves when that changes. */}
      <span data-canvas-edges="" hidden />
    </>
  );
}

const LOOKS_MS = 5000;
/** The computer list is read once a minute. While this page says that the computer is stopped, somebody may be starting it
 *  elsewhere: then it is read at once and every few seconds, in a tab that is looked at. */
function useReadsWhile(isDown: boolean, read: (() => unknown) | undefined): void {
  const last = useRef(read);
  useEffect(() => { last.current = read; }, [read]);
  const now = useNow(isDown, LOOKS_MS);
  const beat = isDown ? Math.floor(now / LOOKS_MS) : 0;
  useEffect(() => { if (beat > 0 && hostEnv().visible()) last.current?.(); }, [beat]);
}

function Place() {
  const t = useStrings(strings);
  const at = useAt();
  const { computers, retryComputers } = useShellData();
  // Restarted from the frame below, the computer is down for a moment: the frame stays and says how far it is.
  const restarts = useRestartGoesOn(at === 'none' ? undefined : at.target.container.id);
  const computer = at === 'none' ? undefined : computers.find((c) => c.id === at.target.container.id);
  const isDown = computer?.running === false && !restarts;
  useReadsWhile(isDown, retryComputers);
  const header = { title: t('title'), meta: <BetaTag /> };
  if (at === 'none') return <ComputerRequired state="none" header={header} body={t('computer.none')} />;
  if (isDown) return <ComputerRequired state="stopped" header={header} name={computer.name} {...(computer.lifecycle ? { lifecycle: computer.lifecycle } : {})} />;
  return (
    <CanvasPage title={t('title')}>
      <FromBot at={at}><Gate key={at.key} at={at} /></FromBot>
      <Faq faq={{ items: pageFaq(t).items }} />
    </CanvasPage>
  );
}

/** The Bot beside whose conversation this page was opened, by its row key; null when it was opened any other way, or the computer
 *  or the realm was changed since. */
function useFrom(at: At): { key: string; bot: string } | null {
  const [from = ''] = useSearchParam('from');
  const bot = from.split('~')[2] ?? '';
  return bot !== '' && from === botKeyOf(at.target.container.id, at.realm, bot) ? { key: from, bot } : null;
}

/** "Back to Support desk", over the page, and Esc: to that conversation, with the Feed beside it as it stands here. */
function FromBot({ at, children }: { at: At; children: ReactNode }) {
  const t = useStrings(beside);
  const from = useFrom(at);
  const { nameOf } = useBots(from ? at : null);
  const [feed] = useSearchParam('feed');
  const [begin] = useSearchParam('begin');
  const [view] = useSearchParam('view');
  const go = useGo();
  const bots = usePageLink('bots');
  const name = from && nameOf(from.bot);
  const label = name ? t('toBotNamed', { bot: name }) : t('toBot');
  const isBig = from !== null && bots !== null && view !== 'card';
  const back = (): void => {
    if (!from || !bots) return;
    if (bots.kind === 'hub') go(botLinks.withFeed(from.key, begin ? NEW : feed)); else followPageLink(bots, go);
  };
  usePageShortcuts([{ key: 'Escape', label, run: back, enabled: isBig, palette: false }]);
  if (!isBig) return children;
  return (
    <div className={s.all}>
      <div className={s.realmLine}><TextButton literal icon="arrow-left" onPress={back}>{label}</TextButton></div>
      {children}
    </div>
  );
}

/** With All realms shown these are the Feeds of Global (data.ts useAt). Whoever has realms can have Feeds in them too: one line
 *  over the page says how they show. The page measures the room that is left below it. */
function UnderAll({ children }: { children: ReactNode }) {
  const t = useStrings(strings);
  const { realm } = useCore();
  const { rows } = useRealms();
  const [view] = useSearchParam('view');
  const pick = usePickRealm();
  if (realm !== 'all') return children;
  return (
    <div className={s.all}>
      {view !== 'card' && rows !== null && rows.length > 0 && <div className={`${s.workLine} ${s.small} ${s.realmLine}`} data-feed-realm=""><span>{t('realm.title')}</span><RealmTip />{pick?.way}</div>}
      {children}
    </div>
  );
}

/** Whether this computer has Feeds, in words with a way on. */
function Gate({ at }: { at: At }) {
  const t = useStrings(strings);
  const access = useAccess(true, 'page');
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

/** The list does not hold the Feed of this address. It can be a few seconds older than a Feed made elsewhere, so it is read once
 *  more before anybody hears that the Feed was deleted; a read that fails says that, and not that it is gone. */
function Gone({ read, error, onOpen }: { read: () => Promise<boolean>; error: unknown; onOpen: () => void }) {
  const t = useStrings(strings);
  const [is, setIs] = useState<'asked' | 'gone' | 'failed'>('asked');
  const ask = useCallback(async (): Promise<void> => { setIs((await read()) ? 'gone' : 'failed'); }, [read]);
  useEffect(() => { void ask(); }, [ask]);
  if (is === 'asked') return <Reading />;
  if (is === 'failed') return <Said><ErrorState title={t('read.failed')} error={error} onRetry={() => { setIs('asked'); void ask(); }} /></Said>;
  return <Stop icon="page-feed" picture={<Drawing art={artLostPage} />} title={t('gone.title')} body={t('gone.body')} action={<Button variant="primary" onPress={onOpen}>{t('gone.open')}</Button>} />;
}

/** "1 needs you" for a Feed that is not started: its Bots work already, and what waits there waits. */
function Needs({ at, feed, wide }: { at: At; feed: Feed; wide: boolean }) {
  const waits = useBots(at).waits(feed.bots);
  if (waits.count === 0 && waits.known) return null;
  const needs = <NeedsYou at={at} feed={feed.id} waits={waits} framed={wide} />;
  return wide ? needs : <div className={s.top}><span className={s.on}>{needs}</span></div>;
}

const SHEETS: readonly FeedSheet[] = ['earlier', 'map', 'made', 'learned', 'improve', 'settings'];

function Feeds({ at }: { at: At }) {
  const t = useStrings(strings);
  const goTo = useGo();
  const from = useFrom(at);
  /** Every place of this page keeps the way back to the Bot it was opened from. */
  const go = (path: string, how?: { replace: boolean }): void => goTo(from ? fromBot(path, from.key) : path, how);
  const { begun, clear } = useBegunActions(at);
  const list = useFeeds();
  const kept = useKept(at.target.container.id);
  useWaitingAnswers(at, kept);
  const [id] = useSearchParam('feed');
  const [begin] = useSearchParam('begin');
  const [view] = useSearchParam('view');
  const [show] = useSearchParam('show');
  const [example, setExample] = useSearchParam('example');
  const te = useStrings(exampleStrings);
  // The press that opens or leaves the example goes with its button: the keyboard goes to the page's title, as on a change of page.
  const hadExample = useRef(!!example);
  useEffect(() => {
    if (hadExample.current === !!example) return;
    hadExample.current = !!example;
    if (hostEnv().browserPage !== true) return;
    const titles = Array.from(document.querySelectorAll<HTMLElement>('h1[data-hub-title]'));
    titles.find((h1) => !h1.closest('[data-hub-page-hidden]'))?.focus({ preventScroll: true });
  }, [example]);
  const [goal] = useSearchParam('goal');
  const [toneAsked] = useSearchParam('tone');
  const [botAsked] = useSearchParam('bot');
  // One step for all sheets: closing goes back over it, so Back afterwards leaves the page and opens no sheet again.
  const [sheetAsked, openSheet, closeSheet] = useDrawerParam('sheet');
  const [, setSheet] = useSearchParam('sheet');
  const [win, setWin] = useSearchParam('win');
  const [theme] = useSearchParam('theme');
  /** What the address shows at this moment, for a press that ends later; null once the page is left. */
  const shows = useRef<{ id: string; sheet: string; win: string; begin: string; bot: string } | null>(null);
  useEffect(() => {
    shows.current = { id: id ?? '', sheet: sheetAsked ?? '', win: win ?? '', begin: begin ?? '', bot: botAsked ?? '' };
    return () => { shows.current = null; };
  }, [id, sheetAsked, win, begin, botAsked]);
  const { wide } = useRoom();
  const bots = useBots(at);
  useTheme(view === 'card' ? theme : undefined);
  /** The Feed shown at an address that names none. It stays when another one runs and this one does not: Pause changes no Feed. */
  const stays = useRef('');
  /** A Feed made here a moment ago: the list may not hold it yet. */
  const [made, setMade] = useState('');
  // Back and Start over remove the last stored answer. The Bot of a resumed Feed still asks its first question.
  const [resumed, setResumed] = useState<string | null>(null);
  const implicit = !id && !begin && !example && !made && !botAsked && list.data?.length === 0;
  const resume = implicit ? resumed ?? begun[0]?.bot ?? null : null;
  if (resume !== resumed) setResumed(resume);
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
  const draft = sheetAsked?.startsWith('made.') ? sheetAsked.slice('made.'.length) : '';
  const sheet = draft ? 'made' : SHEETS.find((x) => x === sheetAsked) ?? null;
  const first = feeds.find((f) => f.id === stays.current) ?? feeds.find((f) => f.state === 'running') ?? feeds[0];
  stays.current = id ? '' : first?.id ?? '';
  const open = (feed: string): void => go(links.item(feed));
  const beginNew = (bot = ''): void => go(bot === '' ? links.begin : links.beginWith(bot));

  const gone: FeedGone = (target, restart) => {
    if (!restart) showToast({ title: t('set.deleted', { name: target.name }), tone: 'ok' });
    if (target.id === made) setMade('');
    // A context menu can act on a different tab. A reply after the person has navigated away must leave them there.
    const now = shows.current;
    if (!now || now.sheet !== (sheetAsked ?? '') || now.win !== (win ?? '') || now.id !== (id ?? '') || now.begin !== (begin ?? '') || now.bot !== (botAsked ?? '')) return;
    if (restart) {
      const bot = target.bots[0] ?? '';
      clear(bot);
      go(bot ? links.beginWith(bot) : links.begin, { replace: true });
    } else if (now.id === target.id || (!now.id && now.sheet === 'settings' && first?.id === target.id)) go(links.list, { replace: true });
    else if (win) setWin(undefined, { replace: true });
  };

  // Only to look at: it is no Feed, and what is begun stays begun. The rest of the address stays too (the Bot, its goal, where one
  // came from), so the way back leads to the very question that was left.
  if (example) {
    return (
      <div className={s.run}>
        {/* Without the tabs of the Feeds: none of them is what stands below. */}
        {wide && <PageLead title={t('title')} scene="feed" why={<>{t('desk.leadAlone')} <BetaTag about={t('what')} /></>} />}
        <EmptyFeed
          isPage={wide}
          back={<TextButton icon="arrow-left" onPress={() => setExample(undefined)}>{te(first ? 'toFeeds' : 'toFeed')}</TextButton>}
          title={te('pageTitle')}
          body={te('pageBody')}
          bot={bots.list[0]?.name}
          action={<Button variant="primary" onPress={() => (first && !begin ? go(links.begin) : setExample(undefined))}>{te('start')}</Button>}
        />
      </div>
    );
  }

  if (begin || (!first && !id && !made)) {
    // Without a Feed yet the page goes on with the one that is begun, also when that was beside a Bot.
    const bot = botAsked ?? resume ?? '';
    const other = begun.find((b) => b.bot !== bot);
    const leave = first ? () => go(links.list) : other ? () => beginNew(other.bot) : undefined;
    return (
      <Begin
        key={bot}
        at={at}
        bot={bot}
        bots={bots}
        feeds={feeds}
        {...asked}
        onFeed={open}
        onNewFeed={beginNew}
        onGone={gone}
        onLeave={leave}
        onExample={first ? undefined : () => setExample('1')}
        leads
        onDropped={leave ?? (() => setResumed(null))}
        onMade={(feed) => {
          setMade(feed);
          // Back must not lead to the three questions of a Feed that is made.
          go(links.item(feed), { replace: true });
        }}
      />
    );
  }
  const feed: Feed | undefined = id ? feeds.find((f) => f.id === id) : first;
  if (!feed) {
    if (id === made || !id) return <Reading />;
    return <Gone key={id} read={readAgain} error={list.error} onOpen={() => go(links.list)} />;
  }
  if (feed.state === 'new') {
    // The way back of a phone names a Feed: an address without one could show this same Feed again.
    const others = feeds.filter((f) => f.id !== feed.id);
    const other = others.find((f) => f.state === 'running') ?? others.find((f) => f.state !== 'new') ?? others[0];
    return (
      <>
        <Start
          key={feed.id}
          at={at}
          feed={feed}
          feeds={feeds}
          bots={bots}
          {...asked}
          needs={<Needs at={at} feed={feed} wide={wide} />}
          onFeed={open}
          onNewFeed={beginNew}
          onGone={gone}
          onSettings={() => openSheet('settings')}
          onLeave={other && !wide ? () => open(other.id) : undefined}
        />
        {sheet === 'settings' && <SettingsSheet key={feed.id} at={at} feed={feed} onClose={closeSheet} onGone={gone} />}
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
      draft={draft}
      onSheet={(x, done, item) => {
        if (!x) { closeSheet(); return; }
        const next = x === 'made' && item ? `made.${item}` : x;
        if (sheet) setSheet(next, { replace: true, gone: done === true });
        else openSheet(next);
      }}
      onFeed={open}
      onNewFeed={beginNew}
      onGone={gone}
      alone={view === 'card' ? { line: !show || show.split(',').includes('line'), onBack: () => open(feed.id) } : undefined}
    />
  );
}
