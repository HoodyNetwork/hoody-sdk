// Start something: the usual first moves, one click each. Four tiles with a visible one-line meaning, then a few
// plain links. Every one is a real link (middle-click, copy link). A tile goes to the creation place of a page this
// load serves; a page it hides draws no tile (there is no classic view). Tiles whose prerequisite does
// not hold (a computer in the realm) are left out.
import { useId } from 'react';
import { Link, SignText, Widget, compactFootprint, useCardFootprint, useStrings } from '@kit';
import strings from '../strings.en.json';
import { tilesFor, type TileDef, type TileId } from '../logic';
import { TILE_SIGN, useTargets } from './useTargets';
import s from './home.module.css';

type Resolved = TileDef & { href: string; asPage: boolean };

/** The visible one-line meaning of the four big tiles. */
const BODY = { bot: 'actions.bot.body', board: 'actions.board.body', script: 'actions.script.body', schedule: 'actions.schedule.body' } as const;
const bodyKey = (id: TileId) => (id in BODY ? BODY[id as keyof typeof BODY] : undefined);

function Tile({ tile }: { tile: Resolved }) {
  const t = useStrings(strings);
  const label = t(tile.asPage ? `actions.${tile.id}.page` : `actions.${tile.id}`);
  if (!tile.main) {
    return (
      <li>
        <Link variant="nav" className={s.touchLink} href={tile.href}>
          {label}
        </Link>
      </li>
    );
  }
  const body = bodyKey(tile.id);
  return (
    <li className={s.tileItem}>
      <Link variant="plain" className={s.tile} href={tile.href} data-tile={tile.id}>
        <SignText sign={{ pixel: TILE_SIGN[tile.id] }}>
          <span className={s.tileText}>
            <span className={s.tileName}>{label}</span>
            {body && <span className={s.tileBody}>{t(body)}</span>}
          </span>
        </SignText>
      </Link>
    </li>
  );
}

export function QuickActions({ hasComputer, title }: { hasComputer: boolean; title: string }) {
  const t = useStrings(strings);
  const targets = useTargets();
  const moreId = useId();
  // A theme's footprint (none in the default Hub): the compact form at s (the four tiles, no More) and xs (the first
  // move alone, its tile with its one-line meaning).
  const footprint = useCardFootprint();
  const compact = compactFootprint(footprint, 's');
  const tiles = tilesFor({ hasComputer }).flatMap((tile): Resolved[] => {
    const target = targets[tile.id];
    return target ? [{ ...tile, ...target }] : [];
  });
  const main = tiles.filter((x) => x.main);
  // Without a main tile (an empty realm) the card would be a title over a few links: the rail has those pages.
  if (main.length === 0) return null;
  const more = compact ? [] : tiles.filter((x) => !x.main);
  const shownMain = compact && footprint === 'xs' ? main.slice(0, 1) : main;
  return (
    <Widget size="s" title={title} tall={footprint === undefined}>
      <div className={s.quick} data-compact={compact ? footprint : undefined}>
        <ul className={s.tiles}>
          {shownMain.map((tile) => (
            <Tile key={tile.id} tile={tile} />
          ))}
        </ul>
        {more.length > 0 && (
          <div className={s.more}>
            <span id={moreId} className={s.moreLabel}>{t('actions.more')}</span>
            <ul className={s.moreList} aria-labelledby={moreId}>
              {more.map((tile) => (
                <Tile key={tile.id} tile={tile} />
              ))}
            </ul>
          </div>
        )}
      </div>
    </Widget>
  );
}
