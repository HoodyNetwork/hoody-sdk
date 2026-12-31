// The clock in a message box: the messages this person sent, newest first, with a search. A press on one puts it into the box, to be changed;
// "Repeat" beside it sends it again at once. What Repeat would do stands at the foot before it is pressed, for the row the person is on.
// The search has the focus; Down goes into the list, Up from the first row back to the search.
import { useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button, IconButton } from '../../controls/Button';
import { formatRelative } from '../../format';
import { SearchField } from '../../forms/fields';
import { Popover } from '../../overlays/Popover';
import { useStrings } from '../../strings';
import { findSent, type SentRow } from './before.pure';
import strings from './strings.en.json';
import s from './before.module.css';

export interface SentHost {
  /** undefined: still being read. */
  rows: readonly SentRow[] | undefined;
  /** Older ones are on their way: the rows shown stay. */
  more?: boolean;
  failed?: boolean;
  onRetry?: () => void;
  /** The list opens: the place to begin a slow read. */
  onOpen?: () => void;
  /** The person rests on a row that is not read whole yet. */
  onNear?: (row: SentRow) => void;
  /** The whole message of a row of which only the beginning is known; null when it can't be read. */
  whole?: (row: SentRow) => Promise<string | null>;
  /** What Repeat does with this row, in one line, and does. `off`: why it can't. Left out: this box has no Repeat. */
  repeat?: (row: SentRow) => { line: string; /** The same facts without the sentence, for a phone's rows. */ facts?: string; go: () => void; off?: string };
  /** Puts a message into the box with what it mentions, beside `standing` (words that are there and stay). Left out: its words alone. */
  put?: (raw: string, standing: string) => void;
}

export interface SentBeforeProps {
  host: SentHost;
  onTake: (text: string) => void;
  isDisabled?: boolean;
  /** The message box: it gets the focus after a message was put there. */
  box?: RefObject<HTMLElement | null>;
}

/** Rows passed on the way are not read. */
const NEAR_MS = 250;

export function SentBefore({ host, onTake, isDisabled, box }: SentBeforeProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label={t('open')} title={t('open')} width="form" placement="top start" phone="sheet" flush
      isOpen={open}
      onOpenChange={(next) => { setOpen(next); if (next) host.onOpen?.(); }}
      trigger={<IconButton icon="history" size="sm" label={t('open')} isDisabled={isDisabled} />}
    >
      {(close) => (
        <List
          host={host}
          onTake={(text) => { onTake(text); close(); requestAnimationFrame(() => box?.current?.focus({ preventScroll: true })); }}
          onDone={close}
        />
      )}
    </Popover>
  );
}

function List({ host, onTake, onDone }: { host: SentHost; onTake: (text: string) => void; onDone: () => void }) {
  const t = useStrings(strings);
  const [query, setQuery] = useState('');
  const [onId, setOnId] = useState<string | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const rows = host.rows && findSent(host.rows, query);
  const on = rows?.find((r) => r.id === onId) ?? rows?.[0];
  const would = on && host.repeat?.(on);
  // The row the person is on is read whole at once, also an old one: then it can be repeated.
  const { onNear } = host;
  const near = useRef<string | null>(null);
  useEffect(() => {
    if (!on?.cut || near.current === on.id) return;
    const id = setTimeout(() => { near.current = on.id; onNear?.(on); }, NEAR_MS);
    return () => clearTimeout(id);
  });

  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const take = async (row: SentRow) => {
    if (!row.cut || !host.whole) return onTake(row.sent ?? row.text);
    const text = await host.whole(row);
    // The list was closed meanwhile: the person may be writing.
    if (!open.current) return;
    if (text === null) return setFailedId(row.id);
    onTake(text);
  };
  const move = (e: KeyboardEvent, from: number) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const all = list.current?.querySelectorAll<HTMLButtonElement>('[data-take]');
    const to = from + (e.key === 'ArrowDown' ? 1 : -1);
    if (to < 0) search.current?.focus();
    else all?.[Math.min(to, all.length - 1)]?.focus();
  };

  return (
    <div className={s.window}>
      <div className={s.search} onKeyDown={(e) => { if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return; if (e.key === 'ArrowDown') move(e, -1); else if (e.key === 'Enter' && on) { e.preventDefault(); void take(on); } }}>
        <SearchField label={t('search')} placeholder={t('search')} value={query} onChange={setQuery} inputRef={search} width="full" autoFocus />
      </div>
      {rows && rows.length > 0 && (
        <ul ref={list} className={s.list} aria-label={t('open')}>
          {rows.map((r, i) => {
            const again = host.repeat?.(r);
            return (
              <li key={r.id} className={s.row} data-on={r === on ? '' : undefined} onPointerEnter={() => setOnId(r.id)} onFocus={() => setOnId(r.id)}>
                <button type="button" data-take="" className={s.take} aria-label={t('take', { text: r.text })} onKeyDown={(e) => move(e, i)} onClick={() => void take(r)}>
                  <bdi className={s.text}>{r.text}</bdi>
                  <span className={s.meta}>
                    {r.where && <bdi className={s.where}>{r.where}</bdi>}
                    {r.at !== null && <span className={s.when}>{formatRelative(r.at)}</span>}
                  </span>
                  {/* A finger rests on no row before it presses: there each row says it itself. */}
                  {again && !again.off && <span className={s.how}>{again.facts ?? again.line}{r.files?.length ? ` ${t('files', { names: r.files.join(', ') })}` : ''}</span>}
                </button>
                {again && !again.off && (
                  <Button size="sm" variant="secondary" chip={false} aria-label={t('repeat.one', { text: r.text })} onPress={() => { again.go(); onDone(); }}>{t('repeat')}</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className={s.foot} role="status">
        {host.failed ? <span>{t('failed')} {host.onRetry && <Button size="sm" variant="ghost" onPress={host.onRetry}>{t('again')}</Button>}</span>
          : failedId !== null && failedId === on?.id ? t('failed')
          : rows === undefined ? t('reading')
          : rows.length === 0 ? t(host.more ? 'reading' : query.trim() ? 'nothing' : 'none')
          : would ? would.off ?? `${would.line}${on?.files?.length ? ` ${t('files', { names: on.files.join(', ') })}` : ''}`
          : t('foot')}
      </div>
    </div>
  );
}
