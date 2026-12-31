// ComputerPicker: the kit's one control for picking a computer. A trigger that shows
// the picked computer (its letter in its colour, flag, name, realm), opening PickerPanel in single mode in a Popover (a sheet on a
// phone) with search and keyboard. The popover is wide (up to 640px, never past the screen) and each row is the Hub's one
// computer row (data/ComputerRow): letter, name, where it runs (its server's name), then realm and state at the end.
//
// Contract:
//   - `computers` undefined means still loading; the caller's rows are the truth (never the shell's list). `value`
//     in, `onChange` out: the picker keeps no pick of its own and never touches the shell's current computer, so a
//     pane or a form picks its own.
//   - Picking the row already picked, or closing, changes nothing. A row with `disabledReason` is shown, says why,
//     and never reaches onChange.
//   - Every row draws its state in words, running included, with the dot of ComputerStatePill (the dot is never the only
//     sign). The trigger has no room for it: there the word is read with the name.
//   - Order: the shell's current realm first, then the other realms by first appearance, each under its heading
//     when there is more than one, running computers first in each. Computers in a failed or unknown state
//     (`stateKind` 'attention') sit last in a "Not running (N)" group that starts folded; search reaches them too.
//     A row under its realm's heading draws no realm of its own (the heading names it); the realm stays in the row's
//     text for assistive tech. Every other row draws its realm chip.
//   - In a toolbar the trigger is the letter and the name. Its realm is drawn only where it says something new: not
//     while the top bar names that very realm (from 1024 px on). The trigger's tooltip and its spoken name keep it.
//   - A value not among the rows (not listed yet, or gone) shows `placeholder` on the trigger, never a stale name.
//   - Loading (no rows, no error) disables the trigger; a failed read never does: the trigger says so and opens the
//     panel's error with Try again. Disabled (or a saving kit form's lock) also stops a pick from a panel already open.
//   - `more`: `computers` is only the first part of the caller's list; the panel says what is known about the rest, and
//     never "no match" for a computer it may not have read yet (PickerPanel).
import { useId, type ReactElement, type ReactNode, type Ref } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import b from '../forms/fieldBox.module.css';
import { fieldWidthClass, type FieldWidth } from '../forms/fields';
import { useFieldLock } from '../forms/lock';
import { FRAME_FIXED } from '../geometry/frame';
import { ComputerLetter, ComputerStatePill, useComputerStateWord } from '../data/ComputerRow';
import { StatusPill, type RealmColor } from '../data/Display';
import { computerColor, type ComputerShownState } from '@core';
import { Icon } from '../icons';
import { labelInNameProps } from '../labelInName';
import { useMedia } from '../media';
import { Popover, type PopoverWidth } from '../overlays/Popover';
import { useComputerLight, useShellData } from '../../shell/context';
import { useStrings } from '../strings';
import { AddRow, type PickerAdd } from './AddRow';
import { PickerPanel, type ListMore, type PickerItem } from './PickerPanel';
import { arrangeComputers, kindOf, PARKED } from './ComputerPicker.pure';
import { usePickerField } from './PickerField';
import strings from './ComputerPicker.strings.en.json';

export { arrangeComputers } from './ComputerPicker.pure';
import s from './ComputerPicker.module.css';
import { CountryFlag } from '../controls/CountryFlag';
import { flagged } from '../format';

export interface ComputerChoice {
  /** The value that goes in and out (a computer id or the caller's handle for it). */
  id: string;
  /** The computer's own id, where `id` is a handle: by it the row says when the computer gives no answer. */
  computer?: string;
  name: string;
  /** `id`: for the way to its page, where two realms may have one name. */
  realm?: { id?: string; name: string; color?: RealmColor };
  /** Its server's id, for the way to that server's page. Never shown. */
  serverId?: string;
  /** The computer's colour as the API keeps it: drawn only through ComputerMark, which normalises it, so an
   *  invalid value draws no mark. */
  color?: string;
  /** Fallback for grouping when stateKind is absent. */
  running?: boolean;
  /** The state every computer row shows (core computerShownState); the picker words and colours it itself. */
  shown?: ComputerShownState;
  /** The state as words, already in the page's language ("Running", "Stopped"): what the search and a screen reader
   *  take, and what a row without `shown` draws. */
  state?: string;
  /** What the state is, for the order: 'attention' (failed or not known) goes to the folded "Not running" group.
   *  Without it a row counts as running or stopped by `running`. */
  stateKind?: 'running' | 'stopped' | 'starting' | 'attention';
  /** Where it runs ("Singapore · sg-2"). */
  place?: string;
  /** City alone when place also names a server. The whole place remains searchable. */
  city?: string;
  /** A regional indicator flag (kit countryFlag). */
  flag?: string;
  /** Shown, but not pickable, and says why. */
  disabledReason?: string;
}

