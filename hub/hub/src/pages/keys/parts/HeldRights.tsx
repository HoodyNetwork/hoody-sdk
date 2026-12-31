// The rights a key holds in one area: a row per right, its plain name and whether it only reads or also changes things.
import { RowNote, useStrings } from '@kit';
import { rightKind } from '../logic';
import strings from '../strings.en.json';
import { rightName } from './words';
import s from './keys.module.css';

export function HeldRights({ paths }: { readonly paths: readonly string[] }) {
  const t = useStrings(strings);
  return (
    <ul className={s.heldList}>
      {paths.map((p) => (
        <li key={p}>
          <bdi>{rightName(t, p)}</bdi>
          {rightKind(p) === 'read' ? <RowNote>{t('insp.markRead')}</RowNote> : <strong>{t('insp.markWrite')}</strong>}
        </li>
      ))}
    </ul>
  );
}
