// Show: "Show my screen" (on a phone "Take a photo" and "Choose a photo") in the chat input's add menu, for every composer that takes
// files. showing.ts holds the rules; this draws them and hands the composer its parts, as DisplayShot does:
//   items    the rows of the add menu (ways.ts says which ones this browser offers)
//   note     one line above the box: the browser asks, or why no picture came
//   inputs   a phone's camera and photo chooser
//   dialog   the picture before it goes, or how to paste a screenshot
// Nothing here talks to an AI. What leaves is a file through `onAddFiles`, on the person's press: a chip they see and can take off.
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
import { isFramed } from '@core';
import type { ComposerNote } from '../agent/Composer';
import agentStrings from '../agent/Conversation.strings.en.json';
import { IconButton } from '../controls/Button';
import { Stack } from '../layouts/Stack';
import { Dialog } from '../overlays/Dialog';
import type { MenuAction } from '../overlays/Menu';
import { useStrings } from '../strings';
import { PictureEditor } from './PictureEditor';
import type { Edit } from './pixels';
import { abilityOf, browserFacts, browserScreen, systemOf } from './screen';
import { Showing, type Said } from './showing';
import { waysFor, type WayId } from './ways';
import strings from './Show.strings.en.json';
import s from './Show.module.css';

/** What a host says for its composer to take a picture (a ComposerScreenshot says it too). */
export interface ShowPlace {
  /** The chat this composer writes to: a picture asked for in another chat adds nothing here. */
  readonly chat: string;
  /** How many more pictures the message takes. */
  readonly room: number;
  /** Why the chat takes no files now, in the host's words; '' or absent when it does. */
  readonly refused?: string;
  /** The chat reads another file and takes none meanwhile. It says so itself; here the press only waits. */
  readonly busy?: boolean;
  /** The chat's model reads no pictures, as far as the host knows: said on every way, which stays open (the model can be changed). */
  readonly blind?: boolean;
  /** The host's own item (its id in the add menu) that these items follow; absent: they come first. With it the menu is kept short too:
   *  no line under an item, and none where the browser can take no picture (elsewhere it tells how to paste a screenshot). */
  readonly after?: string;
}
/** A host that says neither: it refuses what it cannot take when it comes, as it does with a pasted picture. */
const ANY: ShowPlace = { chat: '', room: 1 };

export interface ShowParts { items: MenuAction[]; note: ComposerNote | null; inputs: ReactNode; dialog: ReactNode }

