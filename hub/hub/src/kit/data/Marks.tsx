// Small row marks two or more pages drew on their own: a tinted icon tile (Support's category, Notifications' level,
// Vault's managed entry) and the unread dot of a conversation list (Support, Mail).
import type { ReactNode } from 'react';
import { cx } from '../controls/Button';
import { SR_ONLY } from '../controls/SrOnly';
import { Icon, type IconName } from '../icons';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import s from './Marks.module.css';

export interface IconMarkProps {
  /** Kit icon to show with the label. */
  icon: IconName;
  /** The tile's ground: the plain fill (neutral), an outcome's tint (ok, warn, danger), or the verdict plate (a
   *  Hoody-managed entry). Decoration only: the row's words say what the tone stands for. */
  tone?: 'neutral' | 'ok' | 'warn' | 'danger' | 'verdict';
  /** sm 24 px (a list row), md 32 px (a card head). */
  size?: 'sm' | 'md';
  /** A mark pinned to the tile's top end corner (an UnreadMark): it keeps its own words for a screen reader. */
  badge?: ReactNode;
  /** What the icon stands for, where the row has no room to say it in words: shown under the pointer and read aloud. */
  label?: string;
  /** Extra class for the component root. */
  className?: string;
}

/** A tinted square with an icon at the start of a row: the row's text names it, so the icon is hidden from assistive
 *  tech (`label` names it where the text does not); a badge keeps its own words. */
export function IconMark({ icon, tone = 'neutral', size = 'sm', badge, label, className }: IconMarkProps) {
  return (
    <span className={cx(s.iconMark, size === 'md' && s.iconMarkMd, tone !== 'neutral' && s[`tone_${tone}`], className)} data-tone={tone} title={label}>
      <Icon name={icon} size={size === 'md' ? 'md' : 'sm'} />
      {label !== undefined && <span className={SR_ONLY}>{label}</span>}
      {badge != null && badge !== false && <span className={s.badge}>{badge}</span>}
    </span>
  );
}

export interface UnreadMarkProps {
  /** Unread: the dot, with "Unread" for a screen reader. Read: an empty slot of the same width, so the rows of a list
   *  keep one start line whichever are unread. */
  unread: boolean;
  /** The words a screen reader hears; defaults to "Unread". */
  label?: string;
  /** Extra class for the component root. */
  className?: string;
}

/** The needs-you mark: the accent square the AI list and the section rail draw beside what waits for the person, edged
 *  where a look's accent is pale on its ground (--hx-mark-needs-edge). Decoration only: the words beside it, or the
 *  control's name, say what waits, so it is hidden from assistive tech. */
export function NeedsMark({ className }: { className?: string }) {
  return <span className={cx(s.needsMark, className)} aria-hidden="true" data-needs-mark="" />;
}

/** Something new in a chat, at its face in a menu: the same dot, in the edge before the face, so that no word moves when it comes or goes.
 *  `at`: the row's edge, a figure in a list that ends 10 px before it, or the upper corner of a figure or a sign that no lamp takes. The words beside it say it, so it is hidden from
 *  assistive tech. Its place is the nearest positioned box. */
export function NewDot({ at }: { at: 'row' | 'figure' | 'list' | 'sign' }) {
  return <span className={cx(s.newDot, s[`newDot_${at}`])} aria-hidden="true" data-new-dot=""><span className={s.unreadDot} /></span>;
}

/** What the dot means, for who cannot see it: after the name. */
export function NewSaid({ label }: { label: string }) {
  const said = `, ${label}`;
  return <span className={SR_ONLY}>{said}</span>;
}

/** The name beside such a dot, in strong type. `edge`: strong by its edge, not by another weight, which is wider and could send a name
 *  of several lines into one more and move the rows. */
export const newName = (fresh: boolean | undefined, edge = false): string => (fresh ? (edge ? s.newEdge : s.newName) ?? '' : '');

/** The one way a conversation list says "unread": an 8 px ink dot (never the accent, never colour alone: the words go
 *  with it), or its empty slot on a read row. */
export function UnreadMark({ unread, label, className }: UnreadMarkProps) {
  const t = useStrings(kitStrings);
  if (!unread) return <span className={cx(s.unreadSlot, className)} aria-hidden="true" />;
  return (
    <span className={cx(s.unreadSlot, className)}>
      <span className={s.unreadDot} aria-hidden="true" />
      <span className={SR_ONLY}>{label ?? t('mark.unread')}</span>
    </span>
  );
}
