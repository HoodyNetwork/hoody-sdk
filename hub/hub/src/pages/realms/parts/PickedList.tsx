// The computers picked in a window, by name, before its button is pressed. The closed field over it shows the first names on one line
// and cuts the rest, so with several picked one quiet button opens all of them. One picked is named by the field itself.
import { SignText, TextButton, useStrings } from '@kit';
import { useId, useState } from 'react';
import strings from '../strings.en.json';
import s from './realms.module.css';

export interface PickedListProps {
  /** The list's accessible name. */
  label: string;
  items: readonly { id: string; name: string; color?: string | null | undefined }[];
}

export function PickedList({ label, items }: PickedListProps) {
  const t = useStrings(strings);
  const listId = useId();
  const [open, setOpen] = useState(false);
  if (items.length < 2) return null;
  return (
    <div className={s.picked}>
      <TextButton aria-expanded={open} aria-controls={open ? listId : undefined} onPress={() => setOpen((o) => !o)}>
        {open ? t('summary.less') : t('summary.names', { n: items.length })}
      </TextButton>
      {open && (
        <ul id={listId} aria-label={label}>
          {items.map((r) => <li key={r.id}><SignText sign={{ computer: r.color }}><bdi>{r.name}</bdi></SignText></li>)}
        </ul>
      )}
    </div>
  );
}
