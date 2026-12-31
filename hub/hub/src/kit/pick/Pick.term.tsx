// Pick in the terminal: a closed field that opens a list with a search, from the older pickers' own parts (kit/pickers). Every kind
// that is a Pick with its own rows (ComputerPick, ServerPick, things.tsx) comes through here and needs no version of its own.
//   - A row is one line: its name, then its short facts. The facts of the web's detail side are not drawn; the search finds them.
//     Those with a page of their own (its server, its realm) stand as links under the list, for the row the keyboard is on.
//   - A row that can't be picked says why. One with a way out ("Start it") takes that way when it is chosen, as Enter does on the web.
//   - Marks and signs are not drawn: the words say the same.
import { useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { useFocusControl, type BoxRenderable } from '@term/kit';
import { Box, Text, useBoxSize } from '../../term/prim';
import { Button } from '../controls/Button';
import { Link } from '../controls/Link';
import { Popover } from '../overlays/Popover';
import { AddRow } from '../pickers/AddRow';
import { PickerTrigger } from '../pickers/ComputerPicker';
import { filterItems } from '../pickers/pickerLogic';
import { PickerPanel, SEARCH_ABOVE, type PickerItem } from '../pickers/PickerPanel';
import { useStrings } from '../strings';
import type * as Web from './Pick';
import { PICK_DRAWN, rowOff, type PickRow } from './pick.pure';
import strings from './strings.en.json';

export type { PickManyProps, PickOneProps, PickProps } from './Pick';

/** The way that choosing the row takes. A `quiet` one is for a pointer: here the row says why it can't be picked, as before. */
const wayOf = (r: PickRow) => (r.way?.quiet ? undefined : r.way);

const itemOf = (r: PickRow): PickerItem => {
  const note = [r.tag, ...(r.bits ?? []).map((b) => b.text), wayOf(r)?.label].filter(Boolean).join('  ');
  const line = r.disabledReason ?? r.line ?? r.note;
  return {
    id: r.id,
    label: r.name,
    keywords: [...(r.keywords ?? []), ...(r.facts ?? []).map((f) => f.value)],
    ...(note ? { note } : {}),
    ...(line ? { description: line } : {}),
    ...(r.figure ? { figures: [r.figure] } : {}),
    ...(r.flag ? { flag: r.flag } : {}),
    ...(r.group ? { group: r.group, groupLabel: r.groupLabel ?? r.group } : {}),
    ...(rowOff(r) && !wayOf(r) ? { isDisabled: true, ...(r.disabledReason ? { disabledReason: r.disabledReason } : {}) } : {}),
  };
};

/** The list below what stands on top of it: it takes the focus once, when its rows are read and laid out, so typing searches at once. (A
 *  focus given before the layout is dropped, and the panel would open on the first button above.) */
function Below({ ready, children }: { ready: boolean; children: ReactNode }) {
  const box = useRef<BoxRenderable | null>(null);
  const focus = useFocusControl();
  const [size, onSize] = useBoxSize();
  const drawn = ready && (size?.height ?? 0) > 0;
  useEffect(() => { if (drawn) focus.focusFirst(box.current, 'auto'); }, [drawn, focus]);
  return <Box dir="column" boxRef={box} onSize={onSize}>{children}</Box>;
}

/** The pages of what the marked row names (its server, its realm), a line each. The list closes on the way. */
function Ways({ row, close }: { row: PickRow | undefined; close: () => void }) {
  const ways = row?.facts?.filter((f) => f.href) ?? [];
  return ways.length ? (
    <Box dir="column" shrink={0}>
      {ways.map((f) => <Box key={f.label} dir="row" gap={1} shrink={0}><Text colour="muted" shrink={0}>{f.label}</Text><Link href={f.href!} onPress={close}>{f.value}</Link></Box>)}
    </Box>
  ) : null;
}

/** Terminal Pick — choose from a list, one or several. */
export const Pick: typeof Web.Pick = (props) => {
  const { label, rows, only, placeholder, status, more, add, top, foot, onOpenChange } = props;
  const t = useStrings(strings);
  const [own, setOwn] = useState(false);
  const open = props.isOpen ?? own;
  /** The place (`at`) whose list is being searched; another place starts with an empty search. */
  const [searched, setSearched] = useState<string | null>(null);
  /** What is typed in the search of a list for several: "Select all" takes the rows it leaves. */
  const [query, setQuery] = useState('');
  /** The row the keyboard came to last, else the chosen one: the ways under the list are its. */
  const [marked, setMarked] = useState<string | null>(null);
  const show = (next: boolean) => { setOwn(next); if (!next) { setSearched(null); setQuery(''); setMarked(null); } onOpenChange?.(next); };
  const box = useRef<BoxRenderable | null>(null);
  const focus = useFocusControl();
  // The page puts the focus on a wrong field through this, as on the web's button.
  useImperativeHandle(props.fieldRef as Ref<{ focus: () => void }> | undefined, () => ({ focus: () => void focus.focusFirst(box.current, 'asked') }), [focus]);

  const failed = !!status;
  // '' is a choice where a row carries it ("Automatic"), else it means that nothing is chosen.
  const ids = props.multiple ? props.values : props.value || (props.value === '' && rows?.some((r) => r.id === '')) ? [props.value] : [];
  const chosen = ids.map((id) => rows?.find((r) => r.id === id)).filter((r): r is PickRow => !!r);
  const first = props.fieldRow ?? chosen[0];
  const bits = props.fieldBits ?? first?.bits ?? [];
  const bit = bits.find((b) => !b.tone) ?? bits[0];
  const several = !!props.multiple && chosen.length > 1 && !props.fieldRow;
  const text = several ? t('count', { count: chosen.length }) : first ? first.name
    : !rows ? (failed ? t('failedShort') : props.loadingText ?? t('loading')) : placeholder ?? (props.multiple ? t('none') : label);

  const take = (id: string | undefined, close: () => void) => {
    const row = rows?.find((r) => r.id === id);
    if (!row) { close(); return; }
    if (rowOff(row)) {
      const way = wayOf(row);
      if (!way) return;
      if (!way.stays) close();
      way.onPress();
      return;
    }
    if (props.multiple || props.onRow?.(row)) return;
    if (row.id !== props.value) props.onChange(row.id);
    else props.onKeep?.(row.id);
    close();
  };

  const items = (only ? rows?.filter((r) => only(r, searched === (props.at ?? ''))) : rows)?.map(itemOf);
  const onQuery = (q: string) => {
    // The search may have hidden that row: its ways go until the keyboard is on a row again.
    setMarked(q.trim() === '' ? null : '');
    if (props.multiple) setQuery(q);
    if (!only) return;
    setSearched(q.trim() === '' ? null : props.at ?? '');
    props.onSearch?.(q.trim() !== '');
  };
  // As at the foot of the web's list: all rows the search leaves that can be picked join, one picked before stays. Over the list here,
  // where a long one never pushes it off the screen.
  const many = props.multiple ? props.onChangeMany : undefined;
  // A list that got short meanwhile has no search box, and shows every row whatever was typed before.
  const all = many && items ? filterItems(items, only || items.length > SEARCH_ABOVE ? query : '').map((i) => i.id).filter((id) => { const r = rows?.find((x) => x.id === id); return !!r && !rowOff(r); }) : [];

  return (
    <Box dir="row" shrink={1} boxRef={box}>
      <Popover
        label={label} width="picker" phone="sheet" isOpen={open && !props.isDisabled} onOpenChange={show}
        trigger={<PickerTrigger label={label} text={text} placeholder={!first && !several} isDisabled={!!props.isDisabled} {...(bit && !several && props.size !== 'toolbar' ? { tail: <Text colour="muted">{bit.text}</Text> } : {})} />}
      >
        {(close) => (
          <Box dir="column">
            {typeof top === 'function' ? top(close) : top}
            {many && rows?.length ? (
              <Box dir="row" gap={1} shrink={0}>
                <Button size="sm" variant="ghost" isDisabled={all.every((id) => ids.includes(id))} onPress={() => many([...new Set([...ids, ...all])])}>{t('all')}</Button>
                <Button size="sm" variant="ghost" isDisabled={ids.length === 0} onPress={() => many([])}>{t('clear')}</Button>
              </Box>
            ) : null}
            <Below ready={!!rows}><PickerPanel
              key={props.at ?? ''}
              label={label}
              items={items}
              // A short list whose search goes over more rows than it shows: the box always stands there.
              {...(only ? { searchable: true } : {})}
              onQuery={onQuery}
              mode={props.multiple ? 'multi' : 'single'}
              value={ids}
              // Past the rows drawn at once the chosen one comes first: it would be cut away.
              keepOrder={(rows?.length ?? 0) <= PICK_DRAWN}
              searchLabel={props.searchPlaceholder ?? t('search')}
              emptyText={props.filling ?? props.emptyText ?? t('empty')}
              more={more}
              {...(status ? { status: { error: status.error ?? true, title: t('failed'), ...(status.onRetry ? { onRetry: status.onRetry } : {}) } } : {})}
              {...(add ? { renderCreate: () => <AddRow add={add} close={close} /> } : {})}
              onChange={(next) => {
                if (!props.multiple) { take(next[0], close); return; }
                const added = next.find((id) => !ids.includes(id));
                const row = rows?.find((r) => r.id === added);
                if (row && rowOff(row)) take(added, close);
                else if (!row || !props.onRow?.(row)) props.onChangeMany(next);
              }}
              onRowFocus={setMarked}
            /></Below>
            <Ways row={marked === null ? chosen[0] : rows?.find((r) => r.id === marked)} close={close} />
            {foot?.(close)}
          </Box>
        )}
      </Popover>
    </Box>
  );
};
