// A file's preview: an image's thumbnail or a text file's first lines, in a drawer beside the list, with the ways on.
// The foot holds Download only; the ways to open the file (the computer's viewer, its editor where changes are allowed, the
// program that suits it, Open with…, an archive's Look inside and Extract here) sit in one row under the preview, with any
// shared disabled reason printed once below. On a phone the preview takes all the room the drawer has left. Reads only. Each state says one thing (ro.data.ts
// usePreview): a 403 on a thumbnail means thumbnails are off on this computer, so Download is the way to look. A text
// preview is coloured by its kind (lang.ts).
import { ActionMenu, Button, CodeBlock, ComputerReads, Drawer, EmptyState, Row, RowNote, Skeleton, Stack, SubSection, formatBytes, useIsPhone, useStrings } from '@kit';
import { useId, type ReactNode } from 'react';
import type { FilesComputer } from './data';
import { previewLang } from './lang';
import { displayName, parentOf } from './logic';
import { PreviewImage } from './PreviewImage';
import { TEXT_LINES, fileLink, openLink, type LinkKind } from './ro';
import { usePreview } from './ro.data';
import s from './files.module.css';
import strings from './strings.en.json';
import archiveStrings from './Archive.strings.en.json';

export interface PreviewFile { readonly path: string; readonly name: string; readonly size: number | null }

/** Where the file is, for the drawer's second line: its folder's name, or the computer's at the top. */
const whereOf = (c: FilesComputer, file: PreviewFile): string => (parentOf(file.path) === '/' ? c.name : displayName(parentOf(file.path)));

/** whyNot says why a link of a kind can't be built for this file (the row menu's reasons), so a button that is off
 *  says why once below the row, as the row menu does. openWith: Open in ‹Top› once its check found it,
 *  and Open with… always (null: the computer can't start programs from Files now). */
export function Preview({ c, file, canChange, whyNot, onClose, openWith, archive }: {
  c: FilesComputer;
  file: PreviewFile;
  canChange: boolean;
  whyNot: (kind: LinkKind) => string | null;
  onClose: () => void;
  openWith?: (decodedText: boolean) => { top: ReactNode; choose: (() => void) | null; off?: string };
  /** An archive the files program opens: Look inside, and Extract here… unless `extractOff` says why not. */
  archive?: { look: () => void; extract: () => void; extractOff: string | null };
}) {
  const t = useStrings(strings);
  const tt = useStrings(archiveStrings);
  const phone = useIsPhone();
  const { state, retry } = usePreview(c, file.path, file.name, true);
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
          : <CodeBlock code={state.text} lang={previewLang(file.name, state.text) ?? 'plain'} // reason: a file of no known language (or too long to colour) shows as typed
            label={t('preview.textLabel', { name })} wrap footer={state.more ? t('preview.more', { count: TEXT_LINES }) : undefined} />
      ) : state.kind === 'failed' ? <ComputerReads failures={[{ id: file.path, context: t('preview.failed'), error: state.error, retry }]} words={{ access: t('preview.refused') }} />
        : <EmptyState size="sm" icon={state.kind === 'gone' ? 'not-found' : 'notes'} title={t(`preview.${state.kind}`)} />;

  return (
    <Drawer resizeKey="files-preview" overlayId="files-preview" height="fit"
      isOpen
      onOpenChange={(open) => { if (!open) onClose(); }}
      title={name}
      subtitle={file.size === null ? where : `${where} · ${formatBytes(file.size)}`}
      size="md"
      cancel={t('preview.close')}
      {...(downloadOff ? { reasonIcon: 'warn' as const } : {})}
      reason={downloadOff ?? t('preview.note')}
      primary={<Button variant="primary" icon="download" isDisabled={!download} {...(downloadOff ? { disabledReason: downloadOff } : {})} onPress={() => openLink(download)}>{t('action.download')}</Button>}
    >
      <div className={phone ? `${s.preview} ${s.previewWhole}` : s.preview}>
        <div className={s.previewBody}>{body}</div>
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
      </div>
    </Drawer>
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
        {look ? <Button size="sm" variant="secondary" icon="eye" onPress={look}>{tt('action.look')}</Button> : null}
        {extract ? (
          <Button size="sm" variant="secondary" icon="download" isDisabled={!!extractOff} aria-describedby={extractId} onPress={extract}>{tt('action.extract')}</Button>
        ) : null}
        {top}
        {choose || chooseOff ? <Button size="sm" variant="secondary" icon="programs" isDisabled={!choose} aria-describedby={chooseId} onPress={() => choose?.()}>{t('ow.openWith')}</Button> : null}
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
