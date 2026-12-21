// Rename realms in the terminal: the same provider, hold and unknown-outcome rules as RenameRealms.tsx (read its header first);
// only the view differs. Each realm is one line (colour name, name, short id, an Rename button); Edit opens that row's
// form under it: the name field (Enter saves) and the colour as a segmented choice (named colours: the terminal draws
// no realm tint swatch). Escape on any control of the open form (the field, the colour choice, Save, Cancel) cancels
// the form, not the dialog, as the web's form does; anywhere else in the dialog (another row's Rename button, Close)
// it closes the dialog. Focus after a closed form goes back to that row's
// Rename button (autoFocus on its next mount). The provider and form logic is RenameRealms.hooks.ts, shared with the web file.
import { useRef, type ComponentProps, type ReactNode, type RefObject } from 'react';
import type { RealmColor } from '@core';
import { REALM_PALETTE, realmShortId } from '@core/shell';
import { Button } from '@kit/controls/Button';
import { TextButton } from '@kit/controls/Link';
import { TextField } from '@kit/forms/fields';
import { Dialog } from '@kit/overlays/Dialog';
import { RenameRealmsContext } from '@kit/realmRename';
import { useStrings } from '@kit/strings';
import type * as Web from './RenameRealms';
import { type Holds, useRenameForm, useRenameProvider } from './RenameRealms.hooks';
import type strings from './strings.en.json';
import termStrings from '../term/shell/strings.en.json';

/** The kit field's own key handler type (no cast). */
type FieldKey = NonNullable<ComponentProps<typeof TextField>['onKeyDown']>;
import { Box, Pressable, Text, useFocusControl, useKeys } from '../term/prim';
import { focusMark } from '../term/prim/FocusInk';
import type { BoxRenderable } from '../term/prim/otui';
import { FieldSwatch } from '../term/prim/FieldSwatch';
import { REALM_HEX } from '../term/shell/realmColour';

export { useRenameRealms } from '@kit/realmRename';

/** Provides the realm rename controls to terminal switchers. */
export const RenameRealmsProvider: typeof Web.RenameRealmsProvider = ({ children }: { children?: ReactNode }) => {
  // The hold, its Check again and leaving it: RenameRealms.hooks.ts, shared with the web file.
  const { open, setOpen, first, seq, holds, can, openFn } = useRenameProvider();
  return (
    <RenameRealmsContext.Provider value={can ? openFn : null}>
      {children}
      {can && <RenameRealmsDialog key={seq} isOpen={open} onOpenChange={setOpen} first={first} holds={holds} />}
    </RenameRealmsContext.Provider>
  );
};

const COLOR_KEY = {
  red: 'rename.color.red',
  orange: 'rename.color.orange',
  green: 'rename.color.green',
  teal: 'rename.color.teal',
  blue: 'rename.color.blue',
  purple: 'rename.color.purple',
  pink: 'rename.color.pink',
} as const satisfies Record<RealmColor, keyof typeof strings>;

interface DialogProps { isOpen: boolean; onOpenChange: (open: boolean) => void; first: string | null; holds: Holds }

function RenameRealmsDialog({ isOpen, onOpenChange, first, holds }: DialogProps) {
  const { hold, leave } = holds;
  const {
    t, rows, nameOf, editing, name, setName, color, setColor, sending, error, status, outcome, notYetShown, settledStatus,
    checkHeld, penBack, edit, cancelEdit, save,
  } = useRenameForm(first, holds);
  const tt = useStrings(termStrings);
  // The open form's own box: Escape cancels the form only while the focus is inside it (FormEscape).
  const formBox = useRef<BoxRenderable | null>(null);

  // A DOM-shaped key from the kit field (fields.term onKeyDown): Escape closes the form, not the dialog.
  const onFieldKey: FieldKey = (e) => {
    if (e.key === 'Escape' && !sending) {
      e.stopPropagation();
      e.preventDefault();
      cancelEdit();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      save();
    }
  };

  return (
    <Dialog
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      title={t('rename.title')}
      cancelLabel={t('rename.close')}
      size="lg"
      busy={sending}
      outcome={outcome}
      onCheck={checkHeld}
      outcomeDetail={notYetShown ? t('rename.notYet') : undefined}
      outcomeActions={notYetShown && hold ? <TextButton onPress={() => leave(hold)}>{t('rename.stopWaiting')}</TextButton> : undefined}
    >
      <Box dir="column" gap={1}>
        {(status || settledStatus) ? <Text colour="muted" sem={{ role: 'status' }}>{status || settledStatus}</Text> : null}
        {rows.map((r) => {
          const shownName = nameOf(r.id);
          const isHeld = hold?.id === r.id;
          return (
            <Box key={r.id} dir="column">
              <Box dir="row" gap={2}>
                {r.tint ? <FieldSwatch value={REALM_HEX[r.tint]} /> : null}
                <Text colour="muted" shrink={0}>{r.tint ? t(COLOR_KEY[r.tint]) : '·'}</Text>
                <Text bold truncate>{shownName}</Text>
                <Text colour="faint" shrink={0}>{realmShortId(r.id)}</Text>
                {isHeld ? <Text colour="warn" shrink={0}>{t('rename.held')}</Text> : null}
                {editing !== r.id && (
                  // The row already shows the name: the button draws the verb alone and keeps "Rename <name>" as its
                  // name. With the name in it too, a long name (up to 64 characters) left the row's own name no cell
                  // and ran the button off the dialog's edge.
                  <Button size="sm" variant="ghost" aria-label={t('rename.pen', { name: shownName })} isDisabled={!!hold || sending} autoFocus={penBack === r.id} onPress={() => edit(r.id)}>
                    {tt('rename.go')}
                  </Button>
                )}
              </Box>
              {editing === r.id && (
                <Box boxRef={formBox} dir="column" gap={1} padX={2}>
                  <FormEscape within={formBox} onEscape={cancelEdit} off={sending} />
                  <TextField
                    label={t('rename.name')}
                    value={name}
                    onChange={setName}
                    placeholder={realmShortId(r.id)}
                    description={t('rename.nameHint')}
                    errorMessage={error ?? undefined}
                    isDisabled={sending}
                    autoFocus
                    onKeyDown={onFieldKey}
                  />
                  <ColourChoice
                    label={t('rename.color')}
                    hint={t('rename.colorHint')}
                    names={Object.fromEntries(REALM_PALETTE.map((c) => [c, t(COLOR_KEY[c])])) as Record<RealmColor, string>}
                    value={color}
                    onChange={setColor}
                    disabled={sending}
                  />
                  <Box dir="row" gap={2}>
                    <Button variant="primary" size="sm" busy={sending} onPress={save}>{t('rename.save')}</Button>
                    <Button size="sm" isDisabled={sending} onPress={cancelEdit}>{t('rename.cancel')}</Button>
                  </Box>
                </Box>
              )}
            </Box>
          );
        })}
      </Box>
    </Dialog>
  );
}

