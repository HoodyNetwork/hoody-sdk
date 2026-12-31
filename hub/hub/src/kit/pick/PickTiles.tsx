// PickTiles: 2 to 5 choices worth seeing at once, one picked. The whole tile is the button: no dot. It takes RadioGroup's options as
// they are. More choices, or none worth comparing: PlainPick.
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import { Radio, RadioGroup } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useFieldLock } from '../forms/lock';
import type { Option } from '../forms/more.pure';
import { Icon } from '../icons';
import { MenuSign } from '../overlays/MenuSign';
import { PixelSign, type PixelSignName } from '../PixelSign';
import { PickSquare } from './things';
import s from './Pick.module.css';

export interface PickTile<V extends string = string> extends Option<V> {
  /** A pixel sign of 32 px before the words, for a choice that leads a page or a window. */
  sign?: PixelSignName;
  /** Anything else before the words, 20 px (a provider's sign, a Bot's face). */
  mark?: ReactNode;
  /** Shown, not pickable, and says why. */
  disabledReason?: string;
}

export interface PickTilesProps<V extends string> {
  /** The group's spoken name; the drawn label is yours (or PickField's). */
  label: string;
  options: readonly PickTile<V>[];
  value: V | undefined;
  onChange: (value: V) => void;
  /** All in one column, for a narrow place or long sentences. */
  stacked?: boolean | undefined;
  isDisabled?: boolean | undefined;
  isInvalid?: boolean | undefined;
  'aria-describedby'?: string | undefined;
  className?: string | undefined;
}

/** The arrows change the choice everywhere in the group; the fields a choice brings along keep theirs. */
const keepArrows = (e: KeyboardEvent) => {
  if (e.key.startsWith('Arrow')) e.stopPropagation();
};

export function PickTiles<V extends string>({ label, options, value, onChange, stacked, isDisabled, isInvalid, className, 'aria-describedby': describedBy }: PickTilesProps<V>) {
  const locked = useFieldLock(isDisabled);
  const words = options.some((o) => o.description || o.disabledReason || o.aside || o.sign);
  const open = options.find((o) => o.value === value);
  return (
    <RadioGroup
      aria-label={label}
      {...(describedBy ? { 'aria-describedby': describedBy } : {})}
      value={value ?? null}
      onChange={(v) => onChange(v as V)}
      isDisabled={locked}
      isInvalid={!!isInvalid}
      validationBehavior="aria"
      orientation={stacked ? 'vertical' : 'horizontal'}
      className={cx(s.pick, s.tiles, className)}
      data-words={words || undefined}
      data-stacked={stacked || undefined}
      style={{ ['--pk-tiles' as string]: options.length } as CSSProperties}
    >
      {options.map((o) => {
        const lead = o.sign ? <PixelSign name={o.sign} size={32} /> : o.mark ?? (o.icon ? <MenuSign icon={o.icon} /> : o.swatch?.length ? <span className={s.swatches}>{o.swatch.slice(0, 3).map((c, i) => <PickSquare key={i} color={c} />)}</span> : null);
        return (
          <Radio key={o.value} value={o.value} isDisabled={!!o.isDisabled || !!o.disabledReason} className={s.tile}>
            {lead ? <span className={s.tileLead} aria-hidden="true">{lead}</span> : null}
            <span className={s.tileWords}>
              <span className={s.tileName}>{o.label}</span>{' '}
              {o.aside ? <span className={s.tileAside}>{o.aside.text}{o.aside.tag ? <b> {o.aside.tag}</b> : null}</span> : null}{' '}
              {o.disabledReason ? <span className={s.reason}>{o.disabledReason}</span> : o.description ? <span className={s.line}>{o.description}</span> : null}
            </span>
            <span className={s.tileCheck} aria-hidden="true"><Icon name="check" size="sm" /></span>
          </Radio>
        );
      })}
      {open?.reveal ? (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- only keeps the arrow keys from the group; the fields inside take them
        <div role="group" aria-label={open.label} className={s.tileReveal} onKeyDown={keepArrows}>{open.reveal}</div>
      ) : null}
    </RadioGroup>
  );
}
