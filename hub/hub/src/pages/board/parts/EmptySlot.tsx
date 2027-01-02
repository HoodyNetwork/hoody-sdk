// An empty slot: "＋ Add a program" opens the picker anchored to it (a sheet on phones),
// up to 3 recent picks as one-click buttons, and Close; the Board's only slot has no header (no Close, no drag) and no
// active outline.
// The Board's only slot, empty (a first visit, a new Board, a Board whose last tile closed): four ready Boards with the one
// yellow button, and beside them one program, More programs (the picker), Open a terminal and the recent picks. With no current computer in the Board's list there is no Open a
// terminal; with one that is not running it stays, off, and says why.
// The add flow: the picker is a window over the Board; Add gets the focus back when it closes. Add names its key (N) in its tooltip only, as the bar's
// Add does (no key cap in the label), and only on the slot N opens (the Board's first empty slot, addKey).
// A form filled in inside the picker (SSH, a browser with options, a new page) is never dropped by a press beside it or Escape: the kit's
// "Discard changes?" is asked first.
import { Button, Dialog, IconButton, SignText, Tooltip, cx, noServerYet, pressClasses, tells, useIsPhone, useServerStep, useStrings } from '@kit';
import { type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode, useState } from 'react';
import type { Tile, TileRef } from '../model/boards';
import type { BoardComputer } from '../computers';
import { usePitched } from '../../noserver/links';
import { AppsLine } from './AppsLine';
import pitchWords from './pitch.strings.en.json';
import { FirstTile, type FirstStep } from './FirstTile';
import { PageLead } from '@kit/look';
import first from './ready.module.css';
import { programSigns } from './programSigns';
import { ReadyLayouts, type ReadyProps } from './ReadyLayouts';
import { useT } from './text';
import s from './board.module.css';
import { Picker, type PickerProps } from './Picker';

const tellsWelcome = tells('data-with-welcome', `.${s.tabsPanel}`);

/** The welcome's quick action: open a new terminal on the current computer, or why it cannot (the computer is not running). */
export type QuickTerminal = { readonly open: () => void } | { readonly off: string };

export interface EmptySlotProps {
  domId: string;
  style?: CSSProperties;
  active: boolean;
  hidden: boolean;
  /** The Board's only slot: no Close, and the welcome card with a primary Add. */
  only: boolean;
  keys: boolean;
  /** The slot Add and N open the picker on (the Board's first empty slot): its Add names N, in its tooltip and
   *  aria-keyshortcuts. */
  addKey?: boolean;
  pickerOpen: boolean;
  onPickerOpen: (open: boolean, start?: FirstStep) => void;
  picker: Omit<PickerProps, 'onPick' | 'onDirty'>;
  /** Another number: the window's contents start anew, also while it is still closing (a link opens it again at once). */
  pickerRound?: number;
  recents: ReadonlyArray<{ tile: TileRef; label: string }>;
  onPick: (t: Tile) => void;
  onClose: () => void;
  onActivate: () => void;
  /** Drag feedback: 'hold' while a touch press waits for its hold (a bar fills the header), 'press' while a
   *  draggable header is held or dragged (grabbing cursor, selected header, accent outline). */
  pressed?: 'hold' | 'press';
  onHeadPointerDown?: (e: ReactPointerEvent) => void;
  /** The welcome's Open a terminal (the Board's only slot); absent with no current computer. */
  current?: BoardComputer | undefined;
  openComputer?: (() => void) | undefined;
  ready?: ReadyProps;
  /** The page's title on a phone, where the empty Board draws the head, and its Boards menu. */
  name?: string | undefined;
  boards?: ReactNode;
  terminal?: QuickTerminal | null;
  /** An app opens in this slot (AppOpening): the slot is that app's tile, and offers nothing else. */
  opening?: { readonly name: string; readonly body: ReactNode } | undefined;
  /** An app of the line "Apps on atlas" was pressed and has to be opened first. */
  onOpenApp?: ((app: string, name: string) => void) | undefined;
}

