// In a Bot's or an agent's conversation: its computer waits for a restart to be updated. A block at the right, on top of what stands
// beside the messages; where nothing stands there, one row over the message box. Never both, and never over the messages.
import { laterVersion, restartView, subscribeRestart, useCan, useNewVersion, type Target, type VersionFact } from '@core';
import { Band, Button, cx, Row, usePageShown, useRestartComputer, useStrings, type RestartSays } from '@kit';
import { Lamp } from '@kit/chat/Lamp';
import { Area } from '@kit/look';
import words from '@kit/states/RestartComputer.strings.en.json';
import { stopOf } from '@kit/states/UpdateBand';
import { useRef, useSyncExternalStore } from 'react';
import desk from './desk.module.css';

/** A restart that was pressed keeps its place until it is done, also after Later, and says how it ended when it did not help. */
const GOES_ON: ReadonlySet<string> = new Set(['working', 'slow', 'notSent', 'refused']);

export interface Update {
  readonly name: string;
  readonly fact: VersionFact;
  readonly says: RestartSays;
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
  const goes = useSyncExternalStore(subscribeRestart, going, going);
  // It is up to date: a later restart for another reason is not this one.
  if (!goes && fact?.programs?.ready === false) offered.current = null;
  const newest = offer?.fact.programs?.newest;
  const says = useRestartComputer({ computer: { id, name: offer?.name ?? '' }, target: offer?.target ?? null, look: 'row', ...(newest ? { newest } : {}), ...(works ? { works } : {}) });
  return may && offer && (goes || (ready && !fact.later)) ? { name: offer.name, fact: offer.fact, says } : null;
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
  const line = useLine(update);
  return (
    <Area className={cx(desk.update, inPanel && desk.inPanel)} title={t('update.one', { name: update.name })} sign="computer" tone="needs" action={update.says.at === 'ask' ? <Lamp state="needs" size={12} /> : undefined}>
      <p className={desk.quiet}><span role={update.says.at === 'ask' ? undefined : 'status'}>{line}</span></p>
      <Row gap={2} wrap><Ways {...update} /></Row>
    </Area>
  );
}

export function UpdateRow({ update }: { update: Update }) {
  const t = useStrings(words);
  const title = t('update.one', { name: update.name });
  const line = useLine(update);
  return (
    <Band size="table" icon="computer" live={update.says.at === 'ask' ? 'off' : 'auto'} className={desk.updateRow} actions={<Ways {...update} />}>
      {update.says.at === 'ask' && <Lamp state="needs" size={12} className={desk.lamp} />}<strong>{title}{stopOf(title)}</strong> {line}
    </Band>
  );
}
