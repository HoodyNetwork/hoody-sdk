// WhenPick: a day, a time, or both, chosen from a calendar or typed. The values are those of DateField ('YYYY-MM-DD' or ''), TimeField
// ('HH:MM', 24 hours, or '') and DateTimeField (epoch ms of this device's clock, or null), but never half a value: what doesn't read
// yet stays inside the window.
//   - DatePick: a press on a day chooses and closes. TimePick: an hour counts at once, a minute closes. DateTimePick: it counts with "Set".
//   - Left by a press elsewhere, a changed value that reads and may be chosen counts too. Escape leaves everything as it was.
//   - Keys: the arrows walk over the days, Page Up and Down over the months; a digit goes into the box above; Enter takes it.
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { type CalendarDate, getLocalTimeZone, isToday, parseDate } from '@internationalized/date';
import { Button as AriaButton, Calendar, CalendarCell, CalendarGrid, CalendarGridBody, CalendarGridHeader, CalendarHeaderCell, Heading } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import calendarWords from '../forms/DatePickButton.strings.en.json';
import { compose, dayOf, normalizeDate, partsOf, skippedTime } from '../forms/DateTimeField.pure';
import typedWords from '../forms/DateTimeField.strings.en.json';
import { isComposing } from '../forms/ime';
import { normalizeTime, stepTime, TIME } from '../forms/more.pure';
import { Icon } from '../icons';
import { hubLocale } from '../lang';
import { useMedia } from '../media';
import { afterFrames, useIsPhone } from '../overlays/shared';
import { useStrings } from '../strings';
import { PickShell, type PickFieldProps } from './PickShell';
import strings from './strings.en.json';
import s from './Pick.module.css';

interface WhenProps extends PickFieldProps {
  placeholder?: string | undefined;
  /** The value may be taken away again: "Clear" in the foot. */
  canClear?: boolean | undefined;
}

