// What the Running list's columns differ in between the web and the terminal (listPlan.term.ts). view.tsx builds one
// set of columns from these, so every other rule of the list stays in one place.
import type { ColumnDef } from '@kit';
import type { Row } from '../logic';

/** A column's meta, as the kit table reads it. */
export type Meta = NonNullable<ColumnDef<Row>['meta']>;

/** A list row's line 2 leads with the kind (System, Temporary). */
export const KIND_FIELD: boolean = true;

/** Up has its own table column and list field. */
export const UP_COLUMN: boolean = true;

/** A row's own line says its address, or why it needs a look. Off on the web, whose card says both. */
export const NOTE_FIELD: boolean = false;

/** A program that is not up shows its port as plain text rather than a dead link. */
export const IDLE_PORT_PLAIN: boolean = true;

/** A list row's single port says "Port 3000" for readable meta text. */
export const PORT_LABELLED: boolean = true;

/** A list row's Sandbox field shows every sandbox state (No policy and Policy set too). */
export const SANDBOX_FIELD_QUIET: boolean = false;

/** A program's problem line points at Logs in the header menu and adds no second button. */
export const PROBLEM_LOGS_ACTION: boolean = false;

/** A page state's own action takes the first focus (never on the web, where the page keeps the browser's own). */
export const STATE_FIRST_FOCUS: boolean = false;

/** New program: Enter in a one-line field sends as the Add button does. Off on the web, where Enter in a field of
 *  this drawer does nothing. */
export const ENTER_SENDS: boolean = false;

/** A program's Ports table keeps its Alias column while no port has an alias: the column says where one would show. */
export const EMPTY_ALIAS_COLUMN: boolean = true;

/** The least width of an open port's Address cell, px. */
export const PORT_ADDRESS_MIN: number = 204;

/** The least width of an open port's Program cell, px. */
export const PORT_PROGRAM_MIN: number = 120;

/** The least width of an open port's "Who can open it" cell, px. */
export const PORT_WHO_MIN: number = 246;

/** The Name column: the kit's pinned column. */
export const NAME_META: Meta = { pinned: true, wraps: true, listWraps: true };

/** The State column: 164 px holds the longest state pill. `text` (the cell's words) is unused here. */
export function stateMeta(_text: (r: Row) => string): Meta {
  return { width: '164px', priority: 1, list: 'status' };
}

/** The Ports column, which also holds the row's change in flight: 248 px, "Unsure · Check again" beside the working
 *  mark fits without a cut. */
export const PORTS_META: Meta = { width: '248px', priority: 1, list: false };
