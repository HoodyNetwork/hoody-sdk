// SegmentedControl in the terminal: one of a few, drawn as the kit draws every one-of choice (RadioGroup, a pick-one
// table): "(•) Label" bold for the chosen one, "( ) Label" muted for the others, two cells apart, so the choice reads in
// mono and never looks like a strip that scrolls. As React Aria's toggle group (a toolbar of radios): one Tab stop,
// Left/Right move the focus between enabled segments without wrapping, Enter / Space or a click choose (a disabled
// segment with a reason stays reachable and shows the reason instead, as the web's soft-disabled segment). A count
// follows its label in muted text. With `param` the choice lives in the URL as on the web (the first item is the
// default and leaves it clean). Every variant draws this one form: the folder and underline variants are tab rows on
// the web, and a second tab rule under a page's own tabs would read as two levels of the same thing. A control whose
// labels do not all fit whole draws a Select of the same choices (the web does so for fullWidth only; a clipped
// terminal row would silently drop choices). A form row (showLabel, description, info) is a FieldFrame; `info` shows
// as its help line when there is no description.
import type * as Web from './SegmentedControl';
import { useCallback, useRef, useState } from 'react';
import { useToggleGroupState } from 'react-stately/useToggleGroupState';
import { Box, Pressable, Text, useBoxSize, type Focusable } from '../../term/prim';
import type { BoxRenderable } from '@term/kit';
import { focusInk } from '../../term/prim/FocusInk';
import { cellWidth } from '../../term/prim/Caret';
import { RADIO_GAP, badgeText, rowNeed, segText } from './termSegmented';
import { Select } from '../forms/more';
import { SoftPress } from './termPress';
import { FieldFrame } from '../forms/termField';
import { useSearchParam } from '../nav';
import { GLYPH } from '@term/kit';

export type { SegmentItem, SegmentedControlProps } from './SegmentedControl';

type Item = Web.SegmentItem;

/** The laid-out box of an engine node, as far as this module reads it. */
interface Geo { screenX: number; width: number; parent: Geo | null }
/** How many boxes up a row that runs past its box is looked for: the control's own row and the group holding it. */
const PUSH_REACH = 3;
/** The control folded because the row holding it ran past its box: the room it has, and how many steps up the box is
 *  that ran past (the row whose own box clips it). */
interface Pushed { room: number; steps: number; /** rowNeed of the items it folded for. */ need: number }
const samePushed = (a: Pushed, b: Pushed): boolean => a.room === b.room && a.steps === b.steps && a.need === b.need;
/** What the fold was laid out in: the clipping box's width and the cells the rest of the row takes beside this one. */
interface FoldGeo { outer: number; beside: number }

/** What a choice says under its name (a segment's description, a Select option's): its count and its badge. */
const describe = (x: Item): string | undefined =>
  [x.count !== undefined ? String(x.count) : null, x.badge ?? null, x.isDisabled && x.disabledReason ? x.disabledReason : null].filter((w): w is string => !!w).join(' · ') || undefined;
