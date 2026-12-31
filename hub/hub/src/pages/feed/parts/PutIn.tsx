// "Put into the folder" on the card of a draft the Feed made itself. Where the file goes stands beside the button before the press,
// whole; afterwards it says where the file is, with Undo. What needs a look first (an answer was changed since, another version lies
// there, a file with this name) is settled under Made, where both texts can be seen: the button leads there then. What the Bot made
// lies where the Bot works, so its cards have no such button.
import { Button, SignText, TextButton, useStrings } from '@kit';
import { useEffect, useRef, type ReactNode } from 'react';
import { changes, refreshMade, useChange } from '../data';
import { refusedOf } from '../parse';
import type { Feed, Made } from '../types';
import { lyingFor, newestFor, pathIn } from '../versions';
import pageStrings from '../strings.en.json';
import { ChangeOutcome } from './ChangeOutcome';
import strings from './Run.strings.en.json';
import s from './Run.module.css';

export interface PutInProps {
  feed: Feed;
  made: Made;
  all: readonly Made[];
  /** It was in the folder and was taken out again, and the agent has put its card away: from here on it is dealt with under Made. */
  isOut: boolean;
  /** Whether a press on this card counts by now. */
  stands: () => boolean;
  /** The pressed button goes away: the keyboard stays on this card. */
  onStay: () => void;
  /** Opens the thing under Made. */
  onOpen: () => void;
  onSettings: () => void;
}

export function PutIn({ feed, made, all, isOut, stands, onStay, onOpen, onSettings }: PutInProps) {
  const t = useStrings(strings);
  const ts = useStrings(pageStrings);
  const putIn = useChange(changes.putIn);
  const takeOut = useChange(changes.takeOut);
  const is = { feed: feed.id, made: made.id };
  const change = [putIn, takeOut].find((c) => c.outcome !== null);
  const code = change?.outcome === 'failed' ? refusedOf(change.error).code : undefined;
  // The agent knows of a decision this page had not read yet: the press leads to where it is listed, as if the page had known.
  const behind = change === putIn && (code === 'decided_since' || code === 'made_not_ready');
  const open = useRef(onOpen);
  useEffect(() => { open.current = onOpen; });
  useEffect(() => {
    if (!behind) return;
    refreshMade();
    open.current();
  }, [behind]);
  const refused = code === 'file_exists' ? change === putIn ? t('put.fileThere') : ts('made.fileChanged') : code === 'no_folder' ? ts('made.folderGone') : undefined;
  const toSettings = <TextButton onPress={onSettings}>{ts('top.settings')}</TextButton>;
  const where = (words: string): ReactNode => <span className={s.putWhere} data-literal="">{words}</span>;
  const row = (inside: ReactNode): ReactNode => (
    <div className={s.putIn}>
      <div className={s.put} data-feed-put={made.state}>{inside}</div>
      {change && !behind && (
        <ChangeOutcome
          change={change}
          words={refused}
          action={code === 'no_folder' ? toSettings : code === undefined ? undefined : <TextButton onPress={onOpen}>{t('card.look')}</TextButton>}
        />
      )}
    </div>
  );
  if (made.state === 'put_in') {
    const back = (): void => {
      onStay();
      void takeOut.run(is);
    };
    return row(<><SignText sign={{ icon: 'check' }}>{where(ts('made.isIn', { path: made.putInPath }))}</SignText><TextButton busy={takeOut.running} aria-label={t('line.undoWhat', { answer: t('put.do') })} onPress={back}>{t('line.undo')}</TextButton></>);
  }
  if (made.state !== 'draft') return null;
  if (isOut) return row(<>{where(t('put.isOut'))}<TextButton onPress={onOpen}>{t('put.openMade')}</TextButton></>);
  if (!feed.folder) return row(<>{where(ts('made.noFolder'))}{toSettings}</>);
  const needsLook = made.stale || made.since.length > 0 || newestFor(made.id, all) !== undefined || lyingFor(made, all, feed.folder) !== undefined;
  const press = (): void => {
    if (!stands()) return;
    if (needsLook) {
      onOpen();
      return;
    }
    onStay();
    void putIn.run(is);
  };
  return row(<><Button chip={false} busy={putIn.running} onPress={press}>{t('put.do')}</Button>{where(ts('made.goesTo', { path: pathIn(feed.folder, made) }))}</>);
}
