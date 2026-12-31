// Confirmations and one-field decisions: stop / restart, rename, colour, delete. Each is a centred dialog
// that stays open while the change runs and shows the change outcome inside it.
import { computerColor, loadRealms, settleGone } from '@core';
import { RestartWork, ColorPicker, ConfirmDialog, DangerConfirm, Dialog, TextField, useStrings, type Translate } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { computerGone, refreshDefaults, subjectOf, targetOf, useRemove, useRemoveExpired, useRename, useSetColour } from '../data';
import { bucket, cleanRename, withoutKit } from '../logic';
import strings from '../strings.en.json';
import type { Computer } from '../types';
import { colourInTitle } from './Bits';
import { deleteRefusedForDefault } from './defaultSwitch.logic';
import { Held } from './Held';
import { holdWatch, type ShownHold } from './holdWatch';
import { useMemoryHere } from './MemoryHere.data';
import { useRunner } from './runner';

export function StopConfirm({ c, op, onClose, onConfirm }: { c: Computer | null; op: 'stop' | 'restart' | 'force-stop'; onClose: () => void; onConfirm: (c: Computer) => void }) {
  const t = useStrings(strings);
  const placed = c && subjectOf(c);
  return (
    <ConfirmDialog sign="computer" overlayId="computers-dialogs-confirm-dialog"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t(`confirm.${op}.title`, { name: c?.name || t('computer.this') })}
      {...colourInTitle(c)}
      body={t(`confirm.${op}.body`, { name: c?.name || t('computer.this') })}
      safe={t('confirm.filesStay')}
      confirmIcon={op === 'restart' ? 'reload' : 'stop'}
      confirmLabel={t(`menu.${op}`)}
      onConfirm={() => {
        if (c) onConfirm(c);
        onClose();
      }}
    >
      {c && op === 'restart' && !withoutKit(c) && <RestartWork id={c.id} name={c.name} target={placed && placed.id && placed.project && placed.server ? targetOf(placed) : null} />}
    </ConfirmDialog>
  );
}

