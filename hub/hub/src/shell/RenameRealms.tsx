// Rename realms. One Dialog lists every realm the
// session sees: its colour, its name, its short id (never the full id) and a pen. The pen opens that row's form in
// place: the name, sent through core's alias write, and the colour, kept in this browser (core's tint).
// Save sends the name once, and a second press while it runs sends nothing. A refusal before sending, or a
// failed write, keeps the form and its text with the words under the field. A lost answer may have gone through: it is
// never shown as failed. The Dialog's own pending outcome holds it, with Check again: a fresh read of the alias map
// shows the new name (renamed), the name before it (it didn't apply), or another name (renamed somewhere else
// meanwhile); every one reloads the shell's names. Closing the Dialog moves it to the kit's sticky toast, whose Check
// again settles the same rename and closes the toast (it answers true) once a read proves it.
// While it is held, every pen waits: another rename would read the map before the lost write lands and could put the
// old name back. The hold, its Check again and what settled it live in the provider, not in one open of the dialog:
// a Check again bound to a rename that is no longer the held one (an old toast, a read that lost the race) settles
// nothing and changes nothing. A token session pinned to one realm cannot rename (core refuses it): no entry anywhere,
// and useRenameRealms() is null.
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';
import { Label, Radio, RadioGroup } from 'react-aria-components';
import type { RealmColor } from '@core';
import { REALM_PALETTE, realmShortId } from '@core/shell';
import { Button, cx, IconButton } from '@kit/controls/Button';
import { TextButton } from '@kit/controls/Link';
import { RowNote } from '@kit/data/Display';
import { TextField } from '@kit/forms/fields';
import { useWindow } from '@kit/overlays/useWindow';
import { Dialog } from '@kit/overlays/Dialog';
import { RenameRealmsContext } from '@kit/realmRename';
import type strings from './strings.en.json';
import { type Holds, useRenameForm, useRenameProvider } from './RenameRealms.hooks';
import s from './RenameRealms.module.css';

// Pages read the opener through @kit (they never import the shell); the shell's own switchers read it here.
export { useRenameRealms } from '@kit/realmRename';

/** Shares one rename dialog across the realm switchers. */
export function RenameRealmsProvider({ children }: { children?: ReactNode }) {
  // The hold, its Check again and leaving it live in the provider (RenameRealms.hooks.ts, shared with the terminal).
  const { open, setOpen, first, seq, holds, can, openFn } = useRenameProvider();
  const [linked, setLinked] = useWindow('rename-realms');
  return (
    <RenameRealmsContext.Provider value={can ? openFn : null}>
      {children}
      {can && <RenameRealmsDialog key={seq} isOpen={open || linked} onOpenChange={linked ? setLinked : setOpen} first={linked ? null : first} holds={holds} />}
    </RenameRealmsContext.Provider>
  );
}

const COLOR_KEY = {
  red: 'rename.color.red',
  orange: 'rename.color.orange',
  green: 'rename.color.green',
  teal: 'rename.color.teal',
  blue: 'rename.color.blue',
  purple: 'rename.color.purple',
  pink: 'rename.color.pink',
} as const satisfies Record<RealmColor, keyof typeof strings>;

interface DialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  first: string | null;
  holds: Holds;
}

