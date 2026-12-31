// ComputerPicker in the terminal (the web's ComputerPicker.tsx; same contract, same order rules in ComputerPicker.pure.ts),
// and the pieces ProjectPicker and ProgramPicker build on.
//   - PickerTrigger: a field-like control `│ lead text tail ▾`; Enter, Space, ↓ or a click opens its popover. Named as
//     on the web: the shown words (text, tail, spoken state), then what it is for (the PickerField's label, else
//     `label`). A placeholder is faint; disabled is faint and inert.
//     In a row too short for it (the Files bar at 80 columns) the name gives way first, down to four cells, as on the
//     web (.name min-width 4ch); then the tail goes whole and the name takes its room back. The web cuts the realm's
//     name down to its square there; half a chip in one line of text reads as noise, and the shell's header names the
//     realm. Lead and ▾ always stay.
//   - PickerPopover: the kit Popover (overlay Layer) at its width, anchored to the trigger and clamped to the screen;
//     a narrow terminal keeps it anchored (no phone sheet: Popover.term's rule).
//   - RealmChip: the realm's colour as a swatch (prim FieldSwatch; nothing in mono) and its name, never one alone.
//   - A row is the Hub's one computer row (data/ComputerRow): the computer's colour, its name, then at the line's end its
//     country as letters (never the emoji flag), where it runs (its server's name), its realm and its state in words,
//     running included. The trigger has room for one mark only: ● running, ○ not, with the word in its name.
import { isValidElement, useContext, useEffect, useState, type ReactNode } from 'react';
import type * as Web from './ComputerPicker';
import { Box, Pressable, Text, useBoxSize } from '../../term/prim';
import { cellWidth, cutCells } from '../../term/prim/TableCells';
import { FieldSwatch } from '../../term/prim/FieldSwatch';
import { realmHex } from '../../term/shell/realmColour';
import { ComputerLetter, ComputerStatePill, useComputerStateWord } from '../data/ComputerRow';
import { TEXT_MIN } from '../data/ComputerRow.pure';
import { ComputerMark } from '../data/ComputerMark';
import { StatusPill } from '../data/Display';
import { CountryFlag } from '../controls/CountryFlag';
import { ControlRow } from '../forms/termField';
import { useFieldLock } from '../forms/lock';
import { Popover } from '../overlays/Popover';
import { useComputerLight, useShellData } from '../../shell/context';
import { AddRow } from './AddRow';
import { useStrings } from '../strings';
import { PickerPanel, type PickerItem } from './PickerPanel';
import { usePickerField } from './PickerField';
import { PickerFieldWords } from './pickerFieldWords';
import { arrangeComputers, flagCode, kindOf, PARKED } from './ComputerPicker.pure';
import strings from './ComputerPicker.strings.en.json';

export type { ComputerChoice, ComputerPickerProps, PickerTriggerProps } from './ComputerPicker';
export { arrangeComputers } from './ComputerPicker.pure';

/** The words a trigger part shows, for its name: text as it is; an element's string children; a RealmChip's realm. */
function words(n: ReactNode): string {
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(words).filter(Boolean).join(' ');
  if (isValidElement<{ children?: ReactNode; realm?: { name?: string } }>(n)) return n.props.realm?.name ?? words(n.props.children);
  return '';
}

/** The name keeps this many cells before the tail goes (the web's `.name { min-width: 4ch }`). */
const NAME_MIN = 4;

