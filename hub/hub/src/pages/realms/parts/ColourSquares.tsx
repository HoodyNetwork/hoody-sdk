// A realm's colour: one row of squares under one label. Each square says its colour's name.
import type { RealmColor } from '@core';
import { REALM_PALETTE } from '@core';
import type { CSSProperties } from 'react';
import { Label, Radio, RadioGroup } from 'react-aria-components';
import s from './realms.module.css';

export const realmStyle = (tint: RealmColor | ''): CSSProperties | undefined => (tint ? ({ ['--realm' as string]: `var(--hx-r-${tint})` } as CSSProperties) : undefined);

/** The square of a realm, beside its name. */
export const RealmSquare = ({ tint }: { tint: RealmColor | '' }) => <span className={s.square} style={realmStyle(tint)} aria-hidden="true" />;

export function ColourSquares({ label, value, onChange, labelOf, isDisabled = false }: { label: string; value: RealmColor; onChange: (c: RealmColor) => void; labelOf: (c: RealmColor) => string; isDisabled?: boolean }) {
  return (
    <RadioGroup className={s.colours} value={value} onChange={(v) => onChange(v as RealmColor)} isDisabled={isDisabled} orientation="horizontal">
      <Label className={s.coloursLabel}>{label}</Label>
      <div className={s.swatches}>
        {REALM_PALETTE.map((c) => <Radio key={c} value={c} aria-label={labelOf(c)} className={s.swatch} style={realmStyle(c)} />)}
      </div>
    </RadioGroup>
  );
}
