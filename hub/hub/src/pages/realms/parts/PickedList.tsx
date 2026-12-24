// Show the selected computers in table order. The summary can start with a short list and expand in the page.
import { Button, ComputerMark, Row, useStrings } from '@kit';
import { useId, useState } from 'react';
import strings from '../strings.en.json';
import css from '../view.module.css';

export interface PickedListProps {
  /** "3 computers". */
  count: string;
  /** The list's accessible name. */
  label: string;
  items: readonly { id: string; name: string; color?: string | null | undefined }[];
  /** Number of names visible before the person asks for the full list. */
  preview?: number;
}

/** Show the full count and each selected computer's name and colour. */
export function PickedList({ count, label, items, preview = items.length }: PickedListProps) {
  const t = useStrings(strings);
  const listId = useId();
  const [expanded, setExpanded] = useState(false);
  const long = items.length > preview;
  const shown = long && !expanded ? items.slice(0, preview) : items;
  return (
    <>
      {count}
      <ul id={listId} className={css.picked} aria-label={label}>
        {shown.map((r) => <li key={r.id}><ComputerMark color={r.color} />{r.name}</li>)}
      </ul>
      {long && (
        <Row>
          <Button variant="ghost" size="sm" aria-expanded={expanded} aria-controls={listId} onPress={() => setExpanded((open) => !open)}>
            {t(expanded ? 'summary.less' : 'summary.more')}
          </Button>
        </Row>
      )}
    </>
  );
}
