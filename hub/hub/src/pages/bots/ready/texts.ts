// The long texts of the ready-made Bots: what each one is made with and the text of its files, as hub/scripts/
// ready-bots-gen.ts copied them into made/ (one file per Bot, and shared.json with the texts several Bots have in common).
// They are big, so they load only when somebody asks for them (Details opened). Checked here as catalogue.ts checks the
// list.
import { fixtureModeActive } from '@core';
import { readySample } from './sampleSeam';
import type { BotTemplate, BotTemplateQuestion } from './templates.helper';

export interface BotTexts {
  readonly instructions: string;
  readonly limits: string;
  readonly firstMessage: string;
  /** Every file that lands in its folder, by name, in the order of its own file. */
  readonly files: readonly { readonly name: string; readonly text: string }[];
}

type Fields = Readonly<Record<string, unknown>>;
const isFields = (v: unknown): v is Fields => typeof v === 'object' && v !== null && !Array.isArray(v);
const has = (from: unknown, key: string): unknown => (isFields(from) && Object.hasOwn(from, key) ? from[key] : undefined);

/** The texts of one Bot, or null when one of them can not be read: never a part of them as if it were all. */
export function parseTexts(made: unknown, shared: unknown, id: string): BotTexts | null {
  const own = has(made, 'files');
  const [instructions, limits, firstMessage] = ['instructions', 'guardrails', 'first_message'].map((k) => has(made, k));
  if (has(made, 'template') !== id || typeof instructions !== 'string' || typeof limits !== 'string' || typeof firstMessage !== 'string' || !isFields(own)) return null;
  const files: { name: string; text: string }[] = [];
  for (const [name, given] of Object.entries(own)) {
    const other = has(given, 'shared');
    const text = typeof other === 'string' ? has(shared, other) : given;
    if (typeof text !== 'string') return null;
    files.push({ name, text });
  }
  return { instructions, limits, firstMessage, files };
}

const MADE = import.meta.glob<unknown>('./made/*.json', { import: 'default' });
const load = (name: string): Promise<unknown> => MADE[`./made/${name}.json`]?.() ?? Promise.reject(new Error(`made/${name}.json is not there.`));

/** Loads one Bot's texts. Rejects when a file does not load or the texts can not be read. Sample data has texts of its
 *  own, as it has a catalogue of its own. */
export async function loadTexts(bot: { readonly id: string; readonly slug: string }): Promise<BotTexts> {
  const from = fixtureModeActive() ? readySample().made : load;
  const [made, shared] = await Promise.all([from(bot.slug), from('shared')]);
  const read = parseTexts(made, shared, bot.id);
  if (!read) throw new Error(`The texts of ${bot.id} can not be read.`);
  return read;
}

/** The whole of what one Bot is made with, or null when a part of it is not there. */
export function parseTemplate(made: unknown, shared: unknown, id: string): BotTemplate | null {
  const texts = parseTexts(made, shared, id);
  if (!texts || !isFields(made)) return null;
  const { version, name, role, guardrail_check, auto_approve, any_file_type, ask, programs } = made;
  const check = guardrail_check === 'strict' || guardrail_check === 'lenient' || guardrail_check === 'off' ? guardrail_check : null;
  if (typeof version !== 'string' || typeof name !== 'string' || typeof role !== 'string' || check === null) return null;
  if (typeof auto_approve !== 'boolean' || typeof any_file_type !== 'boolean' || !Array.isArray(ask) || !Array.isArray(programs)) return null;
  const questions: BotTemplateQuestion[] = [];
  for (const q of ask as unknown[]) {
    if (!isFields(q) || typeof q.id !== 'string' || typeof q.text !== 'string' || (q.type !== 'url' && q.type !== 'text') || typeof q.required !== 'boolean') return null;
    questions.push({ id: q.id, text: q.text, type: q.type, required: q.required });
  }
  if (!(programs as unknown[]).every((p): p is string => typeof p === 'string')) return null;
  return {
    template: id, version, name, role, instructions: texts.instructions, guardrails: texts.limits, guardrail_check: check, auto_approve, any_file_type,
    first_message: texts.firstMessage, ask: questions, programs: programs as string[], files: Object.fromEntries(texts.files.map((f) => [f.name, f.text])),
  };
}

/** Loads what Add makes a Bot with. `id` is publisher/slug. Rejects when a part of it can not be read. */
export async function loadTemplate(id: string): Promise<BotTemplate> {
  const [made, shared] = await Promise.all([load(id.slice(id.indexOf('/') + 1)), load('shared')]);
  const read = parseTemplate(made, shared, id);
  if (!read) throw new Error(`What ${id} is made with can not be read.`);
  return read;
}

/** A text as the person will meet it: the Bot's own folder and the answers in place of their marks. `answer` gives the
 *  words for a question's id; undefined leaves the mark as it stands. */
export const filled = (text: string, folder: string, answer: (id: string) => string | undefined): string =>
  text.replace(/\{\{([\w-]+)\}\}/g, (mark, id: string) => (id === 'folder' ? folder : (answer(id) ?? mark)));
