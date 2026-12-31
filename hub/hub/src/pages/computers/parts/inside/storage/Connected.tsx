// The rows of what comes from elsewhere: connected storage, the files that wait for it, folders shared between computers. A press
// opens the files; a word stands at the right only while something is wrong or on its way. Every action, question and send is the
// Files page's (StorageTab, SharesSection).
import { ActionMenu, Button, Icon, TextButton, formatBytes, useStrings, type ActionSpec, type MenuEntry, type RowAction, type RowActionEntry, type Tone } from '@kit';
import { StorageMark } from '@kit/data/StorageMark';
import { Rows, ThingRow, type ThingState } from '@kit/look';
import type { ReactNode } from 'react';
import s from './storage.module.css';
import strings from './strings.en.json';

/** One storage, as StorageTab hands it to a page that draws its own rows. */
export interface StorageRow {
  readonly key: string;
  readonly name: string;
  readonly type: string;
  readonly state: 'open' | 'opening' | 'error' | 'closing' | 'closed' | 'unknown';
  readonly stateText: string;
  /** The answer while this storage is tested. */
  readonly test?: { readonly word: 'checking' | 'unknown' | 'connected' | 'disconnected'; readonly text: string } | undefined;
  readonly note: ReactNode;
  readonly actions: readonly RowActionEntry[];
}
/** Files of one storage that wait to be uploaded. */
export interface WaitingRow {
  readonly h: { readonly id: string; readonly files: number; readonly bytes: number };
  readonly name: string;
  readonly type: string;
  readonly why: string;
  readonly actions: readonly RowActionEntry[];
}

const TONE: Readonly<Record<Exclude<StorageRow['state'], 'open'>, ThingState['tone']>> = { opening: 'soon', closing: 'soon', error: 'bad', closed: 'off', unknown: 'unsure' };
const TESTED: Readonly<Record<'checking' | 'unknown' | 'connected' | 'disconnected', ThingState['tone']>> = { checking: 'soon', unknown: 'unsure', connected: 'on', disconnected: 'bad' };
/** One word at the right: what keeps the folder from being simply open. The answer of a test stands there only beside a folder that
 *  is open; otherwise it is said in the line, so a folder that does not work never reads as "Works". */
const stateOf = (r: StorageRow): { state: ThingState } | object =>
  r.state !== 'open' ? (r.stateText ? { state: { tone: TONE[r.state], label: r.stateText } } : {}) : r.test ? { state: { tone: TESTED[r.test.word], label: r.test.text } } : {};
/** After a test of a folder that fails, the button is the next step: close it when its storage answers, else test again. */
const nextOf = (r: StorageRow): string | undefined => (r.state !== 'error' || !r.test || r.test.word === 'checking' ? undefined : r.test.word === 'connected' ? 'close' : 'test');
const isAct = (a: RowActionEntry): a is RowAction => a !== '-';

/** The buttons a row shows and what is left for its menu; what a press on the row does is in neither. */
function Acts({ actions, name, opens, next }: { actions: readonly RowActionEntry[]; name: string; opens: boolean; next?: string | undefined }) {
  const t = useStrings(strings);
  const kept = actions.filter((a) => !isAct(a) || !(a.rowOpen || (opens && a.id === 'browse')));
  const shown = kept.filter(isAct).find((a) => (next ? a.id === next : a.inline));
  const menu = kept.filter((a) => a !== shown).filter((a, i, all) => isAct(a) || (i > 0 && i < all.length - 1 && all[i - 1] !== '-'));
  return (
    <>
      {shown ? <Button size="sm" aria-label={shown.label} isDisabled={shown.isDisabled ?? false} {...(shown.isDisabled && shown.disabledReason ? { disabledReason: shown.disabledReason } : {})} onPress={() => shown.onAction()}>{shown.short ?? shown.label}</Button> : null}
      {menu.length ? <ActionMenu label={t('more', { name })} about={{ name, sign: 'folder' }} items={menu} /> : null}
    </>
  );
}

