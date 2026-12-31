// One read for both frames. Changing the available room keeps the file and its pending read.
import { ActionMenu, type ActionMenuProps, Button, CodeBlock, ComputerReads, CopyField, Drawer, EmptyState, Facts, IconButton, Row, RowNote, Skeleton, Stack, SubSection, formatBytes, formatDateTime, askOn, useAskDock, useGo, useElementWidth, useIsPhone, useNow, useSearch, useStrings, SegmentedControl, TextButton } from '@kit';
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useCurrentComputer } from '@core';
import type { FilesComputer } from './data';
import { useFolderShares, usePlaceRoot, usePreviewSlot } from './places/frame';
import { pageHref, searchAt } from './places/places.pure';
import placeStrings from './places/strings.en.json';
import { runningOf } from './shares/section';
import { shareState } from './shares/state';
import shareStrings from './shares/strings.en.json';
import transferStrings from './transfers/transfers.strings.en.json';
import { portal } from './places/portal';
import { Laid, canLay } from './places/Laid';
import deskStrings from './places/desk.strings.en.json';
import d from './places/desk.module.css';
import { previewLang } from './lang';
import { displayName, parentOf, partsOf } from './logic';
import { PreviewImage } from './PreviewImage';
import { TEXT_LINES, fileLink, openLink, previewKind, type LinkKind } from './ro';
import { usePreview } from './ro.data';
import s from './files.module.css';
import strings from './strings.en.json';
import versionStrings from './Versions.strings.en.json';
import archiveStrings from './Archive.strings.en.json';

/** `line`: the preview starts there (a link that named one), not at the top. */
export interface PreviewFile { readonly path: string; readonly name: string; readonly size: number | null; readonly line?: number | undefined }

/** Where the file is, for the drawer's second line: its folder's name, or the computer's at the top. */
const whereOf = (c: FilesComputer, file: PreviewFile): string => (parentOf(file.path) === '/' ? c.name : displayName(parentOf(file.path)));

/** whyNot says why a link of a kind can't be built for this file (the row menu's reasons), so a button that is off
 *  says why once below the row, as the row menu does. openWith: Open in ‹Top› once its check found it,
 *  and Open with… always (null: the computer can't start programs from Files now). */
