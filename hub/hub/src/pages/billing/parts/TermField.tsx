// A billing-term choice (Buy a plan's term, Change billing term's next term): each term by its name, with the offer it
// carries, and with the price its caller read for it (Change billing term: the switch quote's; the Buy drawer gives none,
// its amounts stand under the choice). Up to TERM_RADIO_MAX terms show as radios, more
// (and the terminal) as a Select. Buy a plan (`segments`) draws 2 to TERM_SEGMENTS_MAX terms as one segmented row, the
// offer as each segment's second line, so the term and the money under it sit together; a Select from one more.
import { type FormTile, FormTiles } from './FormTiles';
import { FormPick } from './FormPick';
import { RowNote, SegmentedControl, StatusPill, useFieldLock, useStrings } from '@kit';
import { type MutableRefObject, useEffect, useRef } from 'react';
import { termName, termOffer } from '../logic';
import type { BillingTerm } from '../types';
import strings from '../strings.en.json';
import { say } from './Bits';
import { TERM_RADIO_MAX, TERM_SEGMENTS_MAX } from './termPicker';

/** One choice: its term, and what to say beside its name (a Current or Scheduled mark); the offer is said by the field. */
export interface TermChoice {
  term: Pick<BillingTerm, 'termMonths' | 'freeMonths' | 'discountPercent'>;
  mark?: string | null;
  /** What the term costs, whole, as the API quoted it; none while it is not read. */
  price?: string | null;
  /** The API refused this term (no longer sold): shown off, marked "No longer offered", never chosen. */
  gone?: boolean;
}

export interface TermFieldProps {
  label: string;
  choices: readonly TermChoice[];
  value: number;
  onChange: (months: number) => void;
  /** Said under the field, the caller's own sentence (the Buy drawer: the term the choice was put back to after a
   *  refusal); none: nothing. The caller writes it, so a field that never says it holds no such text. */
  description?: string | undefined;
  /** Set to "move the focus to the choice shown" (the picked radio, or the Select's button). */
  focusRef?: MutableRefObject<(() => void) | null>;
  disabled: boolean;
  /** Buy a plan: a segmented row (the offer under each term's name) for 2 to TERM_SEGMENTS_MAX terms, else a Select.
   *  Without it the radios (Change billing term, whose Current and Scheduled marks read best beside each term). */
  segments?: boolean;
}

export function TermField({ label, choices, value, onChange, description, focusRef, disabled, segments = false }: TermFieldProps) {
  const t = useStrings(strings);
  // What a choice says beside its name: its mark and its offer, or that it is no longer offered.
  const wordsOf = (c: TermChoice): string[] => {
    if (c.gone) return [t('buy.termNoLonger')];
    const offer = termOffer(c.term);
    return [c.price, c.mark, offer ? say(t, offer) : null].filter((x): x is string => !!x);
  };
  const options = choices.map((c) => {
    const words = wordsOf(c);
    return { value: String(c.term.termMonths), label: say(t, termName(c.term.termMonths)), ...(words.length ? { description: words.join(' · ') } : {}), ...(c.gone ? { isDisabled: true } : {}) };
  });
  const look: 'segments' | 'radios' | 'select' = segments
    ? options.length >= 2 && options.length <= TERM_SEGMENTS_MAX
      ? 'segments'
      : 'select'
    : options.length <= TERM_RADIO_MAX
      ? 'radios'
      : 'select';
  const box = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  // A focus asked for while the field is still off (a refusal lands while the send still locks the form) waits until
  // it is on.
  const off = useFieldLock(disabled);
  const wantFocus = useRef(false);
  const focusNow = () => {
    const on = Array.from(box.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []).filter((r) => !r.disabled);
    // Segments: the chosen one (or, when the row fell back to a Select for want of room, that Select's button).
    const seg = box.current?.querySelector<HTMLElement>('[aria-checked="true"], [data-selected="true"]') ?? box.current?.querySelector<HTMLElement>('button:not([disabled])') ?? null;
    const el = look === 'radios' ? (on.find((r) => r.checked) ?? on[0]) : (trigger.current ?? seg);
    // The choice comes into view first (a refusal's Band sits at the top; the field may be below it), then takes focus.
    el?.scrollIntoView?.({ block: 'nearest' });
    el?.focus();
    // Taken when the document says so; a host without one (the terminal's nodes have no ownerDocument) took it with focus().
    const doc = el?.ownerDocument;
    wantFocus.current = !el || (!!doc && doc.activeElement !== el);
  };
  useEffect(() => {
    if (!focusRef) return;
    focusRef.current = focusNow;
    if (wantFocus.current && !off) focusNow();
  });
  useEffect(
    () => () => {
      if (focusRef) focusRef.current = null;
    },
    [focusRef],
  );
  const choose = (v: string) => {
    const m = Number(v);
    if (choices.some((c) => c.term.termMonths === m && !c.gone)) onChange(m);
  };
  if (look === 'segments')
    return (
      <div ref={box}>
        <SegmentedControl<string>
          label={label}
          showLabel
          fit="content"
          items={choices.map((c) => {
            const words = wordsOf(c);
            return { id: String(c.term.termMonths), label: say(t, termName(c.term.termMonths)), ...(words.length ? { badge: words.join(' · ') } : {}), ...(c.gone ? { isDisabled: true } : {}) };
          })}
          value={String(value)}
          onChange={choose}
          description={description}
          isDisabled={disabled}
        />
      </div>
    );
  const cardOptions: FormTile<string>[] = choices.map((c) => {
    const offer = c.gone ? null : termOffer(c.term);
    return {
      value: String(c.term.termMonths),
      name: say(t, termName(c.term.termMonths)),
      line: c.gone ? t('buy.termNoLonger') : [c.price, c.mark].filter(Boolean).join(' · ') || undefined,
      aside: offer ? { text: say(t, offer) } : undefined,
      cue: offer ? <StatusPill tone="ok" dot={false}>{say(t, offer)}</StatusPill> : undefined,
      isDisabled: c.gone,
    };
  });
  return look === 'radios' ? (
    <div ref={box}>
      <FormTiles<string> label={label} value={String(value)} onChange={choose} options={cardOptions} isDisabled={disabled} />
      {description && <RowNote>{description}</RowNote>}
    </div>
  ) : (
    <div ref={box}>
      <FormPick label={label} value={String(value)} onChange={choose} options={options} description={description} isDisabled={disabled} triggerRef={trigger} />
    </div>
  );
}
