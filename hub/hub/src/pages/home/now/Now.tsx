// The overview of AI & Bots, the first page of a person who has a computer: the question, how things stand by state (what waits, what works,
// what is done) as three quiet lists, and one thin row with the computers. Everything else has its own place in the menu and the top bar.
import { cx, Skeleton, TextButton, useHiddenNow, useIsPhone, useStrings } from '@kit';
import { hostEnv } from '@core';
import { useBarNow } from '@kit/atWork';
import { useFeedAsks } from '@kit/feedAsks';
import { useHeard, useWorkHeard } from '@kit/heard';
import { Steady } from '@kit/hold';
import { useContentNarrow } from '@kit/media';
import { HeardLine } from '@kit/states/HeardLine';
import { allHeard, type Heard } from '@kit/states/heardWords';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { AgentsControl } from '../../ai/links';
import { BotNotices, DoneWords } from '../../bots/links';
import { shortWhen } from '../away/AwayList';
import awayStrings from '../away/strings.en.json';
import type { Overview } from '../data';
import { contextState, type NeedItem, type Waiting } from '../logic';
import { ErrorBoundary } from '../parts/ErrorBoundary';
import { useLater } from '../parts/useLater';
import type { YardPlace } from '../parts/useYard';
import { Band } from './Band';
import { useFacts } from './facts';
import { ComputersRow } from './ComputersRow';
import { DoneLine, Few, Here, Sect, TalkLine, useBand, useTall } from './pieces';
import strings from './strings.en.json';
import { countOf, Spoken, useWaits, WaitsPart } from './Waits';
import s from './now.module.css';

/** Below it the parts stand under each other (now.module.css, the same number). */
const NARROW = 860;
/** The lines of who works and of what is finished before "Show 3 more" (what waits: Waits.tsx). */
const LINES = 3;
/** The same on a high screen. */
const TALL_LINES = 5;

/** So long the lists wait for each other. What is read more slowly comes when it comes. */
const TOGETHER_MS = 1_500;

/** True once everything the lists hold was read: they come together, one after the other each would push the next one down. */
function useTogether(read: boolean): boolean {
  const [stands, setStands] = useState(read);
  useEffect(() => {
    if (stands) return undefined;
    const id = setTimeout(() => setStands(true), read ? 0 : TOGETHER_MS);
    return () => clearTimeout(id);
  }, [read, stands]);
  return stands || read;
}

/** What waits also stands alone, where the computers could not be read (view.tsx). */
export { WaitsPart };

/** The page before its computers are known, in the same shape. */
export function NowSoon() {
  const band = useBand();
  return <div className={s.now}><div className={s.page} data-has=""><div className={s.main}>{band && <Band />}<div className={cx(s.soon, s.soonAsk)}><Skeleton rows={2} /></div><div className={s.soon}><Skeleton rows={5} /></div></div><div className={s.soon}><Skeleton rows={8} /></div></div></div>;
}

/** The computers there is room for. Where not all of them stand, one that is in trouble is among them. */
export function firstOf(places: readonly YardPlace[], most: number, inUse: string | undefined): readonly YardPlace[] {
  if (places.length <= most) return places;
  const rank = ({ computer: c }: YardPlace) => (c.id === inUse ? 0 : /danger|warn/.test(contextState(c.displayState).tone) ? 1 : c.running ? 2 : 3);
  return [...places].sort((a, b) => rank(a) - rank(b)).slice(0, most);
}

/** How many things wait on the page itself, and whether the computers have said their versions. */
export interface Said { readonly lines: number; readonly versions: Heard }

/** Under the title, on a phone where Needs you stands: that nothing waits, once everything that could has answered. Where something does,
 *  the parts of the page say it with their own numbers. `said`: of HomeNow's onSaid; undefined before the page lists anything. */
export function useSay(said: Said | undefined): ReactNode {
  const t = useStrings(strings);
  // The bar's list too, so the page never says anything else than the line above it.
  const { needs, capped } = useBarNow();
  const heard = useHeard();
  if (!said || said.lines > 0 || needs.length > 0) return undefined;
  const { versions } = said;
  const all: Heard = {
    reading: heard.reading || versions.reading,
    unread: [...new Set([...heard.unread, ...versions.unread])],
    dueUnread: heard.dueUnread,
    unsure: heard.unsure || versions.unsure || capped,
  };
  return <HeardLine heard={all}>{t('say.calm')}</HeardLine>;
}

export interface HomeNowProps {
  ov: Overview;
  items: readonly NeedItem[];
  /** The Bots and chats that wait, all of them; `items` names the first. */
  who: readonly Waiting[];
  /** Whether the computers have said their versions (parts/useVersions.ts). */
  versions: Heard;
  /** Told how many things wait on the page. */
  onSaid: (said: Said | undefined) => void;
  places: readonly YardPlace[];
  /** The computer in use; none where the person has not chosen one. */
  inUse?: { readonly id: string; readonly name: string };
  ask: ReactNode;
  /** What leads where there is nothing to ask yet: the choice of a computer, an empty realm. */
  main: ReactNode;
  /** The first steps: under the question, and before the first computer, where nothing can be asked, on their own. */
  first: ReactNode;
}