export interface ComputerPickerProps {
  /** What the picker is for ("Computer for the left pane"): the list's name, and the trigger's after the words it shows. */
  label: string;
  /** Computers available for selection. */
  computers: readonly ComputerChoice[] | undefined;
  /** Current controlled value. */
  value: string | undefined;
  /** Receive the next value after a user edit. */
  onChange: (id: string) => void;
  /** The trigger's text with no computer picked. */
  placeholder?: string;
  /** The list could not be read: the panel shows it with Try again; rows already read stay. */
  status?: { error: unknown; onRetry?: () => void };
  /** What `computers` leaves out of the caller's list. */
  more?: ListMore | undefined;
  /** The panel's last line "New computer" (AddRow; pages/computers/links.ts useNewComputer gives it). */
  add?: PickerAdd | undefined;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** 'toolbar': the trigger is a toolbar control (`--tb-ctl-h`: 40, or 32 inside a `data-tb-size="32"` scope; 44 on a
   *  coarse pointer), as the Files rail asks. 'md' (default) is a field (`--ctl-h-md`). */
  size?: 'md' | 'toolbar';
  /** In a bar that wraps: a long name is cut before the bar takes another line, and the picker takes the free room up to
   *  its whole name (web only: a terminal bar shares its line by itself). */
  givesWay?: boolean;
}

// ── Shared pieces (ProjectPicker and ProgramPicker build on them) ────────────────────────────────

export interface PickerTriggerProps {
  /** What the trigger is for ("Computer in the Left pane"), never the pick. The accessible name is the shown words
   *  (the text, the tail, the spoken state), then this label (WCAG 2.5.3 Label in Name); inside a PickerField the
   *  field's visible label takes its place. */
  label: string;
  /** A decorative mark before the text (a state dot, a flag). */
  lead?: ReactNode;
  /** What is picked, or the placeholder / loading words. */
  text: ReactNode;
  /** `text` is a placeholder (nothing picked): drawn faint. */
  placeholder?: boolean;
  /** Words for assistive tech only, read after the text and the tail (a state the lead shows as a dot). */
  spoken?: string;
  /** A short tail after the text (a realm chip); never cut, the text gives way first. */
  tail?: ReactNode;
  /** The whole words behind the text, shown while the pointer rests on it: a toolbar may cut the text. */
  tip?: string;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** Requested width within the available space. */
  width?: FieldWidth;
  /** The button itself, so a page can focus it without searching the DOM. */
  triggerRef?: Ref<HTMLButtonElement>;
}

