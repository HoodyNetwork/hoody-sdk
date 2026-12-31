// The clock of a message box in the terminal: the same rows, search and Repeat as SentBefore.tsx, a line per message.
import { useEffect, useRef, useState } from 'react';
import { Box, Text } from '@term/prim';
import { Button } from '../../controls/Button';
import { formatRelative } from '../../format';
import { SearchField } from '../../forms/fields';
import { Popover } from '../../overlays/Popover';
import { useStrings } from '../../strings';
import { findSent, type SentRow } from './before.pure';
import type { SentBeforeProps, SentHost } from './SentBefore';
import strings from './strings.en.json';

export type { SentBeforeProps, SentHost } from './SentBefore';

/** So many rows at once; the search finds the others. */
const ROWS = 8;
const LINE = 56;
const oneLine = (text: string): string => {
  const flat = [...text.replace(/\s+/gu, ' ').trim()];
  return flat.length > LINE ? `${flat.slice(0, LINE - 1).join('')}…` : flat.join('');
};

export function SentBefore({ host, onTake, isDisabled }: SentBeforeProps) {
  const t = useStrings(strings);
  const [open, setOpen] = useState(false);
  return (
    <Popover
      label={t('open')} title={t('open')} width="form"
      isOpen={open}
      onOpenChange={(next) => { setOpen(next); if (next) host.onOpen?.(); }}
      trigger={<Button size="sm" variant="ghost" icon="history" isDisabled={isDisabled}>{t('open')}</Button>}
    >
      {(close) => <List host={host} onTake={(text) => { onTake(text); close(); }} onDone={close} />}
    </Popover>
  );
}

function List({ host, onTake, onDone }: { host: SentHost; onTake: (text: string) => void; onDone: () => void }) {
  const t = useStrings(strings);
  const [query, setQuery] = useState('');
  const [failed, setFailed] = useState(false);
  const rows = host.rows && findSent(host.rows, query);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);
  const take = async (row: SentRow) => {
    if (!row.cut || !host.whole) return onTake(row.sent ?? row.text);
    const text = await host.whole(row);
    // The list was closed meanwhile: the person may be writing.
    if (!open.current) return;
    if (text === null) return setFailed(true);
    onTake(text);
  };
  const said = host.failed || failed ? t('failed') : rows === undefined ? t('reading') : rows.length === 0 ? t(host.more ? 'reading' : query.trim() ? 'nothing' : 'none') : t('foot');
  return (
    <Box dir="column" gap={1}>
      <SearchField label={t('search')} placeholder={t('search')} value={query} onChange={setQuery} />
      {(rows ?? []).slice(0, ROWS).map((r) => {
        const again = host.repeat?.(r);
        return (
          <Box key={r.id} dir="column">
            <Box dir="row" gap={1}>
              <Button size="sm" variant="ghost" literal aria-label={t('take', { text: r.text })} onPress={() => void take(r)}>{oneLine(r.text)}</Button>
              {again && !again.off && <Button size="sm" variant="secondary" aria-label={t('repeat.one', { text: r.text })} onPress={() => { again.go(); onDone(); }}>{t('repeat')}</Button>}
            </Box>
            <Text colour="muted" truncate>{[r.where, r.at === null ? '' : formatRelative(r.at)].filter(Boolean).join(', ')}</Text>
            {again && !again.off && <Text colour="muted">{`${again.line}${r.files?.length ? ` ${t('files', { names: r.files.join(', ') })}` : ''}`}</Text>}
          </Box>
        );
      })}
      <Text colour="muted">{said}</Text>
      {host.failed && host.onRetry && <Button size="sm" variant="ghost" onPress={host.onRetry}>{t('again')}</Button>}
    </Box>
  );
}
