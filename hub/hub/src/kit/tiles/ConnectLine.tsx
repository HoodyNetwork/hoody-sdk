// The one line about what a dashboard needs from the person: while nothing is chosen it stands in place of every tile, with
// one button that goes through the choices; in a preview it says above the tiles when that comes. Terminal:
// ConnectLine.term.tsx.
import { Button } from '../controls/Button';
import { Widget } from '../layouts/Layouts';
import { EmptyState } from '../states/States';
import s from './Tile.module.css';
import { useTileStrings } from './tile.words';

export interface ConnectLineProps {
  /** One sentence: that nothing is connected yet, and what is needed; or when it can be. */
  text: string;
  /** What its button "Connect" does; without it the line only says something. */
  onConnect?: () => void;
}

export function ConnectLine({ text, onConnect }: ConnectLineProps) {
  const t = useTileStrings();
  return (
    <Widget size="l" footprint="full" fit className={s.connect}>
      <div className={s.tile} data-kit="connect-line">
        <EmptyState size="compact" icon="link" title={text} action={onConnect && <Button size="sm" variant="primary" onPress={onConnect}>{t('connect')}</Button>} />
      </div>
    </Widget>
  );
}
