// The one reader of the ready-made Bots' data (catalogue.gen.json, written by hub/scripts/ready-bots-gen.ts). Every field
// the Hub uses is checked here and comes out typed. An entry that can not be read is left out, never half shown. A field
// this reader does not know is passed over: the catalogue may grow.
import { fixtureModeActive } from '@core';
import raw from './catalogue.gen.json';
import { readySample } from './sampleSeam';

/** What a Bot is for, as a customer would sort it: the kinds the Hub has words for, in the order of the list. A Bot names its
 *  own in its entry of the catalogue. Any other id is shown as Other. */
export const KINDS = ['websites_and_projects', 'office_and_papers', 'everyday_life', 'keeping_watch'] as const;
export type Kind = (typeof KINDS)[number] | 'other';

/** Finer kinds that a kept link may name (`?kind=paperwork`), each with the kind that holds its Bots. */
export const LINKED_KINDS: Readonly<Record<string, Kind>> = {
  website: 'websites_and_projects', paperwork: 'office_and_papers', shop_and_bookings: 'office_and_papers', every_morning: 'everyday_life', team_and_club: 'everyday_life', keep_an_eye_on: 'keeping_watch', for_developers: 'keeping_watch',
};

/** The permissions the Hub has words for. Any other id is shown in the catalogue's own sentence. */
export const PERMISSIONS = [
  'reads_public_pages', 'reads_your_calendar_link', 'reads_this_computer', 'reads_a_folder_on_another_computer', 'reads_papers_you_give_it', 'own_folder', 'runs_on_a_timer',
  'reads_your_database', 'installs_reading_programs', 'reads_results_of_your_bots', 'asks_programs_for_their_version', 'runs_your_project', 'tries_your_website', 'puts_a_page_online', 'keeps_what_visitors_enter',
] as const;
export type KnownPermission = (typeof PERMISSIONS)[number];

export interface Question {
  readonly id: string;
  readonly text: string;
  readonly type: 'text' | 'url';
  readonly required: boolean;
}
export interface Measured {
  /** The day it was measured, YYYY-MM-DD. */
  readonly date: string;
  /** What a normal day costs; null: the Bot was tested, a day's cost was not measured. */
  readonly costClass: string | null;
  readonly passed: boolean;
}
export interface ReadyBot {
  /** publisher/slug: what the address, New Bot's call and the text files name it by. */
  readonly id: string;
  readonly publisher: string;
  readonly slug: string;
  readonly version: string;
  readonly author: { readonly name: string; readonly kind: string };
  readonly title: string;
  readonly line: string;
  readonly kind: Kind;
  readonly tags: readonly string[];
  readonly askedAs: readonly string[];
  readonly ask: readonly Question[];
  readonly computers: number;
  readonly programs: readonly string[];
  readonly signIns: readonly string[];
  /** `known` is the id the Hub translates; without it `sentence`, the catalogue's own words, is shown. */
  readonly permissions: readonly { readonly id: string; readonly known: KnownPermission | null; readonly sentence: string }[];
  readonly timers: readonly { readonly name: string; readonly everyMinutes: number }[];
  readonly messagesPerDay: number;
  /** When its AI runs although there is nothing to tell. `other`: a value this Hub has no words for. */
  readonly aiWhenQuiet: 'none' | 'once_a_day' | 'once_a_week' | 'other';
  readonly asksBefore: readonly string[];
  readonly toldNotTo: readonly string[];
  readonly anyFileType: boolean;
  readonly autoApprove: boolean;
  /** The model its maker proposes, by its bare name ("claude-haiku-5-5"). */
  readonly model: string;
  readonly measured: Measured | null;
  readonly example: string;
  readonly role: string;
}

/** What makes an entry unreadable. Caught in parseCatalogue: that entry is left out. */
class Unreadable extends Error {}

type Fields = Readonly<Record<string, unknown>>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const fields = (v: unknown): Fields => {
  if (!isFields(v)) throw new Unreadable('not an object');
  return v;
};
const text = (v: unknown): string => {
  if (typeof v !== 'string' || v.trim() === '') throw new Unreadable('not a text');
  return v;
};
const flag = (v: unknown): boolean => {
  if (typeof v !== 'boolean') throw new Unreadable('not yes or no');
  return v;
};
const count = (v: unknown): number => {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1) throw new Unreadable('not a count');
  return v;
};
const list = <T>(v: unknown, read: (item: unknown) => T): T[] => {
  if (!Array.isArray(v)) throw new Unreadable('not a list');
  return v.map(read);
};

function question(v: unknown): Question {
  const q = fields(v);
  const type = q.type;
  if (type !== 'text' && type !== 'url') throw new Unreadable('a question of an unknown type');
  return { id: text(q.id), text: text(q.text), type, required: flag(q.required) };
}

