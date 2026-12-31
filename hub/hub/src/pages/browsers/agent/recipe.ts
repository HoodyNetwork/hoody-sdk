// The few commands an agent needs in a browser that is open already, ready to run: which browser, which tab, and how to look, act and
// read in one step each. Without them it read 20 KB of its skill and asked for the tab and the generation first: 7 to 32 steps for one
// typed word, measured on hoody.com on 12-30; with them 1 or 2. In English, for the agent. What stands on the page is never put in here:
// it comes from the web site, and this text goes out as the person's own words.

/** One browser as the commands name it. */
export interface Given {
  index: number;
  /** The id of its computer, when that is not the one the agent runs on. */
  far?: string | undefined;
  generation?: string | null | undefined;
  /** The open tab. Left out: the commands take the one in front. */
  tab?: number | undefined;
}

const flags = ({ index, far, generation, tab }: Given) => [
  ...(far ? [`-c ${far}`] : []), `--browser-id ${index}`, ...(tab ? [`--tab-id ${tab}`] : []), ...(generation ? [`--instance-generation ${generation}`] : []),
].join(' ');

/** A browser of the agent's own, on the first number where none runs: a start on a taken number hands back somebody else's browser. */
const START = `for N in $(seq 1 30) ''; do hoody browser get --browser-id "$N" --no-start 2>&1 | grep -q 'Error \\[404' && break; done
G=$(hoody browser start --browser-id "$N" -o json | jq -r .instanceGeneration); T=$(hoody browser tabs list --browser-id "$N" --no-start -o json | jq -r '.[0].id'); echo "number $N tab $T generation $G"
These two lines start one browser, on a number where none runs: run them once for each you need, together with the first use. After that write the values in:
B="--browser-id $N --tab-id $T --instance-generation $G"`;

const LOOK = `look() { hoody browser snapshot get $B --mode interactive -o json | jq -r '.url, .title, .snapshotId, .snapshot' | head -c 14000; }`;

/** `which`: the browser without its tab, for the one command here that takes no tab. */
const usual = (which: string) => `- Look at the page: look
- Do something and see what came of it, in ONE command: hoody browser actions run $B --steps '[{"action":"fill","target":{"role":"combobox","name":"Search"},"value":"some words"}]' && look
  Up to 20 steps in one call, so a whole form goes at once. Actions: click, fill (a date as 2027-01-31, a time as 19:30), press ("key":"Enter"), select ("values":[..]), check ("checked":true), scroll ("deltaY":600). A target is {"ref":"e12","snapshotId":"gen_..:3"} from the last look (surest for a link or a long name), {"role":..,"name":..} with the whole name, or {"label":..}, {"text":..}, {"selector":..}. When the step loads a new page, put "sleep 2" before look. When it opened a new tab instead, hoody browser tabs list ${which} --no-start -o json names it: put its id into B.
- Open an address in this tab: hoody browser navigate $B --url https://example.com && look
- Read what the page says (look shows only what can be pressed or filled in): hoody browser text get $B | head -c 14000, also right behind navigate in place of look
Typed text shows as <value hidden> or not at all: a step that answered without an error has typed it, no picture is needed as proof.
409 TAB_PROTECTED: the person had this page to themselves before. Its text, pictures and typed values stay closed to you, look and actions work: go on with those, do not search for the reason.
409 HANDOFF_ACTIVE: the person has the browser now. Say so and end your turn.
A target that is not found, or 409 STALE_SNAPSHOT: look once more, then go on with what is there.`;

/** `skill`: where everything else stands. */
export function recipeOf(given: readonly Given[], skill: string): string {
  const [one] = given;
  const own = given.length === 0 ? START
    : given.length === 1 && one ? `B="${flags(one)}"`
      : given.map((row) => `B="${flags(row)}"   # browser number ${row.index}`).join('\n');
  const some = `${given.some((row) => row.far) ? '[-c <its computer>] ' : ''}--browser-id <its number>`;
  return `Everything for the usual task is here: load no skill and read no help first. In your shell:\n${own}\n${LOOK}\n${usual(given.length === 1 && one ? flags({ index: one.index, far: one.far }) : some)}\n`
    + `${given.length > 1 ? 'Take the B of the browser you mean; one command may do the same in several, one after the other. ' : ''}Variables end with each command: put B and look before every one. Only when this is not enough, read ${skill}, by section.`;
}
