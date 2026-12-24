// The `?` sheet in a terminal: this page's keys first (usePageShortcutGroups, the live page keys), then the shell's
// groups from useShortcuts, which in a terminal is generated from the live keymap (shell/shortcuts.term.ts): only keys
// that work here, the terminal's own keys and limits last. The keys of lists and tables are listed only while something on
// the page answers them: a list's rows, a settings page's menu, an open detail (prim/listPresence, keymap LIST_KEYS).
// Arrows, Page Up/Down scroll; Esc or ? closes.
// Keys are bold in the page's ink (blue is for links and the focused control, and says nothing without colour); a
// blank row stands before each group after the first.
import { useEffect, useMemo, useState } from 'react';
import { useStrings } from '@kit/strings';
import { usePageShortcutGroups } from '../../shell/pageShortcuts';
import { useShortcuts } from '../../shell/shortcuts';
import shellStrings from '../../shell/strings.en.json';
import { Box, Text, useTerminalSize } from '../prim';
import { listKeysNow } from '../prim/listPresence';
import { centerWidth } from '../prim/Overlay';
import { cellWidth, wrapCells } from '../prim/TableCells';
import { COMPONENT_GROUPS, listKeyWorks } from './keymap';
import { Modal, MODAL_HEAD_ROWS } from './layer';
import type { HubKey } from './hubKey';
import strings from './strings.en.json';

interface Line { head?: string; keys?: string; label?: string }

/** Key rows as sheet lines: a label too long for its column wraps under itself; keys too long for theirs take a line of
 *  their own with the label below (never cut: the terminal's conflict rows name several keys). Counted in cells: a
 *  Japanese label is twice as wide as it is long, and its end was cut off. */
function rowLines(keys: string, label: string, keysW: number, labelW: number): Line[] {
  const words = wrapCells(label, labelW);
  if (cellWidth(keys) + 1 > keysW) return [{ keys, label: '' }, ...words.map((l) => ({ keys: '', label: l }))];
  return words.map((l, i) => ({ keys: i === 0 ? keys : '', label: l }));
}

const SHEET_WIDTH = 78;
const KEYS_MAX = 18;

/** Hosts a sheet over the terminal page. */
export function Sheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useStrings(shellStrings);
  const tt = useStrings(strings);
  const page = usePageShortcutGroups();
  const global = useShortcuts();
  const { width, height } = useTerminalSize();
  const [top, setTop] = useState(0);
  useEffect(() => { if (open) setTop(0); }, [open]);
  // What the page's lists answer, read as the sheet opens (the page under it stays as it is).
  const lists = useMemo(() => (open ? listKeysNow() : null), [open]);
  const groups: Array<{ head: string; rows: Array<{ keys: string; label: string }> }> = [
    ...page.map((g) => ({ head: g.title ? t('keys.group.pageNamed', { group: g.title }) : t('keys.group.page'), rows: g.rows.map((r) => ({ keys: r.alts.map((a) => a.join('+')).join(` ${t('keys.or')} `), label: r.label })) })),
    ...global.map((g) => ({ head: g.title, rows: g.rows.filter((r) => !COMPONENT_GROUPS.includes(g.id) || listKeyWorks(r.keys[0] ?? '', lists)).map((r) => ({ keys: r.keys.join(' '), label: r.label })) })).filter((g) => g.rows.length > 0),
  ];
  const keysW = Math.min(KEYS_MAX, Math.max(6, ...groups.flatMap((g) => g.rows.map((r) => cellWidth(r.keys) + 1).filter((w) => w <= KEYS_MAX))));
  // The modal's inside: the width it is placed at (centerWidth) less frame and padding (2 + 2).
  const labelW = Math.max(16, centerWidth(SHEET_WIDTH, width) - 4 - keysW);
  const lines: Line[] = [];
  for (const g of groups) {
    // A blank row sets each group apart from the rows above it (the heads ran straight on from the last key row).
    if (lines.length > 0) lines.push({});
    lines.push({ head: g.head });
    for (const r of g.rows) lines.push(...rowLines(r.keys, r.label, keysW, labelW));
  }
  const rows = Math.max(4, Math.min(lines.length, height - 7 - MODAL_HEAD_ROWS));
  const maxTop = Math.max(0, lines.length - rows);
  const onKey = (k: HubKey) => {
    if (k.key === 'Escape' || k.key === '?' || k.key === 'q') { onClose(); return; }
    if (k.key === 'ArrowDown' || k.key === 'j') setTop((v) => Math.min(maxTop, v + 1));
    else if (k.key === 'ArrowUp' || k.key === 'k') setTop((v) => Math.max(0, v - 1));
    else if (k.key === 'PageDown' || k.key === ' ') setTop((v) => Math.min(maxTop, v + rows));
    else if (k.key === 'PageUp') setTop((v) => Math.max(0, v - rows));
    else if (k.key === 'Home') setTop(0);
    else if (k.key === 'End') setTop(maxTop);
  };
  if (!open) return null;
  const at = Math.min(top, maxTop);
  return (
    <Modal onKey={onKey} title={t('keys.title')} width={SHEET_WIDTH} onClose={onClose} footer={`${at > 0 ? '↑ ' : ''}${at < maxTop ? '↓ more · ' : ''}${tt('sheet.close')}`}>
      <Box dir="column" height={rows}>
        {lines.slice(at, at + rows).map((l, i) =>
          l.head !== undefined ? (
            <Text key={i} colour="faint" bold truncate>{l.head.toUpperCase()}</Text>
          ) : (
            <Box key={i} dir="row" height={1}>
              {l.label === '' ? <Text bold truncate grow={1}>{l.keys ?? ''}</Text> : <>
                <Text bold width={keysW} truncate>{l.keys ?? ''}</Text>
                <Text truncate grow={1}>{l.label ?? ''}</Text>
              </>}
            </Box>
          ),
        )}
      </Box>
    </Modal>
  );
}