/** null and a form that nobody has filled in yet (every value null) both mean: not measured. A result names the version it
 *  was measured with; one of another version, or of none, says nothing about this Bot: not measured either. */
function measuredOf(v: unknown, version: string): Measured | null {
  if (v === null) return null;
  const m = fields(v);
  if (Object.values(m).every((x) => x === null)) return null;
  const date = text(m.date);
  if (!/^\d{4}-\d{2}-\d{2}/.test(date) || Number.isNaN(Date.parse(date.slice(0, 10)))) throw new Unreadable('not a date');
  const result = { date: date.slice(0, 10), costClass: m.cost_class === null ? null : text(m.cost_class), passed: flag(m.passed) };
  return m.version === version ? result : null;
}

/** The catalogue's words for when the AI runs although nothing is new. */
const QUIET: Readonly<Record<string, ReadyBot['aiWhenQuiet']>> = {
  none: 'none', never: 'none', 'once a day': 'once_a_day', 'once a week': 'once_a_week', 'once a week, to write the draft': 'once_a_week',
};

const PLAIN =/^[a-z0-9][a-z0-9-]*$/;

function entry(v: unknown, sentences: Fields): ReadyBot {
  const e = fields(v);
  const id = text(e.id);
  const [publisher = '', slug = '', ...rest] = id.split('/');
  if (!PLAIN.test(publisher) || !PLAIN.test(slug) || rest.length > 0) throw new Unreadable('not publisher/slug');
  const author = fields(e.author);
  const needs = fields(e.needs);
  const kind = text(e.kind);
  const quiet = text(e.ai_when_quiet);
  const ask = list(e.ask, question);
  if (new Set(ask.map((q) => q.id)).size !== ask.length) throw new Unreadable('a question twice');
  return {
    id, publisher, slug,
    version: text(e.version),
    author: { name: text(author.name), kind: text(author.kind) },
    title: text(e.title),
    line: text(e.line),
    kind: KINDS.find((k) => k === kind) ?? 'other',
    tags: list(e.tags, text),
    askedAs: list(e.also_asked_as, text),
    ask,
    computers: count(needs.computers),
    programs: list(needs.programs, text),
    signIns: list(needs.sign_ins, text),
    permissions: list(e.permissions, (p) => {
      const pid = text(p);
      // An id without a sentence says nothing a person could decide on: the entry is not shown at all.
      const sentence = text(Object.hasOwn(sentences, pid) ? sentences[pid] : undefined);
      return { id: pid, known: PERMISSIONS.find((k) => k === pid) ?? null, sentence };
    }),
    timers: list(e.timers, (x) => {
      const timer = fields(x);
      return { name: text(timer.name), everyMinutes: count(timer.every_minutes) };
    }),
    messagesPerDay: count(fields(e.limits).messages_per_day),
    aiWhenQuiet: Object.hasOwn(QUIET, quiet) ? QUIET[quiet]! : 'other',
    asksBefore: list(e.asks_before, text),
    toldNotTo: list(e.told_not_to, text),
    anyFileType: flag(e.any_file_type),
    autoApprove: flag(e.auto_approve),
    model: text(fields(e.model).proposed),
    measured: measuredOf(e.measured, text(e.version)),
    example: text(e.example),
    role: text(e.role),
  };
}

/** The entries of a catalogue that can be read, in its order. A catalogue of another schema gives none. */
export function parseCatalogue(source: unknown): readonly ReadyBot[] {
  if (!isFields(source) || source.schema !== 1 || !Array.isArray(source.templates)) return [];
  const sentences = isFields(source.permissions) ? source.permissions : {};
  const out: ReadyBot[] = [];
  for (const one of source.templates as unknown[]) {
    try {
      const bot = entry(one, sentences);
      if (!out.some((b) => b.id === bot.id)) out.push(bot);
    } catch (e) {
      if (!(e instanceof Unreadable)) throw e;
    }
  }
  return out;
}

/** The one rule for what the Hub shows. Hoody's own Bots only; live only those that were measured and passed; in sample
 *  data also those nobody measured yet, with the tag "Not tested yet". */
export const isShown = (bot: ReadyBot, sample: boolean): boolean => bot.author.kind === 'hoody' && (bot.measured === null ? sample : bot.measured.passed);

/** Hoody's own Bots in this Hub, also those not shown: a new version nobody measured yet is still the Bot people have. */
export const HOODYS: readonly ReadyBot[] = parseCatalogue(raw as unknown).filter((b) => b.author.kind === 'hoody');
const LIVE = HOODYS.filter((b) => isShown(b, false));

/** The ready-made Bots a person can pick here and now (the same array while that does not change). Empty: nothing leads
 *  to the list. Sample data has a catalogue of its own (samplePlay.ts). */
export const shownBots = (): readonly ReadyBot[] => (fixtureModeActive() ? readySample().bots() : LIVE);
