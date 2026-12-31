// Where something is made or saved, for every window that makes or saves something at a place one can't see in it.
//   - PlaceLine: the computer in its colour, a drive or shared folder by its name, and the full path of the folder.
//   - PlaceFields: the same place as a choice, the label over the fields it is chosen with.
//   - PathResult: the whole path as it is typed.
//   - PathNameField: the field of the new name, with that path under it.
//   - PathText: a path that gives way in its middle where there is no room. The last piece stays; the whole path is read out and
//     stands under the pointer.
import { useId, type ReactNode } from 'react';
import { cx } from '../controls/Button';
import { ComputerLetter } from '../data/ComputerRow';
import { TextField } from '../forms/fields';
import { Band } from '../states/Band';
import { useStrings } from '../strings';
import { cutPath, shownPath } from './placeLine.pure';
import strings from './placeLine.strings.en.json';
import s from './PlaceLine.module.css';

/** Folders longer than this keep that much of themselves beside a long last piece (.long). */
const HEAD = 5;

export interface PathTextProps {
  /** The whole path. */
  path: string;
}

export function PathText({ path: raw }: PathTextProps) {
  const path = shownPath(raw);
  const { head, tail, end } = cutPath(path);
  // Drawn in pieces, heard as one path: pieces beside each other are read out with a gap between them.
  return (
    <bdi dir="ltr" className={s.path} title={path} data-literal="">
      <span className={s.srOnly}>{path}</span>
      {head ? <span aria-hidden="true" className={cx(s.head, head.length > HEAD && s.long)}>{head}</span> : null}
      <span aria-hidden="true" className={s.last}><span className={s.tail}>{tail}</span>{end ? <span className={s.end}>{end}</span> : null}</span>
    </bdi>
  );
}

export interface PlaceLineProps {
  computer: { readonly name: string; readonly color?: string | null | undefined };
  /** The folder, whole, from "/" on. Left out where the computer picks it by itself: never a guess. */
  path?: string | undefined;
  /** The drive or shared folder that holds it, by the name the menu gives it. */
  place?: { readonly name: string; readonly mark?: ReactNode } | undefined;
  /** What the place is here, where "Where" does not say it ("From", "To"). */
  label?: string;
}

export function PlaceLine({ computer, path, place, label }: PlaceLineProps) {
  const t = useStrings(strings);
  const id = useId();
  return (
    <div className={s.place} role="group" aria-labelledby={id} data-place-line="">
      <span id={id} className={s.label}>{label ?? t(path === undefined ? 'computer' : 'where')}</span>{' '}
      <div className={s.box}>
        <span className={s.name}><ComputerLetter name={computer.name} color={computer.color} /><span className={s.word} title={computer.name}>{computer.name}</span></span>
        {place ? <>{' '}<span className={s.name}>{place.mark}<span className={s.word} title={place.name}>{place.name}</span></span></> : null}
        {path === undefined ? null : <>{' '}<PathText path={path} /></>}
      </div>
    </div>
  );
}

export interface PlaceFieldsProps {
  /** "Where", unless it says it otherwise ("To"). */
  label?: string;
  /** The computer's field and the folder's, or the folder's alone. */
  children: ReactNode;
  /** Why nothing can be put there now, right under them. */
  off?: string | null;
  /** Else the whole path of what goes there. */
  result?: { readonly folder: string; readonly name: string } | null;
}

export function PlaceFields({ label, children, off, result }: PlaceFieldsProps) {
  const t = useStrings(strings);
  const id = useId();
  return (
    <div className={s.place} role="group" aria-labelledby={id} data-place-line="">
      <span id={id} className={s.label}>{label ?? t('where')}</span>
      <div className={s.fields}>{children}</div>
      {off ? <Band tone="warn" size="table" /* noDetails: said before anything is sent */>{off}</Band>
        : result ? <div className={s.note}><PathResult folder={result.folder} name={result.name} /></div> : null}
    </div>
  );
}

export interface PathNameFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** The folder it goes into, and the name as people read it (a control character shown as a sign). */
  folder: string;
  shown: string;
  /** What else the field says, after the path. */
  hint?: string;
  isDisabled?: boolean;
  errorMessage?: string | undefined;
  /** What the empty field means, where it may stay empty. */
  placeholder?: string;
}

/** No empty line is kept for an error: under the path that line reads as a hole in the window. */
export function PathNameField({ label, value, onChange, folder, shown, hint, isDisabled = false, errorMessage, placeholder }: PathNameFieldProps) {
  return (
    <TextField
      label={label} value={value} onChange={onChange} isDisabled={isDisabled} errorMessage={errorMessage} mono={value !== '' || !placeholder}
      {...(placeholder ? { placeholder } : {})}
      description={<PathResult folder={folder} name={shown} {...(hint ? { hint } : {})} />}
    />
  );
}

export interface PathResultProps {
  /** The folder it goes into. */
  folder: string;
  /** The name typed so far; empty: the path ends in "…". */
  name: string;
  /** What else the field says, on a line below. */
  hint?: string;
}

export function PathResult({ folder, name, hint }: PathResultProps) {
  const t = useStrings(strings);
  return (
    <>
      <span className={s.result} data-path-result="">
        <span className={s.said}>{t('full')}</span>{' '}
        <PathText path={`${folder === '/' ? '' : folder}/${name || '…'}`} />
      </span>
      {hint ? ` ${hint}` : null}
    </>
  );
}