/** `place` false: this composer cannot take a picture. */
export function useShow(place: ShowPlace | false | null | undefined, onAddFiles: ((files: readonly File[]) => void) | undefined, inputRef: RefObject<HTMLTextAreaElement | null>): ShowParts {
  const t = useStrings(strings);
  const tt = useStrings(agentStrings);
  const add = useRef(onAddFiles);
  add.current = onAddFiles;
  const [showing] = useState(() => new Showing({
    port: browserScreen,
    now: () => Date.now(),
    add: (files) => add.current?.(files),
    back: () => inputRef.current?.focus({ preventScroll: true }),
  }));
  const { step, said } = useSyncExternalStore(showing.subscribe, showing.read, showing.read);
  const { chat, room, refused, busy = false, blind = false, after } = place || ANY;
  useEffect(() => () => showing.end(), [chat, showing]);
  const camera = useRef<HTMLInputElement>(null), photos = useRef<HTMLInputElement>(null);
  /** The box that stands on the picture and is not used yet (PictureEditor.tsx writes it). */
  const open = useRef<Edit | null>(null);
  if (place === false || !onAddFiles) return { items: [], note: null, inputs: null, dialog: null };

  const { platform, ...facts } = browserFacts();
  const ability = abilityOf({ platform, ...facts });
  const system = systemOf(platform);
  /** Why no picture can be added now. */
  const full = refused || (room <= 0 ? t('off.full') : '');
  const off = full || (ability === 'screen' && isFramed() ? t('off.framed') : '');
  const begin = (id: WayId) => {
    if (id === 'photo') camera.current?.click();
    else if (id === 'choose') photos.current?.click();
    else if (ability === 'screen') void showing.picture();
    else showing.paste();
  };
  const short = after !== undefined;
  const items = (short && ability === 'paste' ? [] : waysFor(ability)).map((w): MenuAction => ({
    id: `show-${w.id}`, label: t(w.label), icon: w.icon, ...(blind ? { description: t('blind') } : w.desc && !short ? { description: t(w.desc) } : {}),
    ...(off ? { isDisabled: true, disabledReason: off } : busy ? { isDisabled: true } : {}),
    onAction: () => { if (!off && !busy) begin(w.id); },
  }));

  const picked = (el: HTMLInputElement) => {
    const files = [...(el.files ?? [])];
    // Cleared so the same photo can be taken again after it is removed.
    el.value = '';
    if (files.length) add.current?.(files);
  };
  const inputs = ability === 'camera' && (
    <>
      <input ref={camera} className={s.file} type="file" accept="image/*" capture="environment" tabIndex={-1} aria-hidden="true" onChange={(e) => picked(e.target)} />
      {/* The kinds by name: an iPhone then hands over a JPEG, not its own HEIC, which no chat takes. */}
      <input ref={photos} className={s.file} type="file" accept="image/jpeg,image/png,image/gif,image/webp" multiple tabIndex={-1} aria-hidden="true" onChange={(e) => picked(e.target)} />
    </>
  );

  const words: Record<Said, string> = { system: t(system === 'mac' ? 'said.system.mac' : 'said.system'), failed: t('said.failed'), large: t('said.large') };
  const note: ComposerNote | null = step.k === 'asking' ? { key: 'show', text: t('asking'), status: true, busy: true }
    : said && step.k === 'none' ? { key: 'show', text: words[said], warn: true, status: true, end: <IconButton icon="x" size="sm" label={tt('agent.shot.dismiss')} onPress={() => showing.dismiss()} /> }
      : null;

  const close = (isOpen: boolean) => { if (!isOpen) showing.end(); };
  const use = () => { if (open.current) showing.edit(open.current); void showing.use(); };
  // The person goes on in the message box: its words belong to the picture, and a screenshot is pasted there. The dialog's own rule
  // (kit useFocusReturn) takes only a place that says it takes focus.
  const toBox = () => { inputRef.current?.setAttribute('tabindex', '0'); return inputRef.current; };
  const dialog = step.k === 'picture' ? (
    <Dialog isOpen onOpenChange={close} size="lg" className={s.wide} overlayId="show-picture" title={t('way.picture')} body={t('picture.body')} primaryLabel={t('picture.use')} onPrimary={use} primaryDisabled={step.busy || busy || full !== ''} closeFocus={toBox}>
      <Stack gap={2}>
        <PictureEditor px={step.px} edits={step.edits} busy={step.busy} open={open} onEdit={(e) => showing.edit(e)} onUndo={() => showing.undo()} onAgain={() => { void showing.picture(); }} />
        {said || full ? <p className={s.warn} role="alert">{said ? words[said] : full}</p>
          : blind ? <p className={s.warn}>{t('blind')}</p>
          : step.whole && step.edits.length === 0 && <p className={s.hint}>{t('picture.whole')}</p>}
      </Stack>
    </Dialog>
  ) : step.k === 'paste' && (
    <Dialog isOpen onOpenChange={close} overlayId="show-paste" title={t('way.picture')} body={t('paste.body')} cancelLabel={t('paste.ok')} closeFocus={toBox}>
      <ol className={s.steps}>
        <li>{t(`paste.${system}`)}</li>
        <li>{t('paste.then')}</li>
      </ol>
    </Dialog>
  );
  return { items, note, inputs, dialog };
}
