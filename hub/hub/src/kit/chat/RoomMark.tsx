// The sign before a disk that runs low (the small amber dot of a limit that comes near) or is full (the red square of a failure).
// Words stand beside it; where none do, `label` says it to a screen reader. The terminal's sibling writes a character.
import type { RoomLevel } from '@core';
import { Lamp } from './Lamp';
import s from './RoomMark.module.css';

export function RoomMark({ level, label }: { level: RoomLevel | null | undefined; label?: string | undefined }) {
  if (level === 'full') return <Lamp state="failed" label={label} />;
  if (level !== 'low') return null;
  return label ? <i className={s.near} role="img" aria-label={label} /> : <i className={s.near} aria-hidden="true" />;
}
