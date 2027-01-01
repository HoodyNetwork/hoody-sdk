// ColorPick: a colour: the ready ones, any other from the field and the hue below them, or a typed code. Values as ColorPicker's:
// '#RRGGBB' in capitals, '' for none. Every change counts at once. The browser's own colour window never opens.
import { useRef, useState } from 'react';
import { type Color, ColorArea, ColorSlider, ColorThumb, parseColor, Radio, RadioGroup, SliderTrack } from 'react-aria-components';
import { BareButton } from '../controls/BareButton';
import { cx } from '../controls/Button';
import { PRESET_COLORS } from '../forms/ColorPicker.pure';
import colorWords from '../forms/ColorPicker.strings.en.json';
import { normalizeHexColor } from '../forms/hexColor';
import { isComposing, isOwnEnter } from '../forms/ime';
import { useStrings } from '../strings';
import { PickShell, type PickFieldProps } from './PickShell';
import strings from './strings.en.json';
import s from './Pick.module.css';

export interface ColorPickProps extends PickFieldProps {
  /** '#RRGGBB', or '' for none; other text (`accepts`) shows as it is. */
  value: string;
  onChange: (value: string) => void;
  /** The ready colours; the API's palette unless given. */
  presets?: readonly string[] | undefined;
  /** Typed text that is no hex code but the caller takes (a CSS colour name). */
  accepts?: ((text: string) => boolean) | undefined;
  placeholder?: string | undefined;
  canClear?: boolean | undefined;
}

/** Where the field and the hue stand while there is no colour yet. */
const START = PRESET_COLORS[1];
const toColor = (hex: string | null) => parseColor(hex ?? START).toFormat('hsb');
const toHex = (c: Color) => c.toString('hex').toUpperCase();

export function ColorPick({ value, onChange, presets = PRESET_COLORS, accepts, placeholder, canClear, ...field }: ColorPickProps) {
  const t = useStrings(strings);
  const names = useColorNames();
  const [open, setOpen] = useState(false);
  const hex = normalizeHexColor(value);
  const drawn = hex ?? (value && accepts?.(value) ? value : undefined);
  const name = hex ? names(hex) : value;
  return (
    <PickShell
      {...field} width="small" isOpen={open} onOpenChange={setOpen}
      field={value ? (
        <>
          <span className={s.lead} aria-hidden="true"><span className={s.square} style={drawn ? { backgroundColor: drawn } : undefined} /></span>
          <span className={s.fieldName}><bdi>{name}</bdi></span>{' '}
          {hex && name !== hex ? <span className={cx(s.bits, s.fieldBits)}><span className={cx(s.bit, s.mono)}><bdi>{hex}</bdi></span></span> : null}
        </>
      ) : <span className={s.placeholder}>{placeholder ?? t('color.pick')}</span>}
    >
      {(close) => <ColorPanel label={field.label} value={value} presets={presets} accepts={accepts} canClear={canClear} onChange={onChange} close={close} />}
    </PickShell>
  );
}

/** A ready colour's name in the Hub's language, any other's code. */
function useColorNames() {
  const t = useStrings(colorWords) as (key: string) => string;
  return (hex: string) => (`cp.c.${hex.slice(1)}` in colorWords ? t(`cp.c.${hex.slice(1)}`) : hex);
}

function ColorPanel({ label, value, presets, accepts, canClear, onChange, close }: { label: string; value: string; presets: readonly string[]; accepts: ColorPickProps['accepts']; canClear: boolean | undefined; onChange: (value: string) => void; close: () => void }) {
  const t = useStrings(strings);
  const tw = useStrings(colorWords);
  const names = useColorNames();
  const hex = normalizeHexColor(value);
  // The field keeps its own colour: black and white have no hue, and would throw the slider back to red.
  const [own, setOwn] = useState(() => toColor(hex));
  const [text, setText] = useState(value);
  const [asked, setAsked] = useState(false);
  const dropped = useRef(false);
  const set = (next: string, color?: Color) => {
    const code = normalizeHexColor(next);
    if (code) setOwn(color ?? toColor(code));
    setText(code ?? next);
    setAsked(false);
    if ((code ?? next) !== value) onChange(code ?? next);
  };
  const reads = normalizeHexColor(text) ?? (accepts?.(text.trim()) ? text.trim() : null);
  const take = () => {
    if (text.trim() && !reads) return setAsked(true);
    if (reads) set(reads);
    close();
  };
  const slide = (c: Color) => set(toHex(c), c.toFormat('hsb'));
  return (
    <div className={s.panel}>
      <div className={s.colors}>
        <RadioGroup aria-label={label} orientation="horizontal" value={hex && presets.some((p) => normalizeHexColor(p) === hex) ? hex : null} onChange={(v) => set(v)} className={s.ready}>
          {presets.map((p) => {
            const c = normalizeHexColor(p) ?? p;
            return <Radio key={c} value={c} aria-label={names(c)} className={s.ready1}><span style={{ backgroundColor: c }} aria-hidden="true" /></Radio>;
          })}
        </RadioGroup>
        <ColorArea aria-label={tw('cp.any')} value={own} onChange={slide} colorSpace="hsb" xChannel="saturation" yChannel="brightness" className={s.area}><ColorThumb className={s.thumb} /></ColorArea>
        <ColorSlider aria-label={t('color.hue')} value={own} onChange={slide} colorSpace="hsb" channel="hue" className={s.hue}><SliderTrack className={s.hueTrack}><ColorThumb className={s.thumb} /></SliderTrack></ColorSlider>
        <label className={s.code}>
          <span>{tw('cp.hex')}</span>
          <input
            className={cx(s.timeBox, s.mono)} value={text} placeholder={tw('cp.hexPlaceholder')} autoComplete="off" spellCheck={false} aria-invalid={(asked && !reads) || undefined}
            onChange={(e) => {
              setAsked(false);
              setText(e.target.value);
              const code = normalizeHexColor(e.target.value);
              // Six digits are a whole colour; three may still be on the way to six.
              if (code && e.target.value.trim().replace('#', '').length === 6) set(code);
            }}
            // Left other than with Escape, what was typed counts if it reads.
            onFocus={() => { dropped.current = false; }}
            onBlur={() => { if (!dropped.current && reads) set(reads); }}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && !isComposing(e)) dropped.current = true;
              if (!isOwnEnter(e)) return;
              e.preventDefault();
              take();
            }}
          />
        </label>
        {asked && !reads ? <p className={s.wrong} role="alert">{tw('cp.hexInvalid')}</p> : null}
      </div>
      <footer className={s.foot}>
        {canClear ? <BareButton className={s.quiet} disabled={!value} onClick={() => { set(''); close(); }}>{t('clear')}</BareButton> : null}
        <button type="button" className={cx(s.done, s.atEnd)} onClick={take}>{t('done')}</button>
      </footer>
    </div>
  );
}