const two = (n: number) => String(n).padStart(2, '0');
const isDigit = (e: KeyboardEvent) => /^\d$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey;
const formats = new Map<string, Intl.DateTimeFormat>();
/** "Tue 5 Jan 2027", in the Hub's language. */
function dayWords(day: Date): string {
  const locale = hubLocale();
  let format = formats.get(locale);
  if (!format) formats.set(locale, (format = new Intl.DateTimeFormat(locale, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })));
  return format.format(day);
}
/** This device's time zone, short ("GMT+8"). */
function zoneWord(at: number): string {
  return new Intl.DateTimeFormat('en', { timeZoneName: 'short' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? '';
}
function calendarDay(text: string | undefined): CalendarDate | null {
  return text && dayOf(text) ? parseDate(text) : null;
}

const Field = ({ icon, name, bit, empty }: { icon: 'calendar' | 'clock'; name: string | undefined; bit?: string | undefined; empty: string }) => (
  <>
    <span className={cx(s.lead, s.quietMark)} aria-hidden="true"><Icon name={icon} size="sm" /></span>
    {name ? <span className={s.fieldName}><bdi>{name}</bdi></span> : <span className={s.placeholder}>{empty}</span>}{' '}
    {name && bit ? <span className={cx(s.bits, s.fieldBits)}><span className={s.bit}><bdi>{bit}</bdi></span></span> : null}
  </>
);

function Days({ value, min, max, onPick }: { value: string; min?: string | undefined; max?: string | undefined; onPick: (day: string) => void }) {
  const t = useStrings(calendarWords);
  const zone = getLocalTimeZone();
  const day = calendarDay(value);
  // A typed day brings its month along.
  const [month, setMonth] = useState<CalendarDate | null>(day);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (day) setMonth(day);
  }
  // At the first and the last month one of the two is off, and on again a month later.
  const back = useDisabledPressRef<HTMLButtonElement>();
  const on = useDisabledPressRef<HTMLButtonElement>();
  return (
    <Calendar aria-label={t('datepick.calendar')} value={day} {...(month ? { focusedValue: month } : {})} onFocusChange={(d) => setMonth(d as CalendarDate)} minValue={calendarDay(min)} maxValue={calendarDay(max)} onChange={(d) => onPick(d.toString())} className={s.calendar}>
      <div className={s.month}>
        <Heading className={s.monthName} />
        <AriaButton ref={back} slot="previous" className={s.iconButton} aria-label={t('datepick.previous')}><Icon name="chevron-left" size="sm" /></AriaButton>
        <AriaButton ref={on} slot="next" className={s.iconButton} aria-label={t('datepick.next')}><Icon name="chevron-right" size="sm" /></AriaButton>
      </div>
      {/* Arabic has no short names: its "short" ones are the whole words. */}
      <CalendarGrid className={s.days} weekdayStyle={hubLocale().startsWith('ar') ? 'narrow' : 'short'}>
        <CalendarGridHeader>{(d) => <CalendarHeaderCell className={s.weekday}>{d}</CalendarHeaderCell>}</CalendarGridHeader>
        <CalendarGridBody>{(date) => <CalendarCell date={date} className={s.day} data-today={isToday(date, zone) || undefined} />}</CalendarGridBody>
      </CalendarGrid>
    </Calendar>
  );
}

/** The first press into a filled box selects all of it, so that typing replaces the value: the box holds no more signs than
 *  one value has, and typing into a full one would do nothing. A second press sets the cursor, until the box is left.
 *  By the press and not by the focus: the time box has the focus from the start, and a digit typed on the calendar moves it
 *  here, where the next digit must not replace the first. */
function useWholeOnPress() {
  const pressed = useRef(false);
  return {
    // A press on text that is selected already (the time box, from the start) loses the selection only after the click: lose it now.
    down: (e: React.MouseEvent<HTMLInputElement>) => {
      const box = e.currentTarget;
      if (!pressed.current && box.selectionStart !== box.selectionEnd) box.setSelectionRange(0, 0);
    },
    press: (e: React.MouseEvent<HTMLInputElement>) => {
      const box = e.currentTarget;
      if (!pressed.current && box.selectionStart === box.selectionEnd) box.select();
      pressed.current = true;
    },
    left: () => { pressed.current = false; },
  };
}

/** The typed value above the calendar or the clock. `error` shows once Enter asked for a value that doesn't read. */
function Typed({ icon, label, value, onChange, onKeyDown, onLeave, placeholder, error, inputRef }: { icon: 'calendar' | 'clock'; label: string; value: string; onChange: (text: string) => void; onKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void; /** The box is left other than with Escape: what was typed counts if it reads. */ onLeave: () => void; placeholder: string; error?: string | undefined; inputRef: React.RefObject<HTMLInputElement | null> }) {
  const id = useId();
  const dropped = useRef(false);
  const whole = useWholeOnPress();
  return (
    <>
      <div className={s.find}>
        <Icon name={icon} size="sm" className={s.lens} />
        <input onMouseDown={whole.down} onClick={whole.press} ref={inputRef} className={cx(s.search, s.typed)} value={value} onChange={(e) => onChange(e.target.value)} onFocus={() => { dropped.current = false; }} onKeyDown={(e) => { if (e.key === 'Escape' && !isComposing(e)) dropped.current = true; onKeyDown(e); }} onBlur={() => { whole.left(); if (!dropped.current) onLeave(); }} placeholder={placeholder} aria-label={label} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-e` : undefined} inputMode="numeric" autoComplete="off" spellCheck={false} />
      </div>
      {error ? <p id={`${id}-e`} className={s.wrong} role="alert">{error}</p> : null}
    </>
  );
}

const onlyDate = (text: string) => text.replace(/[^\d-]/g, '').slice(0, 10);
const onlyTime = (text: string) => text.replace(/[^\d:]/g, '').slice(0, 5);
/** The open calendar takes the focus on its day, so that the arrows work at once. On a touch screen nothing moves. */
function useFocusDay(panel: React.RefObject<HTMLDivElement | null>) {
  const phone = useIsPhone();
  useEffect(() => afterFrames(() => {
    if (!phone) panel.current?.querySelector<HTMLElement>('td [tabindex="0"]')?.focus({ preventScroll: true });
  }), [panel, phone]);
}

// ── A day ─────────────────────────────────────────────

export interface DatePickProps extends WhenProps {
  /** 'YYYY-MM-DD', or '' for none. */
  value: string;
  onChange: (day: string) => void;
  /** First and last day that can be chosen ('YYYY-MM-DD'). */
  minValue?: string | undefined;
  maxValue?: string | undefined;
}

export function DatePick({ value, onChange, minValue, maxValue, placeholder, canClear, ...field }: DatePickProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const day = dayOf(value);
  return (
    <PickShell {...field} width="small" isOpen={open} onOpenChange={setOpen} field={<Field icon="calendar" name={day ? dayWords(day) : value || undefined} empty={placeholder ?? t('when.date')} />}>
      {(close) => <DatePanel value={value} min={minValue} max={maxValue} canClear={canClear} onType={(v) => { if (v !== value) onChange(v); }} onPick={(v) => { if (v !== value) onChange(v); close(); }} />}
    </PickShell>
  );
}

function DatePanel({ value, min, max, canClear, onType, onPick }: { value: string; min: string | undefined; max: string | undefined; canClear: boolean | undefined; /** Takes the day; the calendar stays. */ onType: (day: string) => void; onPick: (day: string) => void }) {
  const t = useStrings(strings);
  const tw = useStrings(typedWords);
  const [text, setText] = useState(value);
  const [asked, setAsked] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);
  useFocusDay(panel);
  const day = normalizeDate(text);
  const reads = !!dayOf(day);
  const early = reads && !!min && day < min;
  const late = reads && !!max && day > max;
  const today = partsOf(Date.now())[0];
  const typed = (next: string) => {
    setAsked(false);
    setText(onlyDate(next));
  };
  return (
    <div
      ref={panel}
      className={s.panel}
      onKeyDownCapture={(e) => {
        if (e.target === box.current || !isDigit(e)) return;
        e.preventDefault();
        e.stopPropagation();
        typed(e.key);
        box.current?.focus();
      }}
    >
      <Typed
        icon="calendar" inputRef={box} label={tw('dt.date')} placeholder={tw('dt.datePlaceholder')} value={text} onChange={typed}
        onLeave={() => { if (reads && !early && !late) onType(day); }}
        error={!asked ? undefined : !reads ? tw('dt.dateInvalid') : early ? t('when.early') : late ? t('when.late') : undefined}
        onKeyDown={(e) => {
          if (isComposing(e)) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            if (reads && !early && !late) onPick(day);
            else setAsked(true);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            panel.current?.querySelector<HTMLElement>('td [tabindex="0"]')?.focus();
          }
        }}
      />
      <Days value={reads ? day : ''} min={min} max={max} onPick={onPick} />
      <footer className={s.foot}>
        <button type="button" className={s.quiet} disabled={(!!min && today < min) || (!!max && today > max)} onClick={() => onPick(today)}>{t('when.today')}</button>
        {canClear ? <button type="button" className={cx(s.quiet, s.atEnd)} disabled={!value} onClick={() => onPick('')}>{t('clear')}</button> : null}
      </footer>
    </div>
  );
}

// ── A time ────────────────────────────────────────────

export interface TimePickProps extends WhenProps {
  /** 'HH:MM' (24 hours), or '' for none. */
  value: string;
  onChange: (time: string) => void;
  /** Minutes per press of the up and down keys in the box. */
  step?: number | undefined;
}

export function TimePick({ value, onChange, step = 15, placeholder, canClear, ...field }: TimePickProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  return (
    <PickShell {...field} width="small" isOpen={open} onOpenChange={setOpen} field={<Field icon="clock" name={value || undefined} empty={placeholder ?? t('when.time')} />}>
      {(close) => <TimePanel value={value} step={step} canClear={canClear} onChange={onChange} close={close} />}
    </PickShell>
  );
}

function TimePanel({ value, step, canClear, onChange, close }: { value: string; step: number; canClear: boolean | undefined; onChange: (time: string) => void; close: () => void }) {
  const t = useStrings(strings);
  const tw = useStrings(typedWords);
  const phone = useIsPhone();
  const mouse = useMedia('(pointer: fine)');
  const [text, setText] = useState(value);
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => afterFrames(() => {
    if (!phone && mouse) box.current?.select();
  }), [phone, mouse]);
  const time = normalizeTime(text);
  const read = TIME.exec(time);
  const set = (next: string) => {
    setAsked(false);
    setText(next);
    if (next !== value) onChange(next);
  };
  const take = () => {
    if (!read) return setAsked(true);
    set(time);
    close();
  };
  // The box is the keyboard's whole way (typing, up and down): the presses beside it are no stops of the Tab key.
  const press = (label: string, on: boolean, name: string, act: () => void): ReactNode => (
    <button key={label} type="button" tabIndex={-1} className={s.day} data-selected={on || undefined} aria-pressed={on} aria-label={name} onClick={act}>{label}</button>
  );
  return (
    <div className={s.panel}>
      <Typed
        icon="clock" inputRef={box} label={tw('dt.time')} placeholder={tw('dt.timePlaceholder')} value={text} error={asked && !read ? tw('dt.timeInvalid') : undefined}
        onChange={(v) => { setAsked(false); setText(onlyTime(v)); }}
        onLeave={() => { if (read) set(time); }}
        onKeyDown={(e) => {
          if (isComposing(e)) return;
          if (e.key === 'Enter') {
            e.preventDefault();
            take();
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            set(stepTime(text, step, e.key === 'ArrowUp' ? 1 : -1));
          }
        }}
      />
      <div className={s.clock}>
        <span className={s.clockHead}>{t('when.hour')}</span>
        <div role="group" aria-label={t('when.hour')} className={s.numbers}>{Array.from({ length: 24 }, (_, h) => press(two(h), read?.[1] === two(h), `${two(h)}:${read?.[2] ?? '00'}`, () => set(`${two(h)}:${read?.[2] ?? '00'}`)))}</div>
        <span className={s.clockHead}>{t('when.minute')}</span>
        <div role="group" aria-label={t('when.minute')} className={s.numbers}>{Array.from({ length: 12 }, (_, i) => press(two(i * 5), read?.[2] === two(i * 5), `${read?.[1] ?? '00'}:${two(i * 5)}`, () => { set(`${read?.[1] ?? '00'}:${two(i * 5)}`); close(); }))}</div>
      </div>
      <footer className={s.foot}>
        {canClear ? <button type="button" className={s.quiet} disabled={!value} onClick={() => { set(''); close(); }}>{t('clear')}</button> : null}
        <button type="button" className={cx(s.done, s.atEnd)} onClick={take}>{t('done')}</button>
      </footer>
    </div>
  );
}

// ── A day and a time ──────────────────────────────────

export interface DateTimePickProps extends WhenProps {
  /** Epoch ms, or null for none. */
  value: number | null;
  onChange: (ms: number | null) => void;
  /** First and last moment that can be chosen (epoch ms). */
  minValue?: number | null | undefined;
  maxValue?: number | null | undefined;
  step?: number | undefined;
  /** Moments worth one press, at the start side ("Tomorrow 09:00"): `at` in epoch ms. At most seven. */
  quick?: ReadonlyArray<{ label: string; at: number }> | undefined;
}

export function DateTimePick({ value, onChange, minValue, maxValue, step = 15, quick, placeholder, canClear, ...field }: DateTimePickProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  const known = value !== null && Number.isFinite(value) ? value : null;
  // What stands changed and valid in the open window: leaving it other than with Escape takes it, as "Set" does.
  const draft = useRef<number | null>(null);
  const turn = (next: boolean) => {
    const left = draft.current;
    draft.current = null;
    setOpen(next);
    if (!next && left !== null && left !== value) onChange(left);
  };
  return (
    <PickShell {...field} width={quick?.length ? 'two' : 'small'} isOpen={open} onOpenChange={turn} field={<Field icon="calendar" name={known === null ? undefined : dayWords(new Date(known))} bit={partsOf(known)[1]} empty={placeholder ?? t('when.both')} />}>
      {(close) => <BothPanel value={known} min={minValue ?? null} max={maxValue ?? null} step={step} quick={quick} canClear={canClear} draft={draft} onPick={(ms) => { draft.current = null; if (ms !== value) onChange(ms); close(); }} />}
    </PickShell>
  );
}

function BothPanel({ value, min, max, step, quick, canClear, draft, onPick }: { value: number | null; min: number | null; max: number | null; step: number; quick: DateTimePickProps['quick']; canClear: boolean | undefined; draft: React.RefObject<number | null>; onPick: (ms: number | null) => void }) {
  const t = useStrings(strings);
  const tw = useStrings(typedWords);
  const id = useId();
  const [first] = useState<[string, string]>(() => (value === null ? ['', '09:00'] : partsOf(value)));
  const [[date, time], setParts] = useState<[string, string]>(first);
  const [typing, setTyping] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const whole = useWholeOnPress();
  useFocusDay(panel);
  const day = normalizeDate(date);
  const clock = normalizeTime(time);
  const at = compose(day, clock);
  const timeBad = time !== '' && !TIME.test(clock);
  const error = skippedTime(day, clock) ? tw('dt.timeSkipped') : at === null ? undefined : min !== null && at < min ? t('when.early') : max !== null && at > max ? t('when.late') : undefined;
  const ready = at !== null && !error;
  const take = () => ready && onPick(at);
  // Compared by what is shown: a value with seconds is not "changed" by being opened.
  const changed = day !== first[0] || clock !== first[1];
  useEffect(() => {
    draft.current = ready && changed ? at : null;
  }, [draft, ready, changed, at]);
  useEffect(() => {
    const drop = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && !isComposing(e)) draft.current = null; };
    window.addEventListener('keydown', drop, true);
    return () => window.removeEventListener('keydown', drop, true);
  }, [draft]);
  return (
    <div ref={panel} className={s.panel}>
      <div className={s.both} data-quick={quick?.length ? true : undefined}>
        {quick?.length ? (
          <div className={s.quick} role="group" aria-label={t('when.quick')}>
            {quick.slice(0, 7).map((q) => <button key={q.label} type="button" className={s.row} aria-pressed={q.at === at} disabled={(min !== null && q.at < min) || (max !== null && q.at > max)} onClick={() => setParts(partsOf(q.at))}><span className={s.name}><bdi>{q.label}</bdi></span></button>)}
          </div>
        ) : null}
        <div>
          <Days value={dayOf(day) ? day : ''} min={min === null ? undefined : partsOf(min)[0]} max={max === null ? undefined : partsOf(max)[0]} onPick={(d) => setParts(([, was]) => [d, was])} />
          <div className={s.timeRow}>
            <label htmlFor={`${id}-t`}>{tw('dt.time')}</label>
            <input
              onMouseDown={whole.down} onClick={whole.press} id={`${id}-t`} className={s.timeBox} value={time} inputMode="numeric" autoComplete="off" spellCheck={false} placeholder={tw('dt.timePlaceholder')}
              aria-invalid={timeBad || !!error || undefined} aria-describedby={`${id}-z${error || timeBad ? ` ${id}-e` : ''}`}
              onChange={(e) => { const v = onlyTime(e.target.value); setParts(([d]) => [d, v]); }}
              onFocus={() => setTyping(true)}
              onBlur={() => { whole.left(); setTyping(false); setParts(([d, was]) => [d, normalizeTime(was)]); }}
              onKeyDown={(e) => {
                if (isComposing(e)) return;
                if (e.key === 'Enter') {
                  e.preventDefault();
                  take();
                } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                  e.preventDefault();
                  const dir = e.key === 'ArrowUp' ? 1 : -1;
                  setParts(([d, was]) => [d, stepTime(was, step, dir)]);
                }
              }}
            />
            <span id={`${id}-z`} className={s.zone}>{zoneWord(at ?? Date.now())}</span>
          </div>
          {/* One line high at all times: the window doesn't jump. */}
          <p id={`${id}-e`} className={s.wrong} role="status">{error ?? (timeBad && !typing ? tw('dt.timeInvalid') : '')}</p>
        </div>
      </div>
      <footer className={s.foot}>
        {canClear ? <button type="button" className={s.quiet} disabled={value === null} onClick={() => onPick(null)}>{t('clear')}</button> : null}
        <button type="button" className={cx(s.done, s.atEnd)} disabled={!ready} onClick={take}>{t('when.set')}</button>
      </footer>
    </div>
  );
}
