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
  /** Extra class for the component root. */
  className?: string;
}

/** A tinted square with an icon at the start of a row: the row's text names it, so the icon is hidden from assistive
 *  tech; a badge keeps its own words. */
export function IconMark({ icon, tone = 'neutral', size = 'sm', badge, className }: IconMarkProps) {
  return (
    <span className={cx(s.iconMark, size === 'md' && s.iconMarkMd, tone !== 'neutral' && s[`tone_${tone}`], className)} data-tone={tone}>
      <Icon name={icon} size={size === 'md' ? 'md' : 'sm'} />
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