function Segmented({ items, label, fullWidth, isDisabled, value, onChange }: { items: readonly Item[]; label: string; fullWidth?: boolean; isDisabled?: boolean; value: string | undefined; onChange: (v: string) => void }) {
  // The web's rule: no value means the first enabled item; a value naming no item shows no choice; a disabled one shows
  // the first enabled item.
  const named = items.find((x) => x.id === value);
  const firstOn = items.find((x) => !x.isDisabled)?.id;
  const current = named && !named.isDisabled ? value : value === undefined || named ? firstOn : undefined;
  // React Stately's toggle group state (the web's ToggleButtonGroup: single, never empty), given the web's `current`.
  const state = useToggleGroupState({
    selectionMode: 'single', disallowEmptySelection: true, isDisabled,
    selectedKeys: current !== undefined ? [current] : [],
    onSelectionChange: (keys) => { const next = [...keys][0]; if (next !== undefined && String(next) !== current) onChange(String(next)); },
  });
  const pick = (id: string): void => {
    if (id !== current) state.setSelected(id, true);
  };
  // React Aria's toggle group is a toolbar: ← → move the focus between enabled segments (no wrap), Enter / Space or a
  // click choose; Tab enters at the segment last focused (else the first enabled) and leaves the group.
  const handles = useRef(new Map<string, Focusable | null>());
  const [last, setLast] = useState<string | undefined>();
  // A disabled segment that says why (disabledReason) is soft: it stays in the tab order and the arrows' reach, a press
  // shows its reason under it and never chooses it (the web's soft-disabled ToggleButton; SoftPress).
  const softOf = (x: Item): boolean => !isDisabled && !!x.isDisabled && !!x.disabledReason;
  const usable = items.filter((x) => (!x.isDisabled || softOf(x)) && !isDisabled);
  const entry = usable.some((x) => x.id === last) ? last : usable[0]?.id;
  const move = (from: string, dir: 1 | -1): boolean => {
    const at = usable.findIndex((x) => x.id === from);
    const to = usable[at + dir];
    if (to) handles.current.get(to.id)?.focus();
    return true;
  };
  const [size, onSize] = useBoxSize();
  // The web falls back only for fullWidth (a browser row overflows visibly otherwise). Here an overflowing row would be
  // clipped and its last choices silently gone (7 colours in a dialog), so any row that cannot hold every
  // whole segment shows the Select. The measured box is the ROOM the row is given, the same box in both modes: it asks
  // for the segments' width and shrinks to what is left (full width when fullWidth). Measuring what is drawn would
  // stick: the Select's own box is always narrower than the segments, so one narrow first layout would never come back.
  const need = rowNeed(items);
  // A row that does not shrink (a page's own group: the segments and a button after them) is laid out past its box
  // instead of squeezing this one, so the box above never gets narrower than the segments. That is the same lost
  // room: read before each paint, the cells by which a box around this one (PUSH_REACH boxes up at most) runs past
  // ITS box, which clips it, are taken off the room, and the Select is drawn in what is left.
  // The fold is a function of the row as it is NOW, never of how it got there: what it was laid out in (the clipping
  // box's width, the cells the rest of the row takes) is noted once it is drawn, and when either changes (a wider
  // pane, a sibling gone, a scrollbar come or gone) the fold is let go and the row measured again from the whole
  // segments, as a fresh mount does. So a widened row and a row opened at that width draw the same.
  const [pushed, setPushed] = useState<Pushed | null>(null);
  const laid = useRef<FoldGeo | null>(null);
  /** The layout a fold was last let go in because the segments fit it (see the hook). */
  const refit = useRef<FoldGeo | null>(null);
  // The overflow that made the last cut: a paint that still runs past by as much (or more) after it means the boxes
  // beside this one overflow the row on their own, and cutting this one further changes nothing (it only re-rendered
  // on every paint). Cleared by a paint with no overflow.
  const cutAt = useRef<number | null>(null);
  const hook = useRef<((n: Geo) => void) | null>(null);
  hook.current = (me) => {
    if (fullWidth) return;
    // The cells by which a box around this one runs past its own box, and which box that is.
    let over = 0;
    let steps = 0;
    let n = 1;
    for (let a: Geo = me; a.parent && n <= PUSH_REACH; a = a.parent, n++) {
      const past = a.screenX + a.width - (a.parent.screenX + a.parent.width);
      if (past > over) { over = past; steps = n; }
    }
    if (over <= 0) cutAt.current = null;
    if (!pushed) {
      laid.current = null;
      if (over > 0 && me.width > 1) { cutAt.current = over; setPushed({ room: Math.max(1, me.width - over), steps, need }); }
      return;
    }
    // Other items (a shorter list): measure again from the whole segments.
    if (pushed.need !== need) { cutAt.current = null; laid.current = null; setPushed(null); return; }
    // The row that ran past (`steps` - 1 boxes up) and the box that clips it (its parent).
    let row: Geo | null = me;
    for (let i = 1; i < pushed.steps && row; i++) row = row.parent;
    const geo: FoldGeo | null = row && row.parent ? { outer: row.parent.width, beside: row.width - me.width } : null;
    if (!geo) { cutAt.current = null; laid.current = null; setPushed(null); return; }
    // Still past right after the cut (the row was laid out with the folded width once): cut once more, not when there is
    // no room left to give, or when the last cut did not lower the overflow.
    if (over > 0 && laid.current === null) {
      if (pushed.room <= 1 || (cutAt.current !== null && over >= cutAt.current)) { laid.current = geo; return; }
      const next: Pushed = { room: Math.max(1, pushed.room - over), steps, need };
      if (samePushed(next, pushed)) { laid.current = geo; return; }
      cutAt.current = over;
      setPushed(next);
      return;
    }
    if (laid.current !== null && (laid.current.outer !== geo.outer || laid.current.beside !== geo.beside)) { cutAt.current = null; laid.current = null; refit.current = null; setPushed(null); return; }
    laid.current = geo;
    // A fold made by a layout that was still settling (a drawer opening: a box around this one ran past for one
    // paint) is not what the row is NOW. So a fold, once drawn, is let go one time for the layout it is in, and the
    // row is measured again from the whole segments: if it runs past again the fold comes back and stays.
    if (!(refit.current && refit.current.outer === geo.outer && refit.current.beside === geo.beside)) {
      refit.current = geo; cutAt.current = null; laid.current = null; setPushed(null);
    }
  };
  const boxRef = useCallback((n: BoxRenderable | null) => {
    if (n) n.renderBefore = function () { hook.current?.(n); };
  }, []);
  // shrink caps it in a row; maxWidth in a column (a row's width is the column's cross axis, which shrink never cuts).
  const room = fullWidth ? { grow: 1, shrink: 1, minWidth: 0 } : { width: need, maxWidth: '100%' as const, shrink: 1, minWidth: 0 };
  // fullWidth grows into the row, and its basis is the segments' width in BOTH modes: the Select's box also holds a
  // zero-height strut of that width. A basis of what is drawn (the narrower Select) would take a smaller share beside
  // another grow item, so a row with room for the segments would have a second stable layout stuck on the Select. The
  // Select stays a column child, stretched to the box and cut with "…".
  if (pushed || (size && size.width > 0 && need > size.width)) {
    return (
      <Box onSize={onSize} boxRef={boxRef} {...(pushed ? { width: pushed.room, shrink: 1, minWidth: 0 } : room)}>
        {fullWidth ? <Box width={need} height={0} shrink={0} /> : null}
        <Select
          aria-label={label}
          options={items.map((x) => ({ value: x.id, label: x.label, description: describe(x), isDisabled: x.isDisabled }))}
          value={current}
          onChange={(v) => pick(v)}
          isDisabled={isDisabled}
        />
      </Box>
    );
  }
  return (
    <Box onSize={onSize} boxRef={boxRef} {...room} dir="row">
      <Box dir="row" shrink={0} gap={RADIO_GAP} sem={{ role: 'radiogroup', name: label, disabled: isDisabled || undefined }}>
        {items.map((x) => {
          const on = x.id === current;
          const off = isDisabled === true || x.isDisabled === true;
          const face = ({ focused }: { focused: boolean }) => (
            <Text colour={off ? 'faint' : on ? 'ink' : 'muted'} bold={on} dim={off && !on} {...focusInk(focused)}>
              {on ? GLYPH.radioOn : GLYPH.radioOff}{' '}
              {x.label}
              {x.count !== undefined ? <Text colour="muted">{` ${x.count}`}</Text> : null}
              {x.badge ? <Text colour={off ? 'faint' : 'ok'}>{badgeText(x)}</Text> : null}
            </Text>
          );
          const handle = { get current() { return handles.current.get(x.id) ?? null; }, set current(h) { handles.current.set(x.id, h); } };
          const onKey = (k: { name: string }) => (k.name === 'right' ? move(x.id, 1) : k.name === 'left' ? move(x.id, -1) : false);
          if (softOf(x))
            return (
              <SoftPress
                key={x.id}
                off={false}
                soft
                reason={x.disabledReason}
                tabStop={x.id === entry}
                handle={handle}
                onFocus={(f) => { if (f) setLast(x.id); }}
                onKey={onKey}
                sem={{ role: 'radio', name: x.label, checked: on, ...(describe({ ...x, isDisabled: false }) !== undefined ? { description: describe({ ...x, isDisabled: false }) } : {}) }}
              >
                {face}
              </SoftPress>
            );
          return (
            <Pressable
              key={x.id}
              dir="row"
              shrink={0}
              disabled={off}
              tabStop={x.id === entry}
              handle={handle}
              onFocusChange={(f) => { if (f) setLast(x.id); }}
              onPress={() => pick(x.id)}
              onKey={onKey}
              sem={{ role: 'radio', name: x.label, checked: on, ...(describe(x) !== undefined ? { description: describe(x) } : {}) }}
            >
              {face}
            </Pressable>
          );
        })}
      </Box>
    </Box>
  );
}