export function EmptySlot(p: EmptySlotProps) {
  const t = useT();
  const phone = useIsPhone();
  const words = useStrings(pitchWords);
  const pitched = usePitched();
  const noServer = noServerYet(useServerStep()?.mode) || pitched;
  // A form in the picker holds what the person typed.
  const [filled, setFilled] = useState(false);
  const [start, setStart] = useState<FirstStep>();
  const [wasOpen, setWasOpen] = useState(p.pickerOpen);
  if (wasOpen !== p.pickerOpen) {
    setWasOpen(p.pickerOpen);
    if (!p.pickerOpen) { setStart(undefined); setFilled(false); }
  }
  const openAt = (next: FirstStep) => {
    setStart(next);
    p.onPickerOpen(true, next);
  };
  const key = p.keys && !!p.addKey;
  // One tree whether or not the slot names N (a slot's activation on pointer down must not remount the pressed Add):
  // only the tooltip's shortcut and aria-keyshortcuts change.
  const add = (
    <>
      <Tooltip content={t('empty.add')} {...(key ? { shortcut: 'N' } : {})}>
        <Button variant="secondary" icon="plus" {...(key ? { 'aria-keyshortcuts': 'N' } : {})} onPress={() => p.onPickerOpen(true)}>
          {t('empty.add')}
        </Button>
      </Tooltip>
      <Dialog
        overlayId="board-add-tile"
        sign="board"
        title={t('picker.title')}
        why={t('picker.whyAdd')}
        safe={t('picker.safe')}
        className={s.pickWindow}
        guardParams={['win']}
        // A form filled in asks first; the pick itself closes the window without a question.
        dirty={filled}
        isOpen={p.pickerOpen}
        onOpenChange={p.onPickerOpen}
      >
        <Picker key={p.pickerRound ?? 0} {...p.picker} {...(start ? { start } : {})} onDirty={setFilled} onInstall={() => p.onPickerOpen(false)} onPick={(x) => p.onPick(x)} />
      </Dialog>
    </>
  );
  const recents = p.recents.length > 0 && (
    <div className={s.recents} aria-label={t('empty.recent')} role="group">
      {p.recents.slice(0, 3).map((r) => (
        <Button key={r.label} chip={false} onPress={() => p.onPick(r.tile)}>
          <SignText sign={{ pixel: programSigns[r.tile.program] }}>{r.label}</SignText>
        </Button>
      ))}
    </div>
  );
  const ready = p.ready && <ReadyLayouts key={p.domId} {...p.ready} openComputer={p.openComputer} />;
  const only = p.only && !p.opening;
  return (
    <div
      id={p.domId}
      role="group"
      aria-label={p.opening?.name || t('empty.chip')}
      className={cx(s.tile, s.empty, only && s.welcomeSlot, p.active && !only && s.active,p.hidden && s.hidden, pressClasses(p.pressed).card)}
      style={p.style}
      {...(p.hidden ? { inert: true, 'aria-hidden': true } : {})}
      {...(p.pressed === 'hold' ? { 'data-pressed': 'hold' } : p.pressed === 'press' ? { 'data-pressed': 'press' } : {})}
      onPointerDownCapture={p.onActivate}
    >
      {/* The header is the drag handle only; Close is its one button. The Board's only slot has neither (nothing to drag
          or close), so an empty Board shows its welcome alone, without a blank tile strip or the active outline. */}
      {!only && (
        <div className={cx(s.head, s.emptyHead, pressClasses(p.pressed).head)} style={pressClasses(p.pressed).headStyle} onPointerDown={p.onHeadPointerDown}>
          {p.opening && <span className={s.openingName}>{p.opening.name}</span>}
          <IconButton icon="x" label={t(p.opening ? 'tile.close' : 'tile.closeEmptyTip')} shortcut={p.keys && p.active ? 'X' : undefined} size="sm" onPress={p.onClose} excludeFromTabOrder={!p.active} />
        </div>
      )}
      <div ref={only ? tellsWelcome : undefined} className={cx(s.emptyBody, only && s.welcomeBody, p.opening && s.openingBody)} data-bar-out={only ? 'host' : undefined}>
        {p.opening ? p.opening.body : only ? (
          <div className={first.surface} data-bar-in="host">
            {phone && <div className={first.phoneHead}><PageLead low title={p.name ?? t('title')} scene="board" {...(p.boards ? { more: p.boards } : {})} /></div>}
            {/* Keep the picker and its draft mounted while the computer list loads. */}
            {!pitched && ready}
            <div key="one" className={first.line} role="group" aria-label={pitched ? words('start') : t('start.one')}>
              {pitched ? <h2 className={first.oneTitle}>{words('start')}</h2> : <span className={first.lineName}>{t('start.one')}</span>}
              {p.current ? <FirstTile computer={p.current} open={openAt} pick={p.onPick} terminal={p.terminal && 'open' in p.terminal ? p.terminal.open : undefined} /> : (
                <>
                  <Button variant={pitched ? 'primary' : 'secondary'} onPress={() => openAt({ step: 'link' })}><SignText sign={{ pixel: 'plug' }}>{t('picker.web')}</SignText></Button>
                  {/* An SSH connection runs in a terminal of one's own computer. */}
                  {!noServer && <Button onPress={() => openAt({ step: 'ssh' })}><SignText sign={{ pixel: 'key' }}>{t('picker.ssh')}</SignText></Button>}
                  <Button onPress={() => openAt({ step: 'computer', tab: 'pages' })}><SignText sign={{ pixel: 'hub' }}>{t('start.page')}</SignText></Button>
                </>
              )}
              {add}
            </div>
            {recents && <div className={first.line}><span className={first.lineName}>{t('empty.recent')}</span>{recents}</div>}
            {/* With no server the tiles that need none come first. */}
            {pitched && ready}
            {/* Last: its apps are read after the Board is drawn, and nothing under it can move then. */}
            {p.current && <AppsLine computer={p.current} open={openAt} openApp={p.onOpenApp} pick={p.onPick} />}
          </div>
        ) : (
          <>
            {add}
            {recents}
          </>
        )}
      </div>
    </div>
  );
}
