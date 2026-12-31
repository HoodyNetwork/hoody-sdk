// RealmChoice: "Which realm is this for?", one line above the message box of a new chat, where the computer is in several realms. It only
// draws: realmChoice.pure.ts says when there is something to choose and what stands chosen, the page keeps the pick. The "i" says what the
// realm does, and what it does not: it hides no chat from anybody who can open the computer's agent.
import { useEffect, useId, useRef } from 'react';
import { Button } from '../controls/Button';
import type { RealmColor } from '../data/Display';
import { InfoTip } from '../overlays/InfoTip';
import { Pick, PickSquare } from '../pick';
import { useStrings } from '../strings';
import strings from './chat.strings.en.json';
import s from './realmChoice.module.css';

export interface RealmChoiceRow {
  id: string;
  name: string;
  color?: RealmColor | undefined;
  /** The realm is shared with somebody. Not known: leave it out. */
  shared?: boolean | undefined;
}

export interface RealmChoiceProps {
  rows: readonly RealmChoiceRow[];
  /** null: none is chosen, and Send opens the choice. */
  chosen: string | null;
  onPick: (realm: string) => void;
  /** How often Send was pressed with none chosen: each press opens the choice here. */
  asked?: number | undefined;
  isDisabled?: boolean | undefined;
  /** In the message box itself (MessageBox `lead`): the field alone. What a realm does stands over its open list, and the place says
   *  what is missing (useRealmPlace `missing`). */
  inBox?: boolean | undefined;
}

export function RealmChoice({ rows, chosen, onPick, asked = 0, isDisabled, inBox = false }: RealmChoiceProps) {
  const t = useStrings(strings);
  const help = useId();
  const field = useRef<HTMLButtonElement>(null);
  const seen = useRef(asked);
  useEffect(() => {
    if (asked > seen.current && chosen === null) field.current?.click();
    seen.current = asked;
  }, [asked, chosen]);
  if (rows.length < 2) return null;
  const missing = asked > 0 && chosen === null;
  const pick = (
    <Pick
      fieldRef={field} size="toolbar" plain label={t('realm.ask')} placeholder={t('realm.none')} className={inBox ? undefined : s.field}
      {...(inBox ? { top: <p className={s.about}>{t('realm.info')}</p> } : {})}
      rows={rows.map((r) => ({
        id: r.id, name: r.name, mark: <PickSquare color={r.color ? `var(--hx-r-${r.color})` : undefined} />,
        ...(r.shared ? { bits: [{ text: t('realm.shared'), keep: true }] } : {}),
      }))}
      value={chosen ?? undefined} onChange={onPick} isInvalid={missing} isDisabled={isDisabled} {...(missing || inBox ? { 'aria-describedby': help } : {})}
    />
  );
  // The line over the open list is passed by when the focus goes into the rows: a screen reader has it with the field.
  if (inBox) return <>{pick}<span id={help} hidden>{t('realm.info')}</span></>;
  return (
    <div className={s.line}>
      <span className={s.ask} aria-hidden="true">{t('realm.ask')}</span>
      {pick}
      <InfoTip subject={t('realm.about')} text={t('realm.info')} />
      {/* reason: said once, when Send was pressed with none chosen */}
      <span id={help} className={s.missing} role="status">{missing ? t('realm.first') : ''}</span>
    </div>
  );
}

/** In its place where the computer's realms could not be read. */
export function RealmUnread({ computer, onRetry, busy = false }: { computer: string; onRetry: () => void; busy?: boolean | undefined }) {
  const t = useStrings(strings);
  return (
    <div className={s.line} role="status">
      <span className={s.ask}>{t('realm.unread', { computer })}</span>
      <Button size="sm" variant="secondary" busy={busy} onPress={onRetry}>{t('realm.again')}</Button>
    </div>
  );
}
