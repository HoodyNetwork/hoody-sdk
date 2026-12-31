// The Running list's columns in the terminal. A terminal list row has one meta line of three fields, and a table at
// 120 columns has room for three or four short columns, so the terminal says the same in fewer places than the web:
// - no kind field: the group rows (Temporary programs, System programs) already say it;
// - no Up column or field: the State cell says it ("Running · 3 days", "Running · Ends 09:40 AM"), so how long a
//   program has been up and when a temporary one ends never drop with a column, in a table or in a list row;
// - so a list row's line 2 is the port (or the change in flight) and the Sandbox field, which shows only what needs
//   a look (a problem, a warning, a read that failed): "No policy" under every row would double the list's height;
//   the table column and the program's detail show every sandbox state;
// - a program that is not up shows its port as plain text: nothing answers at its address;
// - a list row's single port says what the number is ("Port 3000").
// Two more terminal rules live here, read by the program's detail and the page's states:
// - the problem line carries its own Logs button: the header's Logs is folded into its menu;
// - a state's own action takes the first focus, so Enter does what the key line says;
// - in New program, Enter in a one-line field sends as the Add button does, through the same check.
// And two for the ports tables, where every cell is one line:
// - a program's Ports table has no Alias column while no port shown has an alias: the empty column took the cells
//   the Address words need ("Open port 9100 (not running yet)");
// - an open port's Address needs 17 cells ("Only inside atlas") and who can open it 18, less than on the web: so at 80
//   columns each port still names its program, a Hoody kit program with its tag on a line under the name.
import type * as Web from './listPlan';

export const KIND_FIELD: typeof Web.KIND_FIELD = false;
export const UP_COLUMN: typeof Web.UP_COLUMN = false;
/** No card is drawn here, so the row says what a card does: its address, or the note (a reason, the sandbox). */
export const NOTE_FIELD: typeof Web.NOTE_FIELD = true;
export const IDLE_PORT_PLAIN: typeof Web.IDLE_PORT_PLAIN = true;
export const PORT_LABELLED: typeof Web.PORT_LABELLED = true;
export const SANDBOX_FIELD_QUIET: typeof Web.SANDBOX_FIELD_QUIET = true;
export const PROBLEM_LOGS_ACTION: typeof Web.PROBLEM_LOGS_ACTION = true;
export const STATE_FIRST_FOCUS: typeof Web.STATE_FIRST_FOCUS = true;
export const ENTER_SENDS: typeof Web.ENTER_SENDS = true;
export const EMPTY_ALIAS_COLUMN: typeof Web.EMPTY_ALIAS_COLUMN = false;
export const PORT_ADDRESS_MIN: typeof Web.PORT_ADDRESS_MIN = 136;
export const PORT_PROGRAM_MIN: typeof Web.PORT_PROGRAM_MIN = 88;
/** 18 cells: at 80 columns, and at 100 beside the menu, the program's name keeps its column beside it. */
export const PORT_WHO_MIN: typeof Web.PORT_WHO_MIN = 144;

/** At least 33 cells for the name. A pane too narrow for that beside State and Ports draws list rows (kit tableFits),
 *  whose line 2 has the Sandbox field a three-column table would drop. */
export const NAME_META: typeof Web.NAME_META = { pinned: true, minWidth: 264 };

/** As wide as its words, never cut: the state, and how long it has been up or when it ends. 16 px: the dot. */
export const stateMeta: typeof Web.stateMeta = (text) => ({ size: 'fit', fitText: text, fitPad: 16, cut: 'never', priority: 1, list: 'status' });

/** 22 cells: "Unsure [Check again]" beside its mark; a longer note grows the column from the room the others spare. */
export const PORTS_META: typeof Web.PORTS_META = { width: '176px', priority: 1, list: false };