function UrlSegmented({ param, push, onChange, ...rest }: { items: readonly Item[]; label: string; fullWidth?: boolean; isDisabled?: boolean; param: string; push?: boolean; onChange?: (v: string) => void }) {
  const [value, setValue] = useSearchParam(param);
  const first = rest.items[0]?.id;
  return (
    <Segmented
      {...rest}
      value={rest.items.some((x) => x.id === value) ? value : undefined}
      onChange={(v) => {
        setValue(v === first ? undefined : v, { replace: !push });
        onChange?.(v);
      }}
    />
  );
}

/** Terminal SegmentedControl — choose among a small set of mutually exclusive values. */
export function SegmentedControl<K extends string = string>({ param, push, value, onChange, showLabel, description, info, items, label, fullWidth, isDisabled }: Web.SegmentedControlProps<K>) {
  const change = onChange as ((v: string) => void) | undefined;
  const control = param
    ? <UrlSegmented items={items} label={label} fullWidth={fullWidth} isDisabled={isDisabled} param={param} push={push} onChange={change} />
    : <Segmented items={items} label={label} fullWidth={fullWidth} isDisabled={isDisabled} value={value} onChange={(v) => change?.(v)} />;
  const help = description !== undefined && description !== null && description !== false;
  if (!showLabel && !help && !info) return control;
  return (
    <FieldFrame label={label} disabled={isDisabled} description={help ? description : info}>
      {control}
    </FieldFrame>
  );
}