/** Terminal PickerTrigger — name a picker by its current selection and field label. */
export const PickerTrigger: typeof Web.PickerTrigger = (props) => {
  const { label, lead, text, placeholder, spoken, tail, isDisabled } = props;
  // Popover.term's opener arrives as the trigger's press (as React Aria's DialogTrigger gives its button one).
  const open = (props as { onPress?: () => void }).onPress;
  const field = usePickerField();
  const fw = useContext(PickerFieldWords);
  const shown = [words(text), words(tail), spoken].filter(Boolean).join(' ');
  const name = `${shown} ${fw?.label ?? label}`.trim();
  const description = fw ? [fw.error, fw.description].map(words).find(Boolean) : undefined;
  // The room rule needs the trigger's width as the row gives it and the widths of its parts as they are when whole:
  // the lead and the tail are measured (the tail only while it is drawn, kept per its words), the name is counted.
  const [size, onSize] = useBoxSize();
  const [leadSize, onLead] = useBoxSize();
  const tailKey = words(tail);
  const [tailW, setTailW] = useState<{ key: string; w: number } | null>(null);
  const nameW = typeof text === 'string' ? cellWidth(text) : null;
  const tailWhole = tail === undefined ? 0 : tailW?.key === tailKey ? tailW.w : null;
  const leadWhole = lead === undefined ? 0 : leadSize?.width ?? null;
  // │, its space, the parts with one cell between them, ▾.
  const whole = nameW === null || tailWhole === null || leadWhole === null ? null : 2 + (lead !== undefined ? leadWhole + 1 : 0) + nameW + (tail !== undefined ? 1 + tailWhole : 0) + 2;
  const nameMin = Math.min(NAME_MIN, nameW ?? 0);
  const showTail = tail !== undefined && (whole === null || !size || size.width >= whole - (nameW ?? 0) + nameMin);
  // Its floor: │, its space, the lead, the name's four cells, ▾. Popover.term's anchor takes it (`hxFloor`), so a row
  // too short for even that cuts its other parts instead of squeezing the trigger until ▾ falls outside it (the Files
  // bar at 80 columns with a long path).
  const floor = leadWhole === null ? null : 2 + (lead !== undefined ? leadWhole + 1 : 0) + nameMin + 2;
  const reportFloor = (props as { hxFloor?: (cells: number) => void }).hxFloor;
  useEffect(() => { if (floor !== null) reportFloor?.(floor); }, [floor, reportFloor]);
  return (
    <Pressable
      dir="row"
      shrink={1}
      // Its whole width stays its basis while the tail is out, so the tail comes back when the row has room again.
      {...(whole !== null ? { basis: whole } : {})}
      {...(floor !== null ? { minWidth: floor } : {})}
      onSize={onSize}
      disabled={isDisabled}
      focusPaint={false}
      onPress={() => open?.()}
      onKey={(k) => { if (k.name === 'down' || k.name === 'up') { open?.(); return true; } return false; }}
      sem={{ role: 'button', name, popup: 'dialog', ...(description ? { description } : {}), ...(field?.invalid ? { invalid: true } : {}) }}
    >
      {({ focused }) => (
        <ControlRow focused={focused} invalid={field?.invalid} disabled={isDisabled}>
          {lead !== undefined ? <Box dir="row" gap={1} shrink={0} onSize={onLead} sem={{ hidden: true }}>{lead}</Box> : null}
          {/* It gives way first and takes the whole cut (shrink 1000): the words and marks around it keep their cells. */}
          {/* With the tail out it takes the room left, so ▾ stays at the field's end (the web's caret). */}
          <Box shrink={1000} grow={showTail ? 0 : 1} minWidth={nameMin}><Text truncate colour={isDisabled || placeholder ? 'faint' : 'ink'} bold={focused}>{text}</Text></Box>
          {/* A "·" before the tail: on the web the tail is a chip of its own; in one row of text
              "atlas █ Personal ▾" would read as a second dropdown. One ▾ stays, at the end. */}
          {showTail ? <Box dir="row" gap={1} shrink={0} onSize={(w) => setTailW((o) => (o && o.key === tailKey && o.w === w ? o : { key: tailKey, w }))} sem={{ hidden: true }}><Text colour="faint">·</Text>{tail}</Box> : null}
          <Box shrink={0}><Text colour="faint">▾</Text></Box>
        </ControlRow>
      )}
    </Pressable>
  );
};

// The trigger gives way in a short row (its name cuts with "…", then the tail goes; lead and ▾ stay): the web's Files bar
// `.bar > .picker { flex: 0 100 auto }`. Read by Popover.term's anchor.
(PickerTrigger as { hxGivesWay?: boolean }).hxGivesWay = true;

/** Terminal PickerPopover — open the picker in a popover or a phone sheet. */
export const PickerPopover: typeof Web.PickerPopover = ({ trigger, label, width = 'picker', children }) => (
  <Popover trigger={trigger} label={label} width={width} phone="sheet">
    {children}
  </Popover>
);

