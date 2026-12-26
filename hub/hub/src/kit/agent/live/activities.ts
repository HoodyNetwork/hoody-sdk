// The closed list of activities a live phrase can name. A phrase is chosen from this list, never written: by the free rules
// (rules.ts) or, on a real doubt, by the decision model (wire.ts), which only ever sees the ids below as its labels.
// The words are `a.<id>` in LiveStatus.strings.<language>.json. The ids are plain English on purpose: they are what the model
// reads, whatever language the Hub is shown in.
//
// `seen` is what keeps a phrase true: the kinds of tool of which at least one must have been seen before the MODEL may choose the
// activity. A Bot that has only read files is not "Sketching the logo", whatever its title says. An empty list: only a rule may
// say it (a fact the model cannot know, such as "Waiting for you", or words so general that asking for them is a waste).

/** What a tool does, by its name alone (rules.ts familyOf). */
export const FAMILIES = ['read', 'write', 'run', 'web', 'browser', 'screen', 'image', 'workflow', 'helper', 'todo', 'ask', 'message', 'memory', 'logs', 'machine', 'other'] as const;
export type Family = (typeof FAMILIES)[number];

export const GROUPS = ['read', 'think', 'write', 'design', 'web', 'code', 'fix', 'check', 'run', 'setup', 'search', 'data', 'files', 'team'] as const;
export type Group = (typeof GROUPS)[number];

type Row = readonly [group: Group, seen: string];

/** A making activity: something is written, run or drawn. */
const MAKE = 'write run image browser screen';
const LOOK = 'read web browser run';

const ROWS = {
  reading_files: ['read', ''],
  reading_site_files: ['read', 'read run'],
  reading_code: ['read', 'read run'],
  reading_docs: ['read', 'read web'],
  reading_text: ['read', 'read'],
  reading_settings: ['read', 'read run machine'],
  reading_logs: ['read', 'read run logs'],
  searching_files: ['read', 'read run'],
  looking_around: ['read', 'read run'],
  looking_at_picture: ['read', 'read image browser screen'],

  thinking: ['think', ''],
  planning: ['think', 'read todo web memory'],
  comparing_options: ['think', 'read web browser'],
  working_out_details: ['think', 'read write todo'],

  writing_text: ['write', 'write'],
  writing_draft: ['write', 'write'],
  polishing_text: ['write', 'write'],
  translating_text: ['write', 'write'],
  writing_summary: ['write', 'write'],
  writing_report: ['write', 'write'],
  writing_docs: ['write', 'write'],
  writing_email: ['write', 'write message'],
  writing_notes: ['write', 'write memory'],
  making_slides: ['write', 'write run'],
  making_list: ['write', 'write todo'],

  sketching_logo: ['design', 'write image run screen'],
  refining_logo: ['design', 'write image run screen'],
  choosing_colors: ['design', 'write image'],
  choosing_fonts: ['design', 'write'],
  laying_out_page: ['design', 'write'],
  drawing_icons: ['design', 'write image'],
  matching_style: ['design', 'write'],
  making_picture: ['design', 'image write run screen'],
  editing_picture: ['design', 'image write run screen'],
  working_on_video: ['design', MAKE],
  working_on_sound: ['design', MAKE],

  building_website: ['web', 'write run'],
  building_page: ['web', 'write run'],
  changing_page: ['web', 'write'],
  opening_page: ['web', 'browser web'],
  checking_page: ['web', 'browser web screen'],
  checking_phone: ['web', 'browser'],
  checking_links: ['web', 'web browser run'],
  filling_form: ['web', 'browser screen'],
  publishing: ['web', 'run machine'],

  writing_code: ['code', 'write'],
  changing_files: ['code', ''],
  adding_feature: ['code', 'write'],
  tidying_code: ['code', 'write'],
  reviewing_code: ['code', 'read'],
  building_app: ['code', 'write run'],
  building_game: ['code', 'write run'],
  writing_script: ['code', 'write'],
  connecting_service: ['code', 'write run machine'],

  finding_cause: ['fix', 'read run logs browser'],
  fixing_it: ['fix', 'write'],
  trying_fix: ['fix', 'write run'],
  checking_fix: ['fix', 'run browser'],

  running_tests: ['check', 'run'],
  writing_tests: ['check', 'write'],
  checking_work: ['check', LOOK],
  measuring_speed: ['check', 'run browser'],
  checking_security: ['check', 'read run'],

  running_command: ['run', ''],
  running_script: ['run', 'run machine'],
  running_steps: ['run', ''],
  waiting_command: ['run', ''],
  starting_server: ['run', 'run machine'],

  installing: ['setup', 'run machine'],
  updating_software: ['setup', 'run machine'],
  setting_up: ['setup', 'run machine write'],
  changing_settings: ['setup', 'write machine'],
  making_backup: ['setup', 'run machine'],
  cleaning_up: ['setup', 'run write'],
  setting_schedule: ['setup', 'machine run write'],
  checking_computer: ['setup', 'run machine logs'],

  searching_web: ['search', 'web browser'],
  reading_web_page: ['search', 'web browser'],
  gathering_facts: ['search', 'web browser read'],
  checking_facts: ['search', 'web browser'],
  comparing_prices: ['search', 'web browser'],
  finding_sources: ['search', 'web browser'],
  finding_places: ['search', 'web browser'],

  reading_data: ['data', 'read run'],
  sorting_data: ['data', 'run write'],
  working_out_numbers: ['data', 'run write'],
  drawing_chart: ['data', 'run write image'],
  filling_table: ['data', 'write run'],
  working_on_database: ['data', 'run write'],
  collecting_data: ['data', 'web browser run'],

  moving_files: ['files', 'run'],
  downloading: ['files', 'run web'],
  packing_files: ['files', 'run'],
  removing_files: ['files', 'run write'],
  converting_files: ['files', 'run write'],

  updating_todo: ['team', ''],
  asking_helper: ['team', ''],
  waiting_helper: ['team', ''],
  waiting_you: ['team', ''],
  sending_message: ['team', ''],
  looking_at_notes: ['team', ''],
  saving_notes: ['team', ''],
  working_on_screen: ['team', 'screen'],
  last_touches: ['team', 'write'],
} as const satisfies Record<string, Row>;

export type ActivityId = keyof typeof ROWS;
/** Every activity, in the list's order. */
export const activityIds = (): readonly ActivityId[] => Object.keys(ROWS) as ActivityId[];

export const isActivity = (id: unknown): id is ActivityId => typeof id === 'string' && Object.hasOwn(ROWS, id);
export const groupOf = (id: ActivityId): Group => ROWS[id][0];

/** Whether the model may choose this activity after these kinds of tool. A tool the Hub does not know (`other`) proves nothing
 *  either way, so with one of those every askable activity stands. */
export function askable(id: ActivityId, families: readonly Family[]): boolean {
  const need: string = ROWS[id][1];
  return need !== '' && (families.includes('other') || need.split(' ').some((f) => (families as readonly string[]).includes(f)));
}
