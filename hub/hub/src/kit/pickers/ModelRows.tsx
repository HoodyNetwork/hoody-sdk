// ModelRows: the models a form offers, as one list. Every row is a model by its own name with one small mark for where it comes
// from; what the chosen one still needs (a sign-in) stands right under it, in the same row. "More models" leads to the one
// picker, which has them all. The rows are planRows.formRows over the caller's own evidence: nothing is read here.
//
// Contract:
//   - The arrow keys only move between the rows; Enter, Space or a press chooses. A radio group of its own chooses as it moves, and
//     walking past a plan's model would start its sign-in.
//   - While the models are read, Hoody Free, Claude, Gemini and ChatGPT stand there.
//   - A row with `why` is never chosen: a press puts the reason in place of its small line, and has the computer read again
//     (`onLook`) where it could not be read; meanwhile (`looking`) the line says "Checking". The focus stays on the row, so the
//     reason is also said in a live region.
//   - A press on Claude, Gemini or ChatGPT before the computer was read is not lost: it is remembered by that name, for this list
//     only, and counts as a press once the read says what the name stands for (planRows RowOf). Where that is several models, they
//     stand there to pick from. Another press, or a read that fails, ends it. `onEarly` tells the caller that a press waits.
//   - How hard the chosen model thinks (`think`) stands in its own row, under what that row needs, and in no other row.
import { hostEnv } from '@core';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { hasLevelLine, ThinkLevelLine, type ThinkLevelLineProps } from '../agent/ThinkLevel';
import { TextButton } from '../controls/Link';
import { SrOnly } from '../data/Display';
import { ChoiceCards } from '../forms/ChoiceCards';
import { StatusLine } from '../states/StatusLine';
import { Stack } from '../layouts/Stack';
import { useStrings } from '../strings';
import type { FormRow, RowOf } from './planRows';
import { radiosMoveOnly } from './radioKeys';
import type { PlanNaming } from './usePlanNaming';
import strings from './ModelPick.strings.en.json';
import s from './ModelRows.module.css';

/** What is said above the rows while a plan or a provider pressed by its plain name is connected and no model of it is picked: its
 *  models stand there (`pick` after a sign-in, `pickKey` after a key), are being read, or were not named (`noneNamed`: its own
 *  row is not the chosen one then, so that a press on it counts). `gone`: the one chosen before (`missing`, by its name) is not
 *  among them. */
export interface RowPick { name: string; say: 'pick' | 'pickKey' | 'reading' | 'noneNamed' | 'gone'; missing?: string }

/** The words for a plan, by what usePlanNaming says of it. */
export const planPick = (name: string, naming: PlanNaming | null): RowPick | undefined =>
  (naming === null ? undefined : { name, say: naming === 'named' ? 'pick' : naming === 'reading' ? 'reading' : 'noneNamed' });

/** The one row that stands for Claude, Gemini or ChatGPT by its plain name: before the read, and after it while no model of it is named.
 *  It stays the same element across the read, so a press or the focus just then is not lost. Never a model that a key pays. */
const plainRow = (rows: readonly FormRow[], r: FormRow): boolean =>
  r.of !== undefined && r.label === r.of.name && (r.why !== undefined || r.connect !== undefined || r.mark !== 'key')
  && rows.find((x) => x.of?.provider === r.of?.provider) === r;

export interface ModelRowsProps {
  /** Accessible name of the list. */
  label: string;
  /** planRows.formRows of the caller's evidence. */
  rows: readonly FormRow[];
  /** The models are being read: the plain rows stand there, "More models" does not yet. */
  loading?: boolean;
  /** The spec in use. */
  value: string;
  /** A row was chosen (see the contract). */
  onPick: (spec: string) => void;
  /** Nothing of a connected plan or provider is picked yet: said above the rows. */
  status?: RowPick;
  /** What the chosen row still needs, drawn inside it. */
  under?: ReactNode;
  /** The plan whose sign-in goes on, or is done, in the row in use (usePlanStep): the row says whose plan it is, never "Sign in". What
   *  goes on is said once, in `under`. */
  step?: 'claude' | 'antigravity';
  /** How hard the model in use thinks: a line in its row. Absent, null, without levels, or while a `step` goes on there: no line. */
  think?: ThinkLevelLineProps | null | undefined;
  /** The provider that is being connected in `under` (RowSetup): until the caller takes it away the row stays the same element, also when
   *  the read that says "connected" gives it a model's own name, for what stands in it still has to say that the model is ready. */
  setupOf?: string;
  /** Opens the one picker; absent draws no such row. */
  onMore?: () => void;
  /** Reads the computer again: a press on a row that could not be read. */
  onLook?: () => void;
  /** The computer is being read again. */
  looking?: boolean;
  /** The name of a row that was pressed before the read, while no model comes of it yet (the read is out, or the person is to pick
   *  one of several); null once that is over. What the caller holds meanwhile is not what the person chose last. */
  onEarly?: (name: string | null) => void;
  /** What a press made before the read was meant for (the computer and its realm, the choice made since): when it changes, that press
   *  is forgotten, so it never starts anything on another computer nor replaces a newer choice. */
  pressFor?: string;
  isDisabled?: boolean;
}

