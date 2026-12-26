// A tile without a value: what is missing, and the one or two ways on. Web and terminal draw it from the same kit parts.
import { Button, LinkButton } from '../controls/Button';
import { Row } from '../layouts/Stack';
import { EmptyState, ErrorState } from '../states/States';
import type { Tile as TileDoc } from '../theme/v3/tiles';
import { ownOf, toChoose, type Trouble } from './tile.read';
import { troubleWords, useTileStrings, type OnTileAct } from './tile.words';

export interface MissingProps {
  why: Trouble;
  tile: TileDoc;
  /** The card has one line's room: the words and one button. */
  small: boolean;
  /** The tile shows one value: the question is one line too, and the tile says under it what a press does (Tile.tsx). */
  line?: boolean;
  /** An agent can be asked from here to make what is missing. */
  canAsk: boolean;
  onAct?: OnTileAct;
  /** The title of the tile that asks for this entry in place of this one (Tile.tsx). */
  waitsFor?: (own: string) => string | undefined;
}

export function Missing({ why, tile, small, line = false, canAsk, onAct, waitsFor }: MissingProps) {
  const t = useTileStrings();
  const { title, body } = troubleWords(t, why);
  const size = small ? 'compact' : 'sm';
  const own = ownOf(tile);
  if (why.w === 'connect' || why.w === 'gone') {
    const ask = toChoose(why);
    const other = ask && onAct ? waitsFor?.(ask.id) : undefined;
    if (other !== undefined) return <EmptyState size="compact" icon="link" title={t('why.same', { title: other })} />;
    return (
      <EmptyState
        size={line ? 'compact' : size}
        icon="link"
        // A preview has nothing to choose with, so it does not ask for a choice either: it names what will stand here.
        title={why.w === 'connect' && !onAct ? why.says : title}
        body={onAct && ask ? body : undefined}
        action={onAct && ask ? (
          <Row gap={2} wrap justify="center">
            <Button size="sm" variant="secondary" onPress={() => onAct({ act: 'choose', own: ask.id })}>{t(`choose.${ask.shape}`)}</Button>
            {canAsk && !small && (ask.shape === 'values' || ask.shape === 'page' || ask.shape === 'script') && <Button size="sm" variant="secondary" icon="hoody-ai-agent" onPress={() => onAct({ act: 'ask', own: ask.id })}>{t('ask')}</Button>}
          </Row>
        ) : undefined}
      />
    );
  }
  if (why.w === 'asleep' || why.w === 'notOn') {
    return <EmptyState size={size} icon={why.w === 'asleep' ? 'stop' : 'info'} title={title} body={body} action={why.to ? <LinkButton size="sm" variant="secondary" href={why.to}>{t('open.computer')}</LinkButton> : undefined} />;
  }
  if (why.w === 'realm' || why.w === 'most') return <EmptyState size={size} icon="info" title={title} body={body} />;
  return <ErrorState /* noDetails: the tile's own sentence names the reason and the way on; the facts of the read are in the script's log */ size={size} title={title} body={body} onRetry={onAct ? () => onAct({ act: 'again', own }) : undefined} />;
}