export function RenameDialog({ c, onClose, onDone }: { c: Computer | null; onClose: () => void; onDone: () => void }) {
  const t = useStrings(strings);
  const rename = useRunner(useRename(), { lock: 'computer.rename', pick: (i) => i.computer === c?.id, vars: (i) => ({ id: String(i.computer ?? ''), name: String(i.name ?? '') }) });
  const [name, setName] = useState('');
  useEffect(() => {
    if (c) {
      setName(c.name);
      rename.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  // A shown hold that ends other than by the person's own Dismiss (a read-back or Check again proved it, or another
  // page settled it) closes the dialog, as the colour dialog does: its field still holds the old name, which the
  // proved rename's new row would turn into a live rename back. After the person's own Dismiss the form stays.
  const cbs = useRef({ onDone, onClose });
  useEffect(() => { cbs.current = { onDone, onClose }; });
  const [watch] = useState(() => holdWatch({
    release: () => undefined,
    judge: () => { cbs.current.onDone(); cbs.current.onClose(); },
  }));
  useEffect(() => () => watch.drop(), [watch]);
  const heldComputer = rename.held ? String(rename.held.computer ?? '') : '';
  const heldName = rename.held ? String(rename.held.name ?? '') : '';
  const heldKey = rename.held ? JSON.stringify([heldComputer, rename.hold ?? null, heldName]) : '';
  useEffect(() => {
    // ShownHold's list holds the sent name (it names what the hold sent).
    const shown: ShownHold | null = rename.held ? { computer: heldComputer, realms: [heldName], hold: rename.hold } : null;
    watch.seen(shown, c?.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey, c?.id]);
  const clean = cleanRename(name);
  return (
    <ConfirmDialog sign="computer" overlayId="computers-dialogs-rename"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('rename.title', { name: c?.name ?? '' })}
      confirmLabel={t('rename.go')}
      busy={rename.busy}
      outcome={rename.outcome}
      // A rename that may have gone through is checked or dismissed first (the held band), never sent again.
      confirmDisabled={!!rename.held || !clean || clean === c?.name}
      onCheck={async () => { await rename.check(); onDone(); }}
      onConfirm={() => {
        if (!c || !clean) return;
        void rename.run({ id: c.id, name: clean }).then((r) => {
          if (r.outcome === 'done') {
            onDone();
            onClose();
          }
        });
      }}
    >
      {rename.held ? (
        <Held kind="rename" name={String(rename.held.name ?? '')} dismissOnly onCheck={() => undefined} onDismiss={() => watch.dismiss(rename.dismiss)} />
      ) : (
        // The dialog opens on the name to type, on the web and in a terminal (a terminal confirm opens on a field only
        // when the field asks for it, else on Cancel, where typing went nowhere and Enter cancelled).
        // The rule stands at the field before anything is sent. An old computer's own name may not keep it: no error then.
        // eslint-disable-next-line jsx-a11y/no-autofocus -- the one field this dialog is for; the web dialog focuses it too
        <TextField label={t('rename.label')} value={name} onChange={setName} description={t('rename.help')} errorMessage={name.trim() && !clean && name !== c?.name ? t('field.nameRule') : undefined} autoFocus />
      )}
    </ConfirmDialog>
  );
}

/** The computer's colour, opened from the header swatch or the Colour row. Sends only `color`, as the
 *  API keeps it (#RRGGBB), for the computer captured when it opened; like Rename it stays open while the change runs,
 *  and a change that may have gone through is checked or dismissed first, never sent again. */
export function ColourDialog({ c, onClose, onDone }: { c: Computer | null; onClose: () => void; onDone: () => void }) {
  const t = useStrings(strings);
  const save = useRunner(useSetColour(), { lock: 'computer.colour', pick: (i) => i.computer === c?.id, vars: (i) => ({ id: String(i.computer ?? ''), color: String(i.color ?? '') }) });
  const [value, setValue] = useState('');
  useEffect(() => {
    if (c) {
      setValue(computerColor(c) ?? '');
      save.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  // A shown hold that ends other than by the person's own Dismiss (a read-back or Check again proved it, or another
  // page settled it) closes the dialog: its form could send that colour again. Closing claims nothing; the list
  // reload shows the colour as it is. After the person's own Dismiss the form stays (holdWatch decides which end).
  const cbs = useRef({ onDone, onClose });
  useEffect(() => { cbs.current = { onDone, onClose }; });
  const [watch] = useState(() => holdWatch({
    release: () => undefined,
    judge: () => { cbs.current.onDone(); cbs.current.onClose(); },
  }));
  useEffect(() => () => watch.drop(), [watch]);
  const heldComputer = save.held ? String(save.held.computer ?? '') : '';
  const heldColour = save.held ? String(save.held.color ?? '') : '';
  const heldKey = save.held ? JSON.stringify([heldComputer, save.hold ?? null, heldColour]) : '';
  useEffect(() => {
    // ShownHold's list holds the sent colour (it names what the hold sent).
    const shown: ShownHold | null = save.held ? { computer: heldComputer, realms: [heldColour], hold: save.hold } : null;
    watch.seen(shown, c?.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heldKey, c?.id]);
  const next = computerColor({ color: value });
  return (
    <ConfirmDialog sign="computer" overlayId="computers-dialogs-colour"
      isOpen={c !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('colour.title', { name: c?.name ?? '' })}
      confirmLabel={t('colour.go')}
      busy={save.busy}
      outcome={save.outcome}
      confirmDisabled={!!save.held || !next || next === (c ? computerColor(c) : null)}
      onCheck={async () => { const proved = await save.check(); onDone(); return proved; }}
      onConfirm={() => {
        if (!c || !next) return;
        void save.run({ id: c.id, color: next }).then((r) => {
          if (r.outcome === 'done') {
            onDone();
            onClose();
          }
        });
      }}
    >
      {save.held ? (
        <Held kind="colour" name={c?.name ?? ''} dismissOnly onCheck={() => undefined} onDismiss={() => watch.dismiss(save.dismiss)} />
      ) : (
        <ColorPicker label={t('colour.label')} value={value} onChange={setValue} />
      )}
    </ConfirmDialog>
  );
}

/** The changed DELETE's own refusals, in the page's words (the default, and the free server's last computer), never the
 *  general permission sentence of its 403. Any other outcome is the dialog's own line. */
function deleteRefusal<O extends { kind: string; code?: string; message?: string }>(o: O | undefined, t: Translate<typeof strings>): O | undefined {
  if (!o || o.kind !== 'failed') return o;
  if (o.code === 'COMPUTER_IS_DEFAULT') return { ...o, message: t('delete.isDefault') };
  if (o.code === 'LAST_COMPUTER_ON_FREE_SERVER') return { ...o, message: t('delblock.LAST_COMPUTER_ON_FREE_SERVER') };
  return o;
}

/** `expired`: an expired computer from a project's Computers tab (its server ended or was reinstalled), deleted on the
 *  base host; no list can prove that delete, so its Check again reads the computer itself (only its 404 frees the hold).
 *  The caller keys the dialog by `expired`, so one mount never switches its change.
 *  A refusal that may come from the default (its codes, or any 409) reads the list and the default candidates again;
 *  `onRefused` (the guided delete handed off here) then takes the person back to a fresh guided read with its words;
 *  `onStale` re-reads the page's whole list (every page of it). Refused because it is the default (COMPUTER_IS_DEFAULT)
 *  outside the guided flow, the typed confirm is disarmed: its target and typed name are dropped and only the reason
 *  and Close remain, so Delete is offered again only through the page's live-default gate. Refused because it is its free
 *  server's last computer: the same, with New computer on that server (`onGet`; absent: this sign-in may not create one). */
export function DeleteComputer({ c, expired = false, onClose, onDone, onRefused, onStale, onGet }: { c: Computer | null; expired?: boolean; onClose: () => void; onDone: () => void; onRefused?: (c: Computer, words: string) => void; onStale?: () => void; onGet?: (server?: string) => void }) {
  const t = useStrings(strings);
  // Both changes are built every render (hooks stay unconditional); the runner sends the one this target needs.
  const live = useRemove();
  const gone = useRemoveExpired();
  const remove = useRunner(expired ? gone : live, { lock: 'computer.remove', pick: (i) => i.computer === c?.id, vars: (i) => ({ id: String(i.computer ?? '') }) });
  const [disarmed, setDisarmed] = useState<'default' | 'last' | null>(null);
  // Asked only of a running computer: nothing else can answer. It never holds up the dialog or its button. Not known: the
  // dialog says so, with the way to be sure where there is one. Nothing can start an expired computer: no word about it.
  const state = c === null ? null : bucket(c.status);
  const memoryHere = useMemoryHere(expired ? null : c, state === 'running');
  const name = c?.name || t('computer.this');
  const memoryLine = memoryHere === 'yes' ? t('delete.c3', { name })
    : memoryHere === 'unknown' ? t(state === 'stopped' ? 'delete.c3.maybeOff' : state === 'running' ? 'delete.c3.maybeOn' : 'delete.c3.maybe', { name })
    : null;
  useEffect(() => {
    if (c) remove.reset();
    setDisarmed(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id]);
  // Every delete is proved only by the computer's own 404 on the base host (computerGone): a computer missing from
  // the realm's list may only have moved out of that realm. A live delete reads the list again first (its declared
  // read, which proves nothing by itself). A computer still there, or no answer, keeps it held.
  const checkLive = async () => {
    await remove.check().catch(() => false);
    await checkExpired();
  };
  const checkExpired = async () => {
    if (c && (await remove.prove(async () => (await computerGone(c.id)) === true))) {
      settleGone(c.id);
      void loadRealms().catch(() => undefined); // the menu's count of each realm
      onDone();
      onClose();
    }
  };
  return (
    <>
    <Dialog sign="computer" overlayId="computers-dialogs-delete-refused"
      isOpen={c !== null && disarmed !== null}
      onOpenChange={(o) => !o && onClose()}
      title={t('delete.title', { name })}
      {...colourInTitle(c)}
      body={t(disarmed === 'last' ? 'delblock.LAST_COMPUTER_ON_FREE_SERVER' : 'delete.isDefault')}
      {...(disarmed === 'last' && onGet ? { primaryLabel: t('gdel.get'), onPrimary: () => { onClose(); onGet(c?.server_id ?? undefined); } } : {})}
      cancelLabel={t('gdel.close')}
    />
    <DangerConfirm sign="computer" overlayId="computers-dialogs-delete"
      isOpen={c !== null && disarmed === null}
      onOpenChange={(o) => !o && onClose()}
      title={t('delete.title', { name })}
      {...colourInTitle(c)}
      // A held delete says so once: the band carries the one Check again (its proof), and the dialog's own outcome
      // line stays hidden while held.
      body={remove.held ? (
        <Held kind="remove" name={c?.name ?? ''} onCheck={expired ? checkExpired : checkLive} onDismiss={remove.dismiss} />
      ) : t('delete.body')}
      confirmText={c?.name ?? ''}
      {...(remove.held ? {} : {
        lose: [{ sign: 'folder' as const, text: t('delete.c1') }, { sign: 'web' as const, text: t('delete.c2') }, ...(memoryLine ? [{ sign: 'book' as const, text: memoryLine }] : [])],
        // An expired computer's server is gone already.
        ...(expired ? {} : { stays: t('delete.stays') }),
      })}
      confirmIcon="trash"
      confirmLabel={t('delete.go')}
      busy={remove.busy}
      outcome={remove.held ? undefined : deleteRefusal(remove.outcome, t)}
      onCheck={expired ? checkExpired : checkLive}
      onConfirm={() => {
        if (!c || remove.held) return;
        void remove.run({ id: c.id }).then((r) => {
          if (r.outcome === 'done') {
            settleGone(c.id);
            void loadRealms().catch(() => undefined);
            onDone();
            onClose();
          } else if (deleteRefusedForDefault(r)) {
            void refreshDefaults();
            onStale?.();
            if (onRefused) onRefused(c, deleteRefusal<{ kind: string; code?: string; message?: string }>({ kind: 'failed', ...(r.code ? { code: r.code } : {}) }, t)?.message ?? t('delete.changed'));
            else if (r.code === 'COMPUTER_IS_DEFAULT') setDisarmed('default');
            else if (r.code === 'LAST_COMPUTER_ON_FREE_SERVER' && onGet) setDisarmed('last');
          }
        });
      }}
    />
    </>
  );
}