export function HomeNow({ ov, items, who, versions, onSaid, places, inUse, ask, main, first }: HomeNowProps) {
  const t = useStrings(strings);
  const a = useStrings(awayStrings);
  const facts = useFacts(ov);
  const waits = useWaits(ov, items, who, facts);
  const feeds = useFeedAsks();
  const lines = countOf(waits) + feeds;
  // Hidden behind another page it keeps what the head says: the way back shows it in its first frame.
  const hidden = useHiddenNow();
  const said = useMemo((): Said => ({ lines, versions }), [lines, versions]);
  useLayoutEffect(() => { onSaid(said); return () => { if (!hidden()) onSaid(undefined); }; }, [onSaid, said, hidden]);
  const [at, narrow] = useContentNarrow(NARROW);
  const waiting = <WaitsPart key="waits" waits={waits} feeds={feeds} ov={ov} desk={!narrow} />;
  const working = facts.talks.filter((x) => x.works);
  const { counting, worksCapped } = useBarNow();
  const heard = useHeard(), workHeard = useWorkHeard();
  const hasComputer = ov.computers.length > 0;
  const stands = useTogether(!facts.reading && !counting);
  const later = useLater(!facts.reading) && hasComputer && hostEnv().browserPage === true;
  // A finished chat gets its last sentence as its grey line, in place of where it is: no line moves. On a narrow page it is not read.
  const [words, setWords] = useState<Readonly<Record<string, string>>>({});
  const onWords = useCallback((chat: string, said: string) => setWords((had) => (had[chat] === said ? had : { ...had, [chat]: said })), []);
  const most = useTall() ? TALL_LINES : LINES;
  // The head of a phone has no room for a sentence, it would stand behind a "?".
  const say = useSay(said);
  const calm = useIsPhone() ? say : undefined;
  const none = waits.length + feeds === 0;
  // What comes after the page stood there without it (the versions are read last, and a computer may answer long after it was given up)
  // goes under what is finished, for as long as something of it stands: over it, it would push away what one is about to press.
  const [below, setBelow] = useState(false);
  const soon = stands && !(allHeard(heard) && allHeard(versions));
  if (none && below !== soon) setBelow(soon);
  const quiet = none || below;
  const band = useBand() && hasComputer;
  // In the desk it has the room of what waits.
  const mostDone = quiet ? most + 2 : most;
  const done = (
    <Sect key="done" title={t('done')} className={s.done} count={facts.reading ? 0 : facts.done.length} note={facts.since === null ? undefined : t('done.since', { time: shortWhen(facts.since, facts.now) })}>
      {/* All of it at once (away/read.ts, 2.5 s at most): a line that came later would move another one under the hand. */}
      {facts.reading ? <Skeleton rows={3} /> : facts.done.length > 0 ? <Steady><Few most={mostDone}>{facts.done.map((d) => <DoneLine key={d.id} large={quiet} done={d} now={facts.now} hereName={inUse?.name} words={d.ref ? words[d.ref] : undefined} />)}</Few></Steady> : !facts.unread && <p className={s.none}>{t('done.none')}</p>}
      {!facts.reading && facts.unread && <p className={s.none} role="status">{facts.unread} <TextButton onPress={facts.again}>{a('again')}</TextButton></p>}
    </Sect>
  );
  return (
    <Here.Provider value={inUse?.id}>
      <div className={s.now} ref={at}>
        <Spoken items={items} />
        <div className={s.page} data-has={hasComputer ? '' : undefined}>
          {/* The desk: one writes here, and under it stands what waits for an answer; with nothing that waits, what came in. */}
          <div className={s.main}>
            {band && <Band />}
            <div className={s.ask}>{main}{ask}</div>
            {first && <div className={s.first}>{first}</div>}
            {hasComputer && !stands && <div className={s.soon}><Skeleton rows={5} /></div>}
            {/* It is there already, unseen: what the Feed asks is read in it. */}
            {hasComputer && (
              <div className={s.board} hidden={!stands} data-calm={none ? '' : undefined} data-below={below ? '' : undefined}>
                {calm && <p className={s.calm}>{calm}</p>}
                {[quiet && done, waiting]}
              </div>
            )}
          </div>
          {/* The panel beside it: what goes on without one. */}
          {hasComputer && !stands && <div className={s.soon}><Skeleton rows={8} /></div>}
          {hasComputer && (
            <div className={s.side} hidden={!stands}>
              <Sect title={t('works')} count={working.length} atLeast={worksCapped} className={s.works} way={later && working.length > 0 && <ErrorBoundary fallback={() => null}><Suspense fallback={null}><AgentsControl /></Suspense></ErrorBoundary>}>
                {/* That nobody works is said only when every computer was heard. */}
                {working.length > 0 ? <Steady><Few most={most}>{working.map((x) => <TalkLine key={x.id} talk={x} now={facts.now} />)}</Few></Steady> : counting ? <Skeleton rows={2} /> : <p className={s.none}><HeardLine heard={workHeard}>{t('works.none')}</HeardLine></p>}
              </Sect>
              {!quiet && done}
              {places.length > 0 && (
                <ComputersRow places={places} inUse={inUse?.id}>
                  {/* What the Bots' programs have to say is about these computers: one line under them. It is read late, so it stands last:
                      nothing is pushed down by it. (A new version stands in Needs you.) */}
                  {later && <div className={s.notices}><ErrorBoundary fallback={() => null}><Suspense fallback={null}><BotNotices /></Suspense></ErrorBoundary></div>}
                </ComputersRow>
              )}
            </div>
          )}
          {later && !narrow && <ErrorBoundary fallback={() => null}><Suspense fallback={null}><DoneWords of={facts.done.slice(0, mostDone).flatMap((d) => (d.kind === 'chat' && d.ref ? [d.ref] : []))} onWords={onWords} /></Suspense></ErrorBoundary>}
        </div>
        {/* Nothing runs before the first computer; what waits (a payment, a notice) is said there too. */}
        {!hasComputer && waiting}
      </div>
    </Here.Provider>
  );
}
