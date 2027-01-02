// In a Bot's or an agent's conversation: its computer waits for a restart to be updated. A block at the right, on top of what stands
// beside the messages; where nothing stands there, one row over the message box. Never both, and never over the messages.
import { laterVersion, restartView, subscribeRestart, useCan, useNewVersion, type Target, type VersionFact } from '@core';
import { Band, Button, ComputerWait, cx, Row, useGoodEnd, useIsPhone, usePageShown, useRestartComputer, useStrings, type RestartSays } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { Area } from '@kit/look';
import words from '@kit/states/RestartComputer.strings.en.json';
import { stopOf } from '@kit/states/UpdateBand';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import desk from './desk.module.css';

/** A restart that was pressed keeps its place until it is done, also after Later, and says how it ended when it did not help. */
const GOES_ON: ReadonlySet<string> = new Set(['working', 'slow', 'notSent', 'refused']);

export interface Update {
  readonly name: string;
  readonly fact: VersionFact;
  readonly says: RestartSays;
  /** The computer is back and that was said for long enough: the box goes, then tells. */
  readonly leaving: boolean;
  readonly onLeft: () => void;
}

interface Offer { readonly of: string; readonly name: string; readonly target: Target; readonly fact: VersionFact }

/** The update the open conversation's computer waits for; null while none is known, where it was put away, and without the right to
 *  restart. `works`: the name of what works there now. The restart is held here and not in the block or
 *  the row, so one that waits goes on when the one takes the other's place. */
export function useUpdate(computer: { id: string; name: string; state?: string } | undefined, target: Target | null, works?: string): Update | null {
  const may = useCan('computers.actions.restart'), shown = usePageShown();
  const runs = computer?.state === 'running';
  // The Hoody API says it, not the computer: a chat whose connection breaks keeps its row, and Later holds.
  const { fact } = useNewVersion(target?.container.id, may && shown && runs);
  const offered = useRef<Offer | null>(null);
  if (computer && offered.current && offered.current.of !== computer.id) offered.current = null;
  const ready = computer !== undefined && runs && target !== null && fact?.programs?.ready === true;
  if (ready) offered.current = { of: computer.id, name: computer.name, target, fact };
  const offer = offered.current;
  const id = offer?.target.container.id ?? '';
  const going = () => GOES_ON.has(restartView(id).at);
  // One that was not sent has nothing to try again here once no new version waits (it may have been pressed for something else).
  const notSent = () => restartView(id).at === 'notSent';
  const needless = useSyncExternalStore(subscribeRestart, notSent, notSent) && fact?.programs?.ready === false;
  const goes = useSyncExternalStore(subscribeRestart, going, going) && !needless;
  // It is back: said for a moment, then the box goes, and does not come again for the same restart.
  const isBack = () => restartView(id).at === 'ready';
  const back = useSyncExternalStore(subscribeRestart, isBack, isBack);
  const { leaving, over, onLeft } = useGoodEnd(id);
  const ends = back && !over;
  // It is up to date: a later restart for another reason is not this one.
  if (!goes && !ends && fact?.programs?.ready === false) offered.current = null;
  const newest = offer?.fact.programs?.newest;
  const says = useRestartComputer({ computer: { id, name: offer?.name ?? '' }, target: offer?.target ?? null, look: 'row', ...(newest ? { newest } : {}), ...(works ? { works } : {}) });
  if (!may || !offer || (back ? !ends : !goes && !(ready && !fact.later))) return null;
  return { name: offer.name, fact: offer.fact, says, leaving, onLeft };
}

/** What it says besides its title: why, or how far the restart is. */
function useLine({ says }: Update): string {
  const t = useStrings(words);
  return (says.at === 'working' ? says.before ?? says.title : says.line) ?? t('update.why');
}

function Ways({ says, fact }: Update) {
  const t = useStrings(words);
  return <>{says.action}{says.at === 'ask' && <Button variant="ghost" size="sm" onPress={() => laterVersion(fact)}>{t('version.later')}</Button>}</>;
}

export function UpdateSide({ update, inPanel }: { update: Update; /** On top of an open panel, which has its own frame. */ inPanel?: boolean }) {
  const t = useStrings(words);
  const { name, says, leaving, onLeft } = update, place = cx(desk.update, inPanel && desk.inPanel), line = useLine(update);
  if (says.wait) return <div className={place}><ComputerWait form="block" name={name} wait={says.wait} action={says.wayOut} leaving={leaving} onLeft={onLeft} /></div>;
  return (
    <Area className={place} title={t('update.one', { name })} sign="computer" tone="needs" action={says.at === 'ask' ? <Lamp state="needs" size={12} /> : undefined}>
      <p className={desk.quiet}><span role={says.at === 'ask' ? undefined : 'status'}>{line}</span></p>
      <Row gap={2} wrap><Ways {...update} /></Row>
    </Area>
  );
}

export function UpdateRow({ update, short = false }: { update: Update; /** Little room over the message box: one line once it restarts. */ short?: boolean }) {
  const t = useStrings(words);
  const { name, says, leaving, onLeft } = update, title = t('update.one', { name }), line = useLine(update);
  // On a phone the notice stays the line it is and only its words change: the drawn computer waits for the chat's new room there. It goes
  // as soon as the computer is back.
  const phone = useIsPhone(), back = phone && says.wait?.step === 'done';
  useEffect(() => { if (back) onLeft(); }, [back, onLeft]);
  if (back) return null;
  if (says.wait && !phone) return <ComputerWait form={short ? 'short' : 'row'} name={name} wait={says.wait} action={says.wayOut} leaving={leaving} onLeft={onLeft} />;
  return (
    <Band size="table" icon="computer" live={says.at === 'ask' ? 'off' : 'auto'} className={desk.updateRow} actions={<Ways {...update} />}>
      {says.at === 'ask' && <Lamp state="needs" size={12} className={desk.lamp} />}<strong>{title}{stopOf(title)}</strong> {line}
    </Band>
  );
}