/** The kit's field-sized picker trigger: a pressable for a Popover, with a caret. Use it as PickerPopover's trigger. */
export function PickerTrigger({ label, lead, text, placeholder, spoken, tail, tip, isDisabled, className, width, triggerRef }: PickerTriggerProps) {
  const textId = useId();
  const selfId = useId();
  // The name starts with the words the trigger shows (the pick, its realm, its state), then says what it is for: the
  // PickerField's visible label inside one, else `label`, read from the trigger's own aria-label through its own id
  // (so the label is spoken, never drawn). The field's description and error describe it.
  const field = usePickerField();
  // The trigger is disabled while its rows load (and by a form's lock) and enabled in place.
  const pressRef = useDisabledPressRef(triggerRef);
  return (
    <AriaButton
      ref={pressRef}
      id={selfId}
      className={cx(b.box, s.trigger, fieldWidthClass(width), className)}
      {...labelInNameProps({ shownId: textId, selfId, label, labelId: field?.labelId })}
      aria-describedby={field?.describedBy}
      data-invalid={field?.invalid || undefined}
      data-tail={tail ? '' : undefined}
      isDisabled={isDisabled}
    >
      {lead}
      <span id={textId} className={s.text} title={tip}>
        {/* Its own direction: a long English name on an Arabic page is cut at its end, not at its start. */}
        <span className={cx(s.name, placeholder && s.placeholder)} dir="auto">{text}</span>
        {/* Spaces between the parts keep their words apart in the text tools read (Label in Name); a flex box draws none.
            The spoken state comes after the tail, so the drawn words (text, then tail) stay together at the name's start. */}
        {tail ? <>{' '}{tail}</> : null}
        {spoken ? <>{' '}<span className={s.srOnly}>{spoken}</span></> : null}
      </span>
      <Icon name="chevron-down" size="sm" className={s.caret} />
    </AriaButton>
  );
}

/** A picker's popover: the kit Popover at picker width (or another), a sheet on a phone. `children` gets `close`. */
export function PickerPopover({ trigger, label, width = 'picker', children }: { trigger: ReactElement; label: string; width?: PopoverWidth; children: (close: () => void) => ReactNode }) {
  return (
    <Popover trigger={trigger} label={label} width={width} phone="sheet">
      {children}
    </Popover>
  );
}

/** A realm's colour square and name, as a picker trigger's tail or anywhere a realm is named in one line. */
export function RealmChip({ realm }: { realm: { name: string; color?: RealmColor } }) {
  return (
    <span className={s.realm}>
      <span className={s.realmSquare} style={realm.color ? { background: `var(--hx-r-${realm.color})` } : undefined} aria-hidden="true" />
      <span className={s.realmName}>{realm.name}</span>
    </span>
  );
}

/** A kit realm colour named as its CSS variable ('var(--hx-r-teal)'), the one non-hex form a ColourSquare draws. */
const REALM_VAR = /^var\(--hx-r-(?:blue|green|orange|pink|purple|red|teal|yellow)\)$/;

/** A small square in a project's own colour, or nothing without one. The square normalises what it is given (a sink
 *  never trusts its caller): a hex colour through computerColor, or a kit realm colour variable, and only that reaches
 *  the style, as backgroundColor; any other value (a url(), a gradient, a list) draws nothing. Its own piece so the
 *  terminal (ComputerPicker.term.tsx) draws a swatch: the colour is an inline style, which draws nothing there. */
export function ColourSquare({ color }: { color?: string }) {
  const c = color !== undefined && REALM_VAR.test(color) ? color : computerColor({ color });
  return c ? <span className={s.realmSquare} style={{ backgroundColor: c }} aria-hidden="true" /> : null;
}

/** The trigger's lead: the picked computer's letter in its colour, then its country (the trigger draws no place). In a
 *  toolbar the letter alone: the bar keeps to one line, and the list the trigger opens shows the country. */
function Lead({ c, toolbar }: { c: ComputerChoice; toolbar: boolean }) {
  return (
    <span className={s.lead} aria-hidden="true">
      <ComputerLetter name={c.name} color={c.color} />
      {c.flag && !toolbar ? <CountryFlag code={c.flag} computer={c.id} className={s.flag} /> : null}
    </span>
  );
}

/** A row's end: its realm, then its state in words. The realm of a row under its realm's heading (`underRealm`, where
 *  the heading already shows it) is only read, not drawn. */
function Aside({ c, underRealm, states }: { c: ComputerChoice; underRealm?: boolean; states: readonly string[] }) {
  return (
    <>
      {c.realm ? <>{underRealm ? <span className={s.srOnly}>{c.realm.name}</span> : <RealmChip realm={c.realm} />}</> : null}
      {' '}
      {c.shown ? <ComputerStatePill state={c.shown} id={c.computer ?? c.id} columnLabels={states} /> :
        c.state ? <StatusPill tone={kindOf(c) === 'running' ? 'ok' : 'neutral'} dot columnLabels={states}>{c.state}</StatusPill> : null}
    </>
  );
}