/** Terminal RealmChip — pair a realm’s name with its colour. */
export const RealmChip: typeof Web.RealmChip = ({ realm }) => {
  const hex = realmHex(realm.color);
  return (
    <Box dir="row" gap={1} shrink={0}>
      {hex ? <FieldSwatch value={hex} cells={1} /> : null}
      <Text colour="muted">{realm.name}</Text>
    </Box>
  );
};

/** The web's small colour square (a project's own colour): one swatch cell (prim FieldSwatch: nothing in mono, and
 *  nothing for a colour that is not a hex). */
export const ColourSquare: typeof Web.ColourSquare = ({ color }) => <FieldSwatch value={color} cells={1} />;

/** The trigger's lead. One name stands there, so there is no column to keep: a computer without a colour draws no letter
 *  and leaves its two cells to the name. */
function Lead({ c }: { c: Web.ComputerChoice }) {
  const code = flagCode(c.flag);
  // The dot says what the state's word says: an expired server's computer may still report that it runs.
  const light = useComputerLight()(c.shown, c.computer ?? c.id);
  const running = light ? light === 'running' : c.running;
  return (
    <Box dir="row" gap={1} shrink={0}>
      <Text colour={running ? 'ok' : 'faint'}>{running ? '●' : '○'}</Text>
      <ComputerMark color={c.color} />
      {code ? <CountryFlag code={code} /> : null}
    </Box>
  );
}

/** The cells between two parts of a row's end. */
const GAP = 2;

/** The cells the place and the realm get in `room` cells (each takes its gap with it). The place gives way first, from
 *  its end: the server's name, then the city, its country letters last. The realm still tells two computers of one name
 *  apart, so it stays whole until the place is down to TEXT_MIN. 0: not drawn. */
function endCells(room: number, place: number, realm: number, realmMin: number): { place: number; realm: number } {
  const beside = realm ? realm + GAP : 0;
  const least = Math.min(place, TEXT_MIN);
  const left = Math.min(place, room - beside - GAP);
  if (place && left >= least) return { place: left, realm };
  const kept = room - (place ? least + GAP : 0) - GAP;
  if (realm && kept >= Math.min(realm, realmMin)) return { place: least, realm: Math.min(realm, kept) };
  const alone = Math.min(realm, room - GAP);
  return { place: 0, realm: realm && alone >= Math.min(realm, realmMin) ? alone : 0 };
}

/** The widest place, realm and state of a list, in cells. */
interface Columns { place: number; realm: number; state: number }

/** Where a computer runs as its row says it: the country's letters, then the place. */
function placeOf(c: Web.ComputerChoice): string {
  const code = flagCode(c.flag);
  return c.place ? (code ? `${code} ${c.place}` : c.place) : '';
}

const widest = (cells: readonly number[]) => Math.max(0, ...cells);

/** A row's end: the place, the realm, the state. The state always stays whole; the place and the realm share the cells
 *  the name leaves (endCells). They are counted out here and not left to the layout's own shrinking: with a part that
 *  has to give up more than it has, that sometimes shrank nothing, and the state fell off the row's end.
 *  `columns`: the widest place, realm and state of the list in cells, so each starts in one column down the list; a row
 *  too short for them cuts its own. */
function Aside({ c, underRealm, columns }: { c: Web.ComputerChoice; underRealm?: boolean; columns: Columns }) {
  const [size, onSize] = useBoxSize();
  const width = columns.state;
  const place = placeOf(c);
  const realm = c.realm && !underRealm ? c.realm : undefined;
  const hex = realm ? realmHex(realm.color) : undefined;
  const mark = hex ? 2 : 0;
  const room = (size?.width ?? 0) - width;
  const inColumns = endCells(room, place ? columns.place : 0, realm ? columns.realm : 0, mark + TEXT_MIN);
  // Too short a row for the columns: its own words count then, never a place cut for blanks after a short realm.
  const fit = inColumns.place < cellWidth(place) ? endCells(room, cellWidth(place), realm ? mark + cellWidth(realm.name) : 0, mark + TEXT_MIN) : inColumns;
  return (
    // A basis of nothing: the box takes what the name leaves, never what it holds, so its width does not depend on the cut.
    <Box dir="row" gap={GAP} grow={1} basis={0} shrink={1} minWidth={width} justify="end" onSize={onSize}>
      {fit.place ? <Box shrink={0} minWidth={fit.place}><Text shrink={0} colour="muted">{cutCells(place, fit.place, 'end')}</Text></Box> : null}
      {realm && fit.realm ? (
        <Box dir="row" gap={1} shrink={0} minWidth={fit.realm}>
          {hex ? <FieldSwatch value={hex} cells={1} /> : null}
          <Text shrink={0} colour="muted">{cutCells(realm.name, fit.realm - mark, 'end')}</Text>
        </Box>
      ) : null}
      <Box shrink={0} minWidth={width}>
        {c.shown ? <ComputerStatePill state={c.shown} id={c.computer ?? c.id} /> : c.state ? <StatusPill tone={kindOf(c) === 'running' ? 'ok' : 'neutral'} dot>{c.state}</StatusPill> : null}
      </Box>
    </Box>
  );
}

