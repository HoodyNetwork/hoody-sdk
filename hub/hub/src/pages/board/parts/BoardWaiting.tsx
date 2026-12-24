// The Board's Waiting control: Bot tiles whose approval waits for the person while they are out of sight (on another page,
// behind the one tile shown, or behind a maximised tile). It sits in the chips row, outside the chips that scroll, so it is
// on screen whenever one waits out of sight, whatever the window, the look, the dock or the sidebar leave the Board.
//
// Contract, in plain words:
//   - Shown only while at least one waiting tile is out of sight; it names the tile when there is one, else the count.
//   - It never decides and never moves focus: Show (named "Show <tile>") brings the next waiting tile on screen and into
//     view (BoardView: that tile active, its page with it; a maximise moves to it, as the arrows move one). The tile says
//     what waits and opens the Bot in Bots, where the decision is made. Pressing Show again goes on to the next waiting
//     tile out of sight.
//   - It draws over nothing and nothing draws over it: its parts sit in the chips row's own flow (the row is their
//     wrapper; the text is the part marked data-board-waiting).
//   - On a narrow Board the words go and the mark moves into Show (board.module.css), so the chips keep the room.
//   - A fixed region (app/conformance/protectedRoots.ts, approvals): no theme restyles it.
import { Button, NeedsMark } from '@kit';
import { useT } from './text';
import s from './board.module.css';

export interface BoardWaitingProps {
  /** The names of the waiting tiles out of sight, in reading order. */
  names: readonly string[];
  /** The name of the tile Show brings on screen next. */
  next: string;
  onShow: () => void;
}

export function BoardWaiting({ names, next, onShow }: BoardWaitingProps) {
  const t = useT();
  const first = names[0];
  if (first === undefined) return null;
  const text = names.length === 1 ? t('waiting.one', { name: first }) : t('waiting.many', { count: names.length });
  return (
    <>
      <span className={s.waiting} data-board-waiting="">
        <NeedsMark />
        <span className={s.waitingText}>{text}</span>
      </span>
      <Button size="sm" variant="secondary" onPress={onShow} aria-label={t('waiting.showName', { name: next })}>
        <span className={s.showMark}><NeedsMark /></span>
        {t('waiting.show')}
      </Button>
    </>
  );
}
