// The kinds of notice of one group (Get notified): a sentence per kind, and where that notice goes.
import { StatusPill, useStrings } from '@kit';
import strings from '../strings.en.json';
import s from './Learn.module.css';

export interface KindLine {
  readonly id: string;
  /** What happened, as one whole sentence. */
  readonly label: string;
  /** The notice goes out by email too, not only to the Hub. */
  readonly email: boolean;
}

/** `label` names the list where no heading's id can (the terminal); the web's group is named by its heading. */
export function KindLines({ rows }: { readonly label: string; readonly rows: readonly KindLine[] }) {
  const t = useStrings(strings);
  return (
    <ul className={s.kindList}>
      {rows.map((r) => (
        <li key={r.id} className={s.kindRow} data-kind-row={r.id}>
          <bdi>{r.label}</bdi>
          <StatusPill tone={r.email ? 'ok' : 'neutral'} dot>
            {t(r.email ? 'h.goes.hubEmail' : 'h.goes.hub')}
          </StatusPill>
        </li>
      ))}
    </ul>
  );
}