/** Terminal ComputerPicker — pick a computer without changing the shell selection. */
export const ComputerPicker: typeof Web.ComputerPicker = ({ label, computers, value, onChange, placeholder, status, more, add, isDisabled: disabledProp }) => {
  const t = useStrings(strings);
  const isDisabled = useFieldLock(disabledProp);
  const failed = !!status?.error;
  const shell = useShellData();
  const current = shell.realms.find((r) => r.id === shell.realmId)?.name;
  const picked = computers?.find((c) => c.id === value);
  const groupWords = { notRunning: t('notRunning'), noRealm: t('noRealm') };
  const word = useComputerStateWord();
  const lightOf = useComputerLight();
  const wordOf = (c: Web.ComputerChoice) => (c.shown ? word(lightOf(c.shown, c.computer ?? c.id)) : c.state);
  const rows = computers && arrangeComputers(computers, current, groupWords);
  const columns: Columns = {
    place: widest((computers ?? []).map((c) => cellWidth(placeOf(c)))),
    // Only the realms a row draws: under its realm's heading a row draws none.
    realm: widest((rows ?? []).map(({ c, underRealm }) => (c.realm && !underRealm ? (realmHex(c.realm.color) ? 2 : 0) + cellWidth(c.realm.name) : 0))),
    state: widest((computers ?? []).map((c) => { const w = wordOf(c); return w ? 2 + cellWidth(w) : 0; })),
  };
  const items: PickerItem[] | undefined = rows?.map(({ c, group, groupLabel, underRealm }) => ({
    id: c.id,
    label: c.name,
    aside: <Aside c={c} underRealm={underRealm} columns={columns} />,
    keywords: [c.place, c.realm?.name, wordOf(c)].filter((w): w is string => !!w),
    ...(group ? { group, groupLabel } : {}),
    lead: <ComputerLetter name={c.name} color={c.color} />,
    isDisabled: !!c.disabledReason,
    disabledReason: c.disabledReason,
  }));
  const trigger = (
    <PickerTrigger
      label={label}
      isDisabled={isDisabled || (!computers && !failed)}
      lead={picked ? <Lead c={picked} /> : undefined}
      text={picked ? picked.name : !computers ? t(failed ? 'failed' : 'loading') : placeholder ?? t('placeholder')}
      placeholder={!picked}
      spoken={picked && wordOf(picked)}
      tail={picked?.realm ? <RealmChip realm={picked.realm} /> : undefined}
    />
  );
  return (
    <PickerPopover trigger={trigger} label={label} width="wide">
      {(close) => (
        <PickerPanel
          label={label}
          items={items}
          mode="single"
          isDisabled={isDisabled}
          value={picked ? [picked.id] : []}
          searchable
          searchLabel={t('search')}
          emptyText={t('empty')}
          collapsible={[PARKED]}
          keepOrder
          status={status?.error ? { error: status.error, onRetry: status.onRetry, title: t('failed') } : undefined}
          more={more}
          {...(add ? { renderCreate: () => <AddRow add={add} close={close} isDisabled={isDisabled} /> } : {})}
          onChange={(ids) => {
            const id = ids[0];
            if (isDisabled) return;
            if (id !== undefined && id !== picked?.id) onChange(id);
            close();
          }}
        />
      )}
    </PickerPopover>
  );
};