export function Preview({ c, file, canChange, by = 'text', whyNot, onClose, openWith, archive, details, onVersions }: {
  c: FilesComputer;
  file: PreviewFile;
  details?: { modified: number | null; kind: string };
  canChange: boolean;
  /** What its name says it is: a text the editor can hold, something a browser shows or plays, or neither. Only a text is read as one;
   *  beside the folder its first button is Edit, and a film's or a sound's is the viewer. */
  by?: 'text' | 'media' | 'other';
  /** Its earlier versions, where the program holds any. */
  onVersions?: () => void;
  whyNot: (kind: LinkKind) => string | null;
  onClose: () => void;
  openWith?: (decodedText: boolean) => { top: ReactNode; choose: (() => void) | null; off?: string };
  /** An archive the files program opens: Look inside, and Extract here… unless `extractOff` says why not. */
  archive?: { look: () => void; extract: () => void; extractOff: string | null };
}) {
  const t = useStrings(strings);
  const tt = useStrings(archiveStrings);
  const td = useStrings(deskStrings);
  const tv = useStrings(versionStrings);
  const [plain, setPlain] = useState(false);
  const phone = useIsPhone();
  const current = useCurrentComputer();
  const dock = useAskDock();
  const side = usePreviewSlot();
  const show = side?.show;
  useLayoutEffect(() => {
    if (!show) return;
    show(true);
    return () => show(false);
  }, [show]);
  const closer = side?.closePreview;
  useLayoutEffect(() => {
    if (!closer) return;
    closer.current = onClose;
    return () => { closer.current = null; };
  }, [closer, onClose]);
  const slot = side?.slot;
  useLayoutEffect(() => {
    slot?.closest('[data-detail-scroll]')?.scrollTo?.({ top: 0 });
  }, [slot, file.path]);
  useLayoutEffect(() => {
    if (!slot) return;
    const doc = slot.ownerDocument;
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
      if (doc.querySelector('[aria-modal="true"], [role="menu"], [role="listbox"]')) return;
      if (doc.activeElement?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return;
      // Before the table handles Escape to clear its checked rows.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    };
    doc.addEventListener('keydown', escape, true);
    return () => doc.removeEventListener('keydown', escape, true);
  }, [slot, onClose]);
  // A line asked for is the first one shown. Past the file's end, or when the person asks, it is read from the top.
  const [topOf, setTopOf] = useState('');
  const asked = `${file.path}:${file.line ?? ''}`;
  const from = file.line && topOf !== asked ? file.line : 1;
  const { state, retry } = usePreview(c, file.path, file.name, true, from, by === 'text');
  const past = from > 1 && state.kind === 'text' && state.lines === 0;
  useLayoutEffect(() => { if (past) setTopOf(asked); }, [past, asked]);
  const name = displayName(file.name);
  const download = fileLink(c, file.path, 'download');
  const view = fileLink(c, file.path, 'view');
  const edit = canChange ? fileLink(c, file.path, 'edit') : '';
  const where = whereOf(c, file);
  // Open in ‹program› once the page's check found one, Open with… while this key can start programs, else why not.
  const { top = null, choose = null, off: owWhy } = openWith?.(state.kind === 'text') ?? {};
  // Why a way is off, in the words the row menu uses; null while it is on.
  const downloadWhy = download ? null : whyNot('download');
  const viewWhy = view ? null : whyNot('view');
  const editWhy = canChange && !edit ? whyNot('edit') : null;
  const downloadOff = downloadWhy ? t('preview.actionOff', { action: t('action.download'), why: downloadWhy }) : null;
  const extractOff = archive?.extractOff ? t('preview.actionOff', { action: tt('action.extract'), why: archive.extractOff }) : null;
  // Open with… while the computer runs but this key can't start programs: shown, off, with its reason.
  const owOff = !choose && owWhy ? t('preview.actionOff', { action: t('ow.openWith'), why: owWhy }) : null;

  const body = state.kind === 'loading' ? <Skeleton variant="text" rows={6} />
    : state.kind === 'image' ? <PreviewImage url={state.url} alt={t('preview.alt', { name })} />
      : state.kind === 'text' ? (
        state.lines === 0
          ? <EmptyState size="sm" icon="notes" title={t('preview.emptyText')} />
          : canLay(file.name) && !plain && from === 1 ? <Laid name={name} text={state.text} />
          : <CodeBlock code={state.text} lang={previewLang(file.name, state.text) ?? 'plain'} // reason: a file of no known language (or too long to colour) shows as typed
            label={t('preview.textLabel', { name })} wrap footer={state.more ? t(from > 1 ? 'preview.moreFrom' : 'preview.more', { count: TEXT_LINES }) : undefined} />
      ) : state.kind === 'failed' ? <ComputerReads failures={[{ id: file.path, context: t('preview.failed'), error: state.error, retry }]} words={{ access: t('preview.refused') }} />
        : <EmptyState size="sm" icon={state.kind === 'gone' ? 'not-found' : 'notes'} title={t(`preview.${state.kind}`)} />;

  // Without an address there is nothing to open, whether or not a reason is known.
  const offFor = (address: string, why: string | null): string | null => (address ? null : why ?? t('ro.noAddress'));
  const subtitle = file.size === null ? where : `${where} · ${formatBytes(file.size)}`;
  const reason = downloadOff ?? t('preview.note');
  const downloadButton = <Button variant={side ? 'secondary' : 'primary'} icon="download" isDisabled={!download} {...(downloadOff ? { disabledReason: downloadOff } : {})} onPress={() => openLink(download)}>{t('action.download')}</Button>;
  const ways = (
    <Ways
      phone={phone}
      viewWhy={viewWhy}
      onView={view ? () => openLink(view) : null}
      canEdit={canChange}
      editWhy={editWhy}
      onEdit={edit ? () => openLink(edit) : null}
      top={top}
      choose={choose}
      chooseOff={owOff}
      onLook={archive ? archive.look : null}
      onExtract={archive ? archive.extract : null}
      extractOff={extractOff}
    />
  );

  // Prefill only the dock of the computer being previewed. A quoted path is data,
  // and leaving start unset lets the person edit the question before anything is sent.
  const canAsk = askOn() && current?.container.id === c.id && !/[a-f0-9]{24}/i.test(file.path) && (state.kind === 'text' || state.kind === 'image');
  const askNow = () => {
    if (dock.open({ computer: c.id, source: t('title'), text: t('preview.draft', { path: JSON.stringify(file.path) }) })) onClose();
  };
  const ask = canAsk ? <Button icon="agent" onPress={askNow}>{t('preview.ask')}</Button> : null;
  const versions = onVersions ? <Button icon="history" onPress={onVersions}>{tv('title')}</Button> : null;
  const info = <FileDetails c={c} file={file} {...(side ? {} : { details })} />;

  // A file with a layout of its own can be read as it is written too.
  const how = from > 1 && state.kind === 'text' && state.lines > 0 ? (
    <Row wrap><RowNote>{t('preview.fromLine', { line: from })}</RowNote><TextButton onPress={() => setTopOf(asked)}>{t('preview.fromTop')}</TextButton></Row>
  ) : state.kind === 'text' && state.lines > 0 && canLay(file.name) && !side ? (
    <Row>
      <SegmentedControl<'laid' | 'text'> label={td('look.how')} value={plain ? 'text' : 'laid'} onChange={(v) => setPlain(v === 'text')} items={[{ id: 'laid', label: td('look.drawn') }, { id: 'text', label: td('look.text') }]} />
    </Row>
  ) : null;

  if (side) return side.slot ? portal(
    <div className={d.look}>
      <header className={d.lookHead}>
        <div aria-live="polite">
          <h2 data-literal="" title={name}>{name}</h2>
          <p>
            {details ? <span>{details.kind}</span> : null}
            {file.size === null ? null : <span>{formatBytes(file.size)}</span>}
            {details?.modified != null ? <span>{formatDateTime(details.modified)}</span> : null}
          </p>
        </div>
        <span>
          <IconButton icon={side.wide ? 'minimize' : 'maximize'} label={td(side.wide ? 'look.narrow' : 'look.wide')} onPress={() => side.setWide(!side.wide)} />
          <IconButton icon="x" label={t('preview.close')} onPress={onClose} />
        </span>
      </header>
      <LookActs
        top={by === 'media' || (by === 'text' && canChange) ? null : top}
        topLikely={by === 'text' && !canChange && !!top}
        flip={from === 1 && state.kind === 'text' && state.lines > 0 && canLay(file.name) ? { to: td(plain ? 'look.drawn' : 'look.text'), back: td(plain ? 'look.text' : 'look.drawn'), go: () => setPlain(!plain) } : null}
        viewFirst={by === 'media' && previewKind(file.name) !== 'image'}
        edit={canChange ? { first: by === 'text', why: offFor(edit, editWhy), go: () => openLink(edit) } : null}
        look={archive?.look ?? null}
        extract={archive ? { why: archive.extractOff, go: archive.extract } : null}
        ask={canAsk ? askNow : null}
        download={{ why: offFor(download, downloadWhy), go: () => openLink(download) }}
        view={{ why: offFor(view, viewWhy), go: () => openLink(view) }}
        choose={choose || owWhy ? { why: choose ? null : owWhy ?? null, go: () => choose?.() } : null}
        versions={onVersions ?? null}
      />
      <div className={d.lookBody}>{how}{body}</div>
      {info}
    </div>, side.slot,
  ) : null;

  return (
    <Drawer sign="folder" resizeKey="files-preview" overlayId="files-preview" height="fit"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={name}
      subtitle={subtitle}
      size="md"
      cancel={t('preview.close')}
      {...(downloadOff ? { reasonIcon: 'warn' as const } : {})}
      reason={reason}
      primary={downloadButton}
    >
      <div className={phone ? `${s.preview} ${s.previewWhole}` : s.preview}>
        <div className={s.previewBody}>{how}{body}</div>
        {ask}
        {versions}
        {versions ? <RowNote>{tv('which')}</RowNote> : null}
        {ways}
        {info}
      </div>
    </Drawer>
  );
}

/** One thing to do with the file; `why`: it is off, and that is the reason. */
interface LookAct { readonly why: string | null; readonly go: () => void }

/** About how wide small buttons with these words are, side by side with the dots after them. */
const roomFor = (words: readonly string[]): number =>
  words.reduce((sum, w) => sum + 26 + Array.from(w).reduce((n, ch) => n + (ch.codePointAt(0)! > 0x2e7f ? 14 : 6.3), 0), 56);

/** The one row over a file beside its folder: what suits the file first (Edit for a text, Look inside for an archive, else the program
 *  that opens it), then Ask and Download, and everything else behind the dots. Where the panel is narrow Ask goes behind them too. */
function LookActs({ top, topLikely, flip, viewFirst, edit, look, extract, ask, download, view, choose, versions }: {
  /** `top` finds its program by itself and may draw nothing; `topLikely`: keep room for it. `flip`: the other way to read the same file, and the
   *  words of the way back (the room is kept for the longer, so a press moves nothing). */
  top: ReactNode; topLikely: boolean; flip: { to: string; back: string; go: () => void } | null; viewFirst: boolean; edit: (LookAct & { first: boolean }) | null; look: (() => void) | null; extract: LookAct | null; ask: (() => void) | null;
  download: LookAct; view: LookAct; choose: LookAct | null; versions: (() => void) | null;
}) {
  const t = useStrings(strings);
  const tt = useStrings(archiveStrings);
  const tv = useStrings(versionStrings);
  const box = useRef<HTMLDivElement>(null);
  const width = useElementWidth(box, true);
  const first = edit?.first ? edit : null;
  const lead = first ? t('action.edit') : viewFirst ? t('action.view') : look ? tt('action.look') : null;
  const askFits = !width || roomFor([...(lead ? [lead] : []), ...(topLikely ? [t('ow.openIn', { p: 'Nano' })] : []), t('preview.ask'), t('action.download'), ...(flip ? [flip.to.length > flip.back.length ? flip.to : flip.back] : [])]) <= width;
  const off = (why: string | null) => ({ isDisabled: !!why, ...(why ? { disabledReason: why } : {}) });
  const items: ActionMenuProps['items'] = [
    ...(ask && !askFits ? [{ id: 'ask', label: t('preview.ask'), icon: 'agent' as const, opens: true, onAction: ask }] : []),
    ...(viewFirst ? [] : [{ id: 'view', label: t('action.view'), icon: 'eye' as const, external: true, ...off(view.why), onAction: view.go }]),
    ...(edit && !first ? [{ id: 'edit', label: t('action.edit'), icon: 'pen' as const, external: true, ...off(edit.why), onAction: edit.go }] : []),
    ...(extract ? [{ id: 'extract', label: tt('action.extract'), icon: 'file-archive' as const, opens: true, ...off(extract.why), onAction: extract.go }] : []),
    ...(choose ? [{ id: 'choose', label: t('ow.openWith'), icon: 'programs' as const, opens: true, ...off(choose.why), onAction: choose.go }] : []),
    ...(versions ? [{ id: 'versions', label: tv('title'), icon: 'history' as const, opens: true, description: tv('which'), onAction: versions }] : []),
  ];
  const editOff = first?.why ? t('preview.actionOff', { action: t('action.edit'), why: first.why }) : null;
  const viewOff = viewFirst && view.why ? t('preview.actionOff', { action: t('action.view'), why: view.why }) : null;
  const downloadOff = download.why ? t('preview.actionOff', { action: t('action.download'), why: download.why }) : null;
  return (
    <Stack gap={2}>
      <div ref={box} className={d.lookActs}>
        {first ? <Button size="sm" chip={false} isDisabled={!!editOff} {...(editOff ? { disabledReason: editOff } : {})} onPress={first.go}>{t('action.edit')}</Button> : null}
        {viewFirst ? <Button size="sm" chip={false} iconEnd="external" isDisabled={!!viewOff} {...(viewOff ? { disabledReason: viewOff } : {})} onPress={view.go}>{t('action.view')}</Button> : null}
        {!first && !viewFirst && look ? <Button size="sm" chip={false} onPress={look}>{tt('action.look')}</Button> : null}
        {top}
        {ask && askFits ? <Button size="sm" chip={false} onPress={ask}>{t('preview.ask')}</Button> : null}
        <Button size="sm" chip={false} icon="download" isDisabled={!!downloadOff} {...(downloadOff ? { disabledReason: downloadOff } : {})} onPress={download.go}>{t('action.download')}</Button>
        {items.length > 0 ? <ActionMenu size="sm" label={t('preview.ways')} items={items} /> : null}
        {flip ? <span className={d.lookFlip}><Button size="sm" variant="ghost" onPress={flip.go}>{flip.to}</Button></span> : null}
      </div>
      {editOff ? <RowNote>{editOff}</RowNote> : null}
      {viewOff ? <RowNote>{viewOff}</RowNote> : null}
      {downloadOff ? <RowNote>{downloadOff}</RowNote> : null}
    </Stack>
  );
}

/** A folder share describes access to a path, never evidence that the recipient opened the file. */
function FileDetails({ c, file, details }: { c: FilesComputer; file: PreviewFile; details?: { modified: number | null; kind: string } }) {
  const t = useStrings(strings);
  const tt = useStrings(transferStrings);
  const th = useStrings(shareStrings);
  const tp = useStrings(placeStrings);
  const root = usePlaceRoot(c.id, file.path);
  const shares = useFolderShares();
  const search = useSearch();
  const go = useGo();
  const now = Math.floor(useNow(true, 30_000) / 1000);
  const rows = shares?.rows.filter((row) => row.sourceComputerId === c.id && file.path.startsWith(`${row.sourcePath}/`)) ?? [];
  // The folder it lies in: by the place's own name where the folder is a place, else as it is called on the disk.
  const folder = parentOf(file.path);
  const inFolder = root?.path === folder ? root.name : displayName(partsOf(folder).at(-1) ?? '');
  return (
    <Stack gap={3}>
      <Facts layout="spec" columns={1} items={[
        { label: tt('col.computer'), value: c.name },
        ...(folder !== '/' && inFolder ? [{ label: t('kind.folder'), value: inFolder }] : []),
        ...(details?.modified != null ? [{ label: t('col.modified'), value: formatDateTime(details.modified) }] : []),
        ...(details ? [{ label: t('col.kind'), value: details.kind }] : []),
      ]} />
      <CopyField plain value={file.path} copyName={t('action.copyPath')} />
      {rows.length > 0 ? (
        <SubSection title={th('given.title', { name: c.name || th('computer.thisStart') })}>
          <Stack gap={2}>
            {rows.map((row) => {
              const to = shares?.computers.find((x) => x.id === row.targetComputerId);
              const state = shareState(row, { now, sourceRunning: runningOf(c), targetRunning: runningOf(to) });
              const name = row.targetType === 'project' ? th('with.project') : to?.name ?? th('computer.unknown');
              return (
                <Stack key={row.id} gap={1}>
                  <RowNote sign={{ pixel: 'folder' }}><bdi>{row.sourcePath}</bdi></RowNote>
                  <Row wrap>
                    <RowNote sign={{ pixel: 'computer' }}><bdi>{name}</bdi></RowNote>
                    <RowNote>{th(`access.${row.mode}`)}</RowNote>
                    <RowNote>{th(`pill.${state.kind}`)}</RowNote>
                  </Row>
                </Stack>
              );
            })}
            <Button onPress={() => go(pageHref(searchAt(search, shares?.first ?? c.id, c), 'shared'))}>{tp('shared')}</Button>
          </Stack>
        </SubSection>
      ) : null}
    </Stack>
  );
}

/** The ways to open the file, in one row under it: what suits this file as buttons, the rest in a menu. An archive's first ways are
 *  to look inside and to extract it; on a phone only the program that suits the file and Open with… are buttons, so the text has the
 *  room. A button that is off says why below the row, a menu's item in the menu; one reason for viewer and editor is said once. */
function Ways({ phone, viewWhy, onView, canEdit, editWhy, onEdit, top, choose, chooseOff, onLook: look, onExtract: extract, extractOff }: {
  phone: boolean; viewWhy: string | null; onView: (() => void) | null; canEdit: boolean; editWhy: string | null; onEdit: (() => void) | null; top: ReactNode;
  choose: (() => void) | null; chooseOff: string | null; onLook: (() => void) | null; onExtract: (() => void) | null; extractOff: string | null;
}) {
  const tt = useStrings(archiveStrings);
  const t = useStrings(strings);
  const baseId = useId();
  const tucked = phone || !!look;
  const sameViewEdit = !!viewWhy && canEdit && !!editWhy && viewWhy === editWhy;
  const sharedOff = !tucked && sameViewEdit ? t('preview.viewEditOff', { view: t('action.view'), edit: t('action.edit'), why: viewWhy }) : null;
  const viewOff = !tucked && !sameViewEdit && viewWhy ? t('preview.actionOff', { action: t('action.view'), why: viewWhy }) : null;
  const editOff = !tucked && !sameViewEdit && editWhy ? t('preview.actionOff', { action: t('action.edit'), why: editWhy }) : null;
  const sharedId = sharedOff ? `${baseId}-ve` : undefined;
  const viewId = sharedId ?? (viewOff ? `${baseId}-v` : undefined);
  const editId = sharedId ?? (editOff ? `${baseId}-e` : undefined);
  const extractId = extractOff ? `${baseId}-x` : undefined;
  const chooseId = chooseOff ? `${baseId}-o` : undefined;
  // Viewer and editor once: as two buttons, or tucked into the menu.
  const ways = tucked ? (
    <ActionMenu size="sm" label={t('preview.ways')} items={[
      { id: 'view', label: t('action.view'), icon: 'eye', external: true, isDisabled: !onView, ...(viewWhy ? { disabledReason: viewWhy } : {}), onAction: () => onView?.() },
      ...(canEdit ? [{ id: 'edit', label: t('action.edit'), icon: 'pen' as const, external: true, isDisabled: !onEdit, ...(editWhy ? { disabledReason: editWhy } : {}), onAction: () => onEdit?.() }] : []),
    ]} />
  ) : (
    <>
      <Button size="sm" variant="secondary" iconEnd="external" isDisabled={!onView} aria-describedby={viewId} onPress={() => onView?.()}>{t('action.view')}</Button>
      {canEdit ? (
        <Button size="sm" variant="secondary" iconEnd="external" isDisabled={!onEdit} aria-describedby={editId} onPress={() => onEdit?.()}>{t('action.edit')}</Button>
      ) : null}
    </>
  );

  const row = (
    <Stack gap={2}>
      <Row gap={2} wrap>
        {tucked ? null : ways}
        {look ? <Button size="sm" variant="secondary" chip={false} icon="eye" onPress={look}>{tt('action.look')}</Button> : null}
        {extract ? (
          <Button size="sm" variant="secondary" chip={false} icon="download" isDisabled={!!extractOff} aria-describedby={extractId} onPress={extract}>{tt('action.extract')}</Button>
        ) : null}
        {top}
        {choose || chooseOff ? <Button size="sm" variant="secondary" chip={false} icon="programs" isDisabled={!choose} aria-describedby={chooseId} onPress={() => choose?.()}>{t('ow.openWith')}</Button> : null}
        {tucked ? ways : null}
      </Row>
      {sharedOff ? <div id={sharedId}><RowNote>{sharedOff}</RowNote></div> : null}
      {viewOff ? <div id={viewId}><RowNote>{viewOff}</RowNote></div> : null}
      {editOff ? <div id={editId}><RowNote>{editOff}</RowNote></div> : null}
      {extractOff ? <div id={extractId}><RowNote>{extractOff}</RowNote></div> : null}
      {chooseOff ? <div id={chooseId}><RowNote>{chooseOff}</RowNote></div> : null}
    </Stack>
  );
  // On a phone the menu says the title's words, and the file has the room.
  return phone ? row : <SubSection title={t('preview.ways')}>{row}</SubSection>;
}
