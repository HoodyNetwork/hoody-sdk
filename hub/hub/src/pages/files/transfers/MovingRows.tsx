// Transfers on the web: each thing on its way as one row. At the left what moves and where to, in the middle how far it is, at the
// right how it stands and its one button; the rest is in the menu. What the state alone does not say stands under the row. The rows
// are rows.tsx's, with their actions read at the press.
import { ActionMenu, Button, Meter, StatusPill, useStrings, type RowAction } from '@kit';
import { Area } from '../../../kit/look';
import { PixelSign, type PixelSignName } from '../../../kit/PixelSign';
import { STATE_TONE, type RowStore, type RowWhat, type TransferRow } from './rows';
import s from './movingRows.module.css';
import strings from './transfers.strings.en.json';

const SIGN: Record<RowWhat, PixelSignName> = { download: 'disk', extract: 'folder', copy: 'folder', move: 'folder', rename: 'folder', delete: 'folder', mkdir: 'folder', change: 'folder' };

function Row({ r, store }: { r: TransferRow; store: RowStore }) {
  const t = useStrings(strings);
  const actions = store.actionsOf(r);
  const inline = actions.filter((a): a is RowAction => a !== '-' && a.inline === true);
  const menu = actions.filter((a) => a === '-' || a.inline !== true);
  return (
    <li className={s.row}>
      <PixelSign name={SIGN[r.what]} size={32} />
      <span className={s.words}>
        <span className={s.name}><bdi>{r.item}</bdi></span>
        <span className={s.line}>{r.to === null ? t('list.onWhat', { computer: r.computer, what: t(`what.${r.what}`) }) : t('row.to', { what: t(`what.${r.what}`), to: r.to, computer: r.computer })}</span>
      </span>
      <span className={s.progress}>
        {r.progress ? (
          <>
            {r.progress.pct === null ? null : <Meter value={r.progress.pct} tone="neutral" label={t('progress.meter', { name: r.item, done: r.progress.words })} />}
            <span className={s.line}>{r.progress.words}</span>
          </>
        ) : null}
      </span>
      <span className={s.end}>
        <StatusPill tone={STATE_TONE[r.state]} dot>{t(`state.${r.state}`)}</StatusPill>
        {inline.map((a) => <Button key={a.id} size="sm" aria-label={a.label} isDisabled={a.isDisabled === true} onPress={() => a.onAction?.()}>{a.short ?? a.label}</Button>)}
        {menu.length > 0 ? <ActionMenu label={t('row.more', { name: r.item })} about={{ sign: SIGN[r.what], name: r.item, fact: r.computer }} items={menu} /> : null}
      </span>
      {r.detail ? <p className={s.detail}>{r.detail}</p> : null}
    </li>
  );
}

export function MovingRows({ rows, store }: { rows: readonly TransferRow[]; store: RowStore }) {
  const t = useStrings(strings);
  return (
    <Area title={t('row.title')} count={rows.length}>
      <ul className={s.rows} aria-label={t('title')}>{rows.map((r) => <Row key={r.key} r={r} store={store} />)}</ul>
    </Area>
  );
}