export function ModelRows({ label, rows, loading = false, value: inUse, onPick, status, under, step, think, setupOf, onMore, onLook, looking = false, onEarly, pressFor = '', isDisabled }: ModelRowsProps) {
  const t = useStrings(strings);
  /** The row whose reason was asked for by a press. */
  const [asked, setAsked] = useState<string | null>(null);
  /** Whose row was pressed before the computer was read. */
  const [early, setEarly] = useState<RowOf | null>(null);
  /** That one is connected and has several models: the person picks. */
  const [among, setAmong] = useState<RowPick | null>(null);
  // While drawing, not in an effect: the new computer's rows can come with the change, and an effect would press them first.
  const [heldFor, setHeldFor] = useState(pressFor);
  if (heldFor !== pressFor) {
    setHeldFor(pressFor);
    setAsked(null);
    setEarly(null);
    setAmong(null);
  }
  const outNow = (r: FormRow): boolean => r.why === 'reading' || (r.why === 'unread' && looking);
  // No read is out (it ended without an answer, or the press on a row that could not be read started none): the row says so, the press
  // waits for nothing, and the next one asks again. While drawing, so the reason and the end of the wait come together.
  const stuck = early === null ? undefined : rows.find((r) => r.of?.provider === early.provider);
  if (stuck?.why && !outNow(stuck)) setEarly(null);
  // The row a press waits on is drawn as the chosen one, so that any other row, the one in use too, can be pressed instead.
  const waits = early === null ? undefined : rows.find((r) => r.of?.provider === early.provider && outNow(r));
  const several = among !== null && rows.some((r) => r.of?.name === among.name && !r.why && r.of.press === null) ? among : undefined;
  const pick = status ?? several;
  const value = waits ? waits.spec : pick?.say === 'noneNamed' || several ? '' : inUse;
  // The row in which a provider is connected keeps the name it had when that began (`row` below). By `value`, not by `of`: a model that is
  // not among the first ready ones is added at the end, without `of`. A row that had a model's own name keeps that one anyway.
  // Once connected it stays so, for the keyboard may stand on that row.
  const [kept, setKept] = useState<{ of: string; spec: string } | null>(null);
  const began = setupOf !== undefined && rows.some((r) => r.spec === value && r.of?.provider === setupOf && plainRow(rows, r));
  const keep = setupOf !== undefined && !waits && (began || kept?.of === setupOf) ? { of: setupOf, spec: value } : kept;
  if (keep?.of !== kept?.of || keep?.spec !== kept?.spec) setKept(keep);
  const held = keep !== null && rows.some((r) => r.spec === keep.spec) ? keep : null;
  const rowIn = (r: FormRow): string | undefined => {
    if (held?.spec === r.spec) return `of:${held.of}`;
    return plainRow(rows, r) && r.of?.provider !== held?.of ? `of:${r.of?.provider ?? ''}` : undefined;
  };
  const press = (spec: string) => {
    const r = rows.find((x) => x.spec === spec);
    const why = r?.why;
    setAsked(why ? spec : null);
    setEarly((why === 'reading' || why === 'unread') && r?.of ? r.of : null);
    setAmong(null);
    if (why === 'unread') onLook?.();
    if (!why) onPick(spec);
  };
  useEffect(() => {
    if (early === null) return;
    const own = rows.filter((r) => r.of?.provider === early.provider);
    const first = own[0];
    if (!first?.of || first.why || isDisabled) return;
    setEarly(null);
    setAsked(null);
    if (first.of.press !== null) onPick(first.of.press);
    else setAmong({ name: first.of.name, say: first.mark === 'key' ? 'pickKey' : 'pick' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on the read that answers; onPick is the caller's newest
  }, [early, rows, looking, isDisabled]);
  const earlyName = early?.name ?? several?.name ?? null;
  const tell = useRef(onEarly);
  // Before it is painted: the caller's button never names a press that is over.
  useLayoutEffect(() => { tell.current = onEarly; });
  useLayoutEffect(() => {
    if (earlyName === null) return;
    tell.current?.(earlyName);
    return () => tell.current?.(null);
  }, [earlyName]);
  const reasonOf = (r: FormRow): string | undefined => {
    if (!r.why || r.spec !== asked) return undefined;
    return r.why === 'reading' || outNow(r) ? t('fld.checking') : t(`row.why.${r.why}`, { name: r.label });
  };
  const lineOf = (r: FormRow): string | undefined => reasonOf(r) ?? (step !== undefined && r.spec === value ? t(`row.${step}`) : r.mark === 'none' ? undefined : t(`row.${r.mark}`));
  const told = rows.map(reasonOf).find((x) => x !== undefined);
  const level = step === undefined && hasLevelLine(think) ? <div className={s.level}><ThinkLevelLine {...think} isDisabled={think.isDisabled || isDisabled} /></div> : null;
  const inRow = under != null && level ? <Stack gap={2}>{under}{level}</Stack> : under ?? level;
  return (
    <Stack gap={2}>
      {pick !== undefined && !loading && <StatusLine>{pick.say === 'reading' ? t('row.reading') : t(`row.${pick.say}`, { name: pick.name, missing: pick.missing ?? '' })}</StatusLine>}
      {/* It only takes the arrow keys and Enter of the radios inside, which stay the controls. */}
      <div {...(hostEnv().browserPage === true ? { onKeyDownCapture: radiosMoveOnly } : {})}>
        <div role="status"><SrOnly>{told ?? ''}</SrOnly></div>
        <ChoiceCards
          joined
          arrowsMove
          lineBeside
          label={label}
          value={value}
          isDisabled={isDisabled}
          onChange={press}
          options={rows.map((r) => ({
            value: r.spec,
            row: rowIn(r),
            name: r.label,
            icon: r.icon,
            line: lineOf(r),
            ...(r.spec === value && !waits && inRow != null ? { detail: inRow, detailWide: true } : {}),
          }))}
        />
      </div>
      {onMore && !loading && <TextButton isDisabled={isDisabled} onPress={onMore}>{t('row.more')}</TextButton>}
    </Stack>
  );
}