function RenameRealmsDialog({ isOpen, onOpenChange, first, holds }: DialogProps) {
  const { hold, leave } = holds;
  const {
    t, rows, nameOf, editing, name, setName, color, setColor, sending, error, status, outcome, notYetShown, settledStatus,
    checkHeld, penBack, setPenBack, edit, cancelEdit, save,
  } = useRenameForm(first, holds);
  const notYet = t('rename.notYet');
  // The window stands closed beside every page: its rows are made once it opens, and stay while it closes.
  const [opened, setOpened] = useState(isOpen);
  if (isOpen && !opened) setOpened(true);
  // After the form closes with the pen usable again (Escape, Cancel, a Save that finished), focus goes back to that
  // row's pen; the kit's own rescue covers a row that went away.
  const rowEls = useRef(new Map<string, HTMLLIElement>());
  useEffect(() => {
    if (!penBack || editing) return;
    const pen = rowEls.current.get(penBack)?.querySelector<HTMLButtonElement>('button');
    if (pen && !pen.disabled) pen.focus();
    setPenBack(null);
  }, [penBack, editing, setPenBack]);

  const onFormKey = (e: KeyboardEvent<HTMLDivElement>) => {
    // Enter that ends an IME composition picks a candidate; it never saves (as the kit Dialog's own Enter).
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape' && !sending) {
      e.stopPropagation();
      e.preventDefault();
      cancelEdit();
    } else if (e.key === 'Enter' && e.target instanceof HTMLInputElement && e.target.type === 'text') {
      e.preventDefault();
      save();
    }
  };

  return (
    <Dialog
      sign="office"
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('rename.title')}
      cancelLabel={t('rename.close')}
      busy={sending}
      outcome={outcome}
      onCheck={checkHeld}
      outcomeDetail={notYetShown ? notYet : undefined}
      outcomeActions={notYetShown && hold ? ({ detailId }) => <TextButton aria-describedby={detailId} onPress={() => leave(hold)}>{t('rename.stopWaiting')}</TextButton> : undefined}
    >
      <p className={s.status} role="status">
        {status || settledStatus}
      </p>
      <ul className={s.list}>
        {opened && rows.map((r) => {
          const shownName = nameOf(r.id);
          const isHeld = hold?.id === r.id;
          return (
            <li
              key={r.id}
              className={s.row}
              ref={(el) => {
                if (el) rowEls.current.set(r.id, el);
                else rowEls.current.delete(r.id);
              }}
            >
              <div className={s.head}>
                <span className={cx(s.dot, r.tint && `rc-${r.tint}`)} aria-hidden="true" />
                <span className={s.names}>
                  <span className={s.name}>{shownName}</span>
                  {isHeld && <span className={s.held}>{t('rename.held')}</span>}
                </span>
                {/* Tells two realms of one name apart: quiet at the row's end, not a second line under every name. */}
                <span className={s.short}>{realmShortId(r.id)}</span>
                {editing !== r.id && (
                  <IconButton icon="pen" label={t('rename.pen', { name: shownName })} variant="ghost" isDisabled={!!hold || sending} onPress={() => edit(r.id)} />
                )}
              </div>
              {editing === r.id && (
                // Escape and Enter from the form's own controls bubble here; the div itself is never focused.
                // eslint-disable-next-line jsx-a11y/no-static-element-interactions
                <div className={s.form} onKeyDown={onFormKey}>
                  <TextField
                    label={t('rename.name')}
                    value={name}
                    onChange={setName}
                    placeholder={realmShortId(r.id)}
                    description={t('rename.nameHint')}
                    errorMessage={error ?? undefined}
                    isDisabled={sending}
                    // eslint-disable-next-line jsx-a11y/no-autofocus -- the person just pressed this row's pen
                    autoFocus
                  />
                  <RadioGroup className={s.colors} value={color || null} onChange={(v) => setColor(v as RealmColor)} isDisabled={sending}>
                    <Label className={s.colorsLabel}>{t('rename.color')}</Label>
                    <div className={s.swatches}>
                      {REALM_PALETTE.map((c) => (
                        <Radio key={c} value={c} aria-label={t(COLOR_KEY[c])} className={cx(s.swatch, `rc-${c}`)} />
                      ))}
                    </div>
                    <RowNote>{t('rename.colorHint')}</RowNote>
                  </RadioGroup>
                  <div className={s.actions}>
                    <Button variant="primary" size="sm" className={s.action} busy={sending} onPress={save}>
                      {t('rename.save')}
                    </Button>
                    <Button size="sm" chip={false} className={s.action} isDisabled={sending} onPress={cancelEdit}>
                      {t('rename.cancel')}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Dialog>
  );
}
