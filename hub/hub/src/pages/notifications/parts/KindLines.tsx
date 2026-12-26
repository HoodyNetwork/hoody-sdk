// The kinds of notice of one group (Get notified): what it is about, a few words, and a tick where that notice goes.
import { Icon, RowNote, SrOnly, useStrings, type IconName } from '@kit';
import type { ItemId } from '../logic';
import strings from '../strings.en.json';
import s from './Learn.module.css';

export interface KindLine {
  readonly id: ItemId;
  /** What happened, as one whole sentence: a screen reader hears it, and the terminal and the search show it. */
  readonly label: string;
  /** The notice goes out by email too, not only to the Hub. */
  readonly email: boolean;
}

const KIND_ICON: Readonly<Record<ItemId, IconName>> = {
  running: 'computer',
  expired: 'clock',
  rental: 'server',
  order: 'market',
  share: 'share',
  renewed: 'reload',
  stopped: 'stop',
  deleted: 'trash',
  security: 'lock',
  keys: 'key',
  payment: 'wallet',
  domain: 'globe',
  support: 'message',
  projects: 'board',
  standing: 'account',
  maintenance: 'settings',
  announce: 'bell',
};

/** `label` names the list where no heading's id can (the terminal); the web's group is named by its heading. */
export function KindLines({ rows }: { readonly label: string; readonly rows: readonly KindLine[] }) {
  const t = useStrings(strings);
  return (
    <ul className={s.kindList}>
      {rows.map((r) => (
        <li key={r.id} className={s.kindRow} data-kind-row={r.id}>
          <span className={s.lead}><Icon name={KIND_ICON[r.id]} size="sm" tone="muted" /></span>
          <SrOnly>{r.label}</SrOnly>
          <span className={s.words} aria-hidden="true">
            <bdi className={s.name}>{t(`h.name.${r.id}`)}</bdi>
            <RowNote>{t(`h.what.${r.id}`)}</RowNote>
          </span>
          <SrOnly>{t(r.email ? 'h.goes.hubEmail' : 'h.goes.hub')}</SrOnly>
          <span className={s.goes}><Icon name="check" size="sm" /></span>
          <span className={s.goes}>{r.email ? <Icon name="check" size="sm" /> : null}</span>
        </li>
      ))}
    </ul>
  );
}
