// What waits to be uploaded, as the Files page draws it: one card as tall as its rows. A row says whose files, how many and since when,
// and why they are held; Deliver is its button, the rest is in its menu. The questions and the sends are PendingSection's.
import { ActionMenu, Button, Stack, formatBytes, formatDate, useStrings, type RowAction, type RowActionEntry } from '@kit';
import type { ReactNode } from 'react';
import { StorageMark } from '../../../kit/data/StorageMark';
import { Area, EmptyScene, Rows, Surface, ThingRow, type ThingState } from '../../../kit/look';
import type { WaitingRow } from '../storage/StorageTab';
import storageStrings from '../storage/strings.en.json';
import s from './places.module.css';
import strings from './waiting.strings.en.json';

const TONE: Readonly<Record<WaitingRow['h']['state'], ThingState['tone']>> = { pending: 'wait', uploading: 'soon', delivering: 'soon' };

/** `none`: this page is about what waits, so it says when that is nothing. */
export function Waiting({ rows, says, none = false }: { rows: readonly WaitingRow[]; says: ReactNode; none?: boolean }) {
  const t = useStrings(strings);
  const ts = useStrings(storageStrings);
  return (
    <Stack gap={3}>
      {says}
      {rows.length ? (
        <Area title={ts('pu.title')} count={rows.length} note={t('lede')} className={s.waits}>
          <Rows label={ts('pu.title')}>
            {rows.map(({ h, name, type, why, actions }) => {
              const inline = actions.filter((a): a is RowAction => a !== '-' && a.inline === true);
              const menu = actions.filter((a): a is RowActionEntry => a === '-' || a.inline !== true).map((a) => (a !== '-' && a.id === 'files' ? { ...a, label: t('files') } : a));
              const size = t('since', { size: h.files === 1 ? ts('pu.count.one', { size: formatBytes(h.bytes) }) : ts('pu.count.many', { files: h.files, size: formatBytes(h.bytes) }), date: formatDate(h.since * 1000) });
              return (
                <ThingRow key={h.id} mark={<StorageMark kind={type} size={24} />} name={name} line={<span className={s.why}><span>{size}</span>{why ? <span>{why.charAt(0).toUpperCase() + why.slice(1)}</span> : null}</span>}
                  state={{ tone: TONE[h.state], label: ts(`pu.pill.${h.state}`) }}
                  actions={<>
                    {inline.map((a) => <Button key={a.id} size="sm" aria-label={a.label} isDisabled={a.isDisabled === true} disabledReason={a.disabledReason} onPress={() => a.onAction?.()}>{a.short ?? a.label}</Button>)}
                    <ActionMenu label={t('more', { name })} about={{ name, sign: 'folder' }} items={menu} />
                  </>} />
              );
            })}
          </Rows>
        </Area>
      ) : none ? <Surface><EmptyScene scene="files" title={t('none')} /></Surface> : null}
    </Stack>
  );
}
