// CountTiles: up to four counts over a list, side by side ("23 Bots, on 2 computers", "2 Need you"). Each is a press that shows
// what it counts. No word is broken or cut at any width and in any language, and the tiles of a row are of one height.
// Use StatStrip for counts that press nothing, StatTile for one number in a card, FilterChips for filters without a count.
import { useId, type CSSProperties } from 'react';
import { Button } from '../controls/Button';
import { SoftRow } from '../controls/SoftRow';
import { SR_ONLY } from '../controls/SrOnly';
import { formatNumber } from '../format';
import { Icon, type IconName } from '../icons';
import { Row } from '../layouts/Stack';
import s from './CountTiles.module.css';

export interface CountTile {
  id: string;
  /** What is counted, in a word or three, shown after the count ("Need you"). */
  label: string;
  count: number;
  /** What a press does ("Show the Bots that need you"): the press's description for a screen reader. */
  does: string;
  icon: IconName;
  /** Only when what is counted is a good state in itself ("Working now"). */
  tone?: 'ok';
  /** A short fact beside it ("on 2 computers"); left out where the tiles are narrow. */
  note?: string;
  /** What it counts is what the list shows now. */
  isOn: boolean;
  onPress: () => void;
  isDisabled?: boolean;
  /** Why it is off, while `isDisabled` (Button's `disabledReason`). */
  disabledReason?: string;
}

export interface CountTilesProps {
  /** Accessible name of the row ("Summary"). */
  label: string;
  items: readonly CountTile[];
}

export function CountTiles({ label, items }: CountTilesProps) {
  const prefix = useId();
  return (
    <SoftRow as="dl" aria-label={label} className={s.tiles} style={{ '--tiles': items.length } as CSSProperties}>
      {items.map((x, i) => (
        <div key={x.id}>
          <dt id={`${prefix}-${i}`} className={SR_ONLY}>{x.does}</dt>
          <dd>
            <Row align="stretch">
              {/* Named by the words it shows, so voice control finds it by them; what a press does is its description. */}
              <Button literal fullWidth shrink wrap chip={false} variant="secondary" className={s.press} pressed={x.isOn}
                aria-describedby={`${prefix}-${i}`} onPress={x.onPress} isDisabled={x.isDisabled} disabledReason={x.disabledReason}>
                <span className={s.face}>
                  <Icon name={x.isOn ? 'check' : x.icon} tone={x.tone} />
                  <bdi className={s.count}>{formatNumber(x.count)}</bdi>{' '}
                  <bdi className={s.words}>{x.label}</bdi>{' '}
                  {x.note && <bdi className={s.note}>{x.note}</bdi>}
                </span>
              </Button>
            </Row>
          </dd>
        </div>
      ))}
    </SoftRow>
  );
}