export function StorageRows({ rows }: { rows: readonly StorageRow[] }) {
  const t = useStrings(strings);
  return (
    <div className={s.lines}><Rows label={t('storage')}>
      {rows.map((r) => {
        const open = r.actions.filter(isAct).find((a) => a.rowOpen && !a.isDisabled);
        return (
          <ThingRow
            key={r.key}
            mark={<StorageMark kind={r.type} size={24} />}
            name={r.name}
            line={r.test && r.state !== 'open' ? t(`test.${r.state === 'error' ? 'error.' : ''}${r.test.word}`) : r.note}
            {...(open ? { onPress: () => open.onAction() } : {})}
            {...stateOf(r)}
            actions={<Acts actions={r.actions} name={r.name} opens={!!open} next={nextOf(r)} />}
          />
        );
      })}
    </Rows></div>
  );
}

export function WaitingRows({ rows, says }: { rows: readonly WaitingRow[]; says: ReactNode }) {
  const t = useStrings(strings);
  return (
    <>
      {says}
      {/* Set apart by a line, with a sign of its own: files on their way, never one more storage. */}
      <div className={`${s.lines} ${s.waits}`}><Rows label={t('waiting')}>
        {rows.map(({ h, name, why, actions }) => (
          <ThingRow
            key={h.id}
            mark={<Icon name="hourglass" />}
            name={t('waiting.for', { count: h.files, name })}
            line={[formatBytes(h.bytes), why].filter(Boolean).join('\u00a0· ')}
            actions={<Acts actions={actions} name={name} opens={false} />}
          />
        ))}
      </Rows></div>
    </>
  );
}

/** One folder shared between two computers, as SharesSection hands it over. */
export interface ShareTile {
  readonly id: string;
  readonly path: string;
  readonly mode: 'readonly' | 'readwrite';
  readonly from: { readonly id: string } | undefined;
  readonly fromName: string;
  readonly toName: string;
  readonly onOpen: (() => void) | null;
  readonly tip: string | undefined;
  readonly state: { readonly tone: Tone; readonly label: string } | null;
  readonly reason: string;
  readonly ends: string | undefined;
  readonly buttons: readonly ActionSpec[];
  readonly menu: readonly MenuEntry[];
}

const SHARE_TONE: Partial<Record<Tone, ThingState['tone']>> = { ok: 'on', warn: 'wait', danger: 'bad' };

/** `here`: the computer shown. Its own folders say who uses them, the others whose they are. */
export function ShareRows({ tiles, here }: { tiles: readonly ShareTile[]; here: string }) {
  const t = useStrings(strings);
  return (
    <div className={s.lines}><Rows label={t('shares')}>
      {tiles.map((x) => {
        const name = x.path.split('/').filter(Boolean).at(-1) ?? x.path;
        const may = t(`shares.${x.mode}`);
        const who = x.from?.id === here ? t('shares.with', { name: x.toName, may }) : t('shares.from', { name: x.fromName, may });
        return (
          <ThingRow
            key={x.id}
            sign="folder"
            name={name}
            line={<span title={x.tip ?? x.path}>{[who, x.ends, x.reason].filter(Boolean).join(' · ')}</span>}
            {...(x.onOpen ? { onPress: x.onOpen } : {})}
            {...(x.state ? { state: { tone: SHARE_TONE[x.state.tone] ?? 'off', label: x.state.label } } : {})}
            actions={(
              <>
                {x.buttons.map((b) => (b.dismiss
                  ? <TextButton key={b.id} onPress={b.onPress}>{b.label}</TextButton>
                  : <Button key={b.id} size="sm" busy={b.busy ?? false} onPress={b.onPress}>{b.label}</Button>))}
                {x.menu.length ? <ActionMenu label={t('more', { name })} about={{ name, sign: 'folder' }} items={x.menu} /> : null}
              </>
            )}
          />
        );
      })}
    </Rows></div>
  );
}