/** Pick a computer by name, location, state or realm without changing the shell selection. */
export function ComputerPicker({ label, computers, value, onChange, placeholder, status, more, add, isDisabled: disabledProp, className, size = 'md', givesWay }: ComputerPickerProps) {
  const t = useStrings(strings);
  const isDisabled = useFieldLock(disabledProp);
  const failed = !!status?.error;
  const shell = useShellData();
  const shownRealm = shell.realms.find((r) => r.id === shell.realmId);
  const current = shownRealm?.name;
  const picked = computers?.find((c) => c.id === value);
  const realm = picked?.realm;
  // The top bar names the chosen realm in words from this width on (shell/Switchers); a computer of another realm, or
  // one picked under All realms, keeps its realm in the trigger.
  const topBarNames = useMedia(`(width >= ${FRAME_FIXED.realmNamedFrom}px)`);
  // With a mouse the list opens ready to type in. On a touch screen the keyboard would cover it: a tap on the box asks for that.
  const mouse = useMedia('(pointer: fine)');
  const repeats = size === 'toolbar' && topBarNames && realm !== undefined && realm.name === current && realm.color === shownRealm?.color;
  const words = { notRunning: t('notRunning'), noRealm: t('noRealm') };
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const wordOf = (c: ComputerChoice) => (c.shown ? word(lightOf(c.shown, c.computer ?? c.id)) : c.state);
  // The widest word of this list keeps its room in every row, so the places before it end in one line.
  const states = [...new Set((computers ?? []).map(wordOf).filter((w): w is string => !!w))];
  const items: PickerItem[] | undefined = computers && arrangeComputers(computers, current, words).map(({ c, group, groupLabel, underRealm }) => ({
    id: c.id,
    label: c.name,
    // Where it runs, its server's name included: a person who picks between computers always sees it.
    ...(c.place ? { note: flagged(c.flag, c.place) } : {}),
    aside: <Aside c={c} underRealm={underRealm} states={states} />,
    keywords: [c.place, c.realm?.name, wordOf(c)].filter((w): w is string => !!w),
    ...(group ? { group, groupLabel } : {}),
    lead: <ComputerLetter name={c.name} color={c.color} />,
    isDisabled: !!c.disabledReason,
    disabledReason: c.disabledReason,
  }));
  const trigger = (
    <PickerTrigger
      label={label}
      className={cx(size === 'toolbar' && s.toolbar, givesWay && s.givesWay, className)}
      isDisabled={isDisabled || (!computers && !failed)}
      lead={picked ? <Lead c={picked} toolbar={size === 'toolbar'} /> : undefined}
      text={picked ? picked.name : !computers ? t(failed ? 'failed' : 'loading') : placeholder ?? t('placeholder')}
      placeholder={!picked}
      spoken={picked && ([repeats ? realm.name : undefined, wordOf(picked)].filter(Boolean).join(' ') || undefined)}
      tail={realm && !repeats ? <RealmChip realm={realm} /> : undefined}
      tip={picked && size === 'toolbar' ? [picked.name, realm?.name].filter(Boolean).join(' · ') : undefined}
    />
  );
  return (
    <PickerPopover trigger={trigger} label={label} width="wide">
      {(close) => (
        <PickerPanel
          label={label}
          items={items}
          mode="single"
          isDisabled={isDisabled}
          value={picked ? [picked.id] : []}
          searchable
          searchFirst={mouse}
          searchLabel={t('search')}
          emptyText={t('empty')}
          collapsible={[PARKED]}
          keepOrder
          status={status?.error ? { error: status.error, onRetry: status.onRetry, title: t('failed') } : undefined}
          more={more}
          {...(add ? { renderCreate: () => <AddRow add={add} close={close} isDisabled={isDisabled} /> } : {})}
          onChange={(ids) => {
            const id = ids[0];
            if (isDisabled) return;
            if (id !== undefined && id !== picked?.id) onChange(id);
            close();
          }}
        />
      )}
    </PickerPopover>
  );
}
