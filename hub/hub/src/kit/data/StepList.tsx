// StepList: the "how" of one step in a drawer or a section, as numbered one-line actions grouped by where they happen.
// Use Track instead for the stateful steps of a whole setup (a StepList sits in a Track step's body), SystemSteps when
// the one step differs per system. For panels: the Guide's prose step lists are that page's own.
// Text the person types or pastes is a CodeLine (kit/data/Ids) inside the row; a button in someone else's app is bold.
import { useId, type ReactNode } from 'react';
import { ExtLink } from '../controls/Link';
import { cx } from '../controls/Button';
import strings from '../controls/OutLink.strings.en.json';
import { useStrings } from '../strings';
import { CopyButton } from './Ids';
import { useStepTextWarning } from './StepList.pure';
import s from './StepList.module.css';

export interface StepListItem {
  /** A stable key when rows are added or removed. */
  id?: string;
  /** The action, one line, verb first, 70 characters at most ("Send /setprivacy to @BotFather"). */
  text: ReactNode;
  /** A consequence on a second, small, muted line ("Your bot then reads every message in groups"). */
  note?: ReactNode;
  /** A control at the row's end, when the row asks for something in the Hub (a field, a switch, a button). */
  act?: ReactNode;
}

export interface StepListGroup {
  /** Where the rows happen, shown in the group heading ("In Telegram", "Back here"). Leave it out for a list with one place. */
  where?: string;
  /** The place, when it can be opened: its link sits at the end of the label rule ("Open @BotFather"). */
  open?: { label: string; url: string };
  items: readonly StepListItem[];
}

export interface StepListProps {
  /** The list's accessible name ("How to turn privacy off"). */
  label: string;
  /** Related entries collected under a common heading. */
  groups: readonly StepListGroup[];
  /** Extra class for the component root. */
  className?: string;
}

export { readableText, stepNumber, STEP_TEXT_MAX } from './StepList.pure';

/** Number actions continuously across places and keep optional notes and controls with their step. */
export function StepList({ label, groups, className }: StepListProps) {
  const base = useId();
  const t = useStrings(strings);
  useStepTextWarning(label, groups);
  let n = 0;
  return (
    <div className={cx(s.stepList, className)} role="group" aria-label={label}>
      {groups.map((g, gi) => {
        const whereId = `${base}-w${gi}`;
        const first = n + 1;
        n += g.items.length;
        return (
          <div key={g.where ?? gi} className={s.group}>
            {(g.where || g.open) && (
              <div className={s.where}>
                {g.where && (
                  <span id={whereId} className={s.whereLabel}>
                    {g.where}
                  </span>
                )}
                {g.open && (
                  <span className={s.open}>
                    <ExtLink url={g.open.url} look="nav">{g.open.label}</ExtLink>
                    <CopyButton text={g.open.url} exact size="sm" label={t('copy')} />
                  </span>
                )}
              </div>
            )}
            {/* The visible numbers replace the markers; `start` keeps the list's own count running across groups. */}
            <ol className={s.items} start={first} {...(g.where ? { 'aria-labelledby': whereId } : {})}>
              {g.items.map((it, i) => (
                <li key={it.id ?? i} className={cx(s.item, it.act != null && s.withAct)}>
                  <span className={s.num}>{first + i}</span>
                  <span className={s.body}>
                    <span className={s.text}>{it.text}</span>
                    {it.note != null && <span className={s.note}>{it.note}</span>}
                  </span>
                  {it.act != null && <span className={s.act}>{it.act}</span>}
                </li>
              ))}
            </ol>
          </div>
        );
      })}
    </div>
  );
}