/** Escape on a control of the open form that does not take it itself (the colour choice, Save, Cancel) cancels the
 *  form, as it does on the name field and as the web's form does (its keydown handler is on the form's own element).
 *  Shortcut handlers run newest first, and this one is mounted with the form, after the dialog's own: it takes the key
 *  before the dialog closes on it. Only while the focus is in the form: shortcut handlers hear every key of the
 *  dialog, and Escape on another row's Rename button or on Close is the dialog's, as on the web. While a save is being
 *  sent it takes nothing, as on the web. */
function FormEscape({ within, onEscape, off }: { within: RefObject<BoxRenderable | null>; onEscape: () => void; off: boolean }): null {
  const fc = useFocusControl();
  useKeys((k) => {
    if (k.name !== 'escape' || off || !fc.containsFocus(within.current)) return false;
    onEscape();
    return true;
  });
  return null;
}

/** The colour choice (the web's RadioGroup of swatches): one stop for Tab, Left/Right (or Up/Down) move the choice, a
 *  click picks one. Each colour is its swatch and its name; the choice is marked ‹ › and bold, never by colour alone. */
function ColourChoice({ label, hint, names, value, onChange, disabled }: {
  label: string; hint: string; names: Readonly<Record<RealmColor, string>>;
  value: RealmColor | ''; onChange: (c: RealmColor) => void; disabled: boolean;
}) {
  const at = value ? REALM_PALETTE.indexOf(value) : -1;
  const step = (d: number): boolean => {
    if (disabled) return false;
    const n = REALM_PALETTE.length;
    onChange(REALM_PALETTE[at < 0 ? (d > 0 ? 0 : n - 1) : (at + d + n) % n]!);
    return true;
  };
  return (
    <Box dir="column">
      <Text>{label}</Text>
      <Pressable
        dir="row"
        wrap
        gapX={1}
        disabled={disabled}
        sem={{ role: 'radiogroup', name: label, ...(value ? { value: names[value] } : {}) }}
        onKey={(k) => (k.name === 'right' || k.name === 'down' ? step(1) : k.name === 'left' || k.name === 'up' ? step(-1) : false)}
      >
        {({ focused }) => REALM_PALETTE.map((c) => {
          const on = c === value;
          return (
            <Pressable key={c} dir="row" shrink={0} tabStop={false} disabled={disabled} focusPaint={false} onPress={() => onChange(c)} sem={{ role: 'radio', name: names[c], checked: on }}>
              {/* The focused group's choice: blue on the colour tiers, bold and underlined in mono (focusMark). */}
              <Text colour={on ? (focused ? 'blueText' : 'ink') : 'muted'} bold={on} {...focusMark(on && focused)}>{on ? '‹' : ' '}</Text>
              <FieldSwatch value={REALM_HEX[c]} />
              <Text colour={on ? (focused ? 'blueText' : 'ink') : 'muted'} bold={on} {...focusMark(on && focused)}>{' ' + names[c] + (on ? '›' : ' ')}</Text>
            </Pressable>
          );
        })}
      </Pressable>
      <Text colour="muted">{hint}</Text>
    </Box>
  );
}
