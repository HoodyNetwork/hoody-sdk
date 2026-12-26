// The rules of the Add drawer, apart from its screen: the web address a person means, a free name, the proposed model on
// one computer, and what an Add that broke off still lacks.
import { plan, providers } from '@core';
import { hubLanguage } from '@kit';
import { botIdFromName } from '../logic';
import type { AddResult, AddStep, AddStepNews } from './create';

/** "Please write to me in ...", said in that very language, for each of the Hub's languages but English. Not a text of the
 *  page: it goes to the Bot, and no other language may stand in for a missing one (live.test.ts asks for every one). */
const WRITE_TO_ME: Readonly<Record<string, string>> = {
  ar: 'من فضلك اكتب لي بالعربية.',
  de: 'Bitte schreib mir auf Deutsch.',
  es: 'Por favor, escríbeme en español.',
  fr: 'Merci de m’écrire en français.',
  id: 'Tolong balas saya dalam bahasa Indonesia.',
  it: 'Per favore, scrivimi in italiano.',
  ja: '日本語で書いてください。',
  ko: '한국어로 써 주세요.',
  'pt-BR': 'Por favor, escreva para mim em português do Brasil.',
  tr: 'Lütfen bana Türkçe yaz.',
  'zh-Hans': '请用简体中文回复我。',
};

/** The first message of any ready-made Bot, for the person who reads this Hub. It is an English sentence around their
 *  answers, and a Bot answers in the language of the sentences it reads: in every other language a last line asks for
 *  theirs, in theirs. It is a line of its own because an answer may stand at the very end, and nothing may be added to that. */
export function inTheirLanguage(message: string): string {
  const line = WRITE_TO_ME[hubLanguage()];
  return line === undefined ? message : `${message}\n${line}`;
}

/** An address or a folder without the invisible signs that only steer the writing direction. A page or a chat puts them
 *  around it and they are copied along: nobody sees them, and no program finds an address or a folder with them. */
export const withoutDirectionSigns = (typed: string): string => typed.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim();

/** The full web address a person means: as typed, with https:// put before one typed without it. null: not an address a
 *  Bot could open (no host with a dot, another protocol, a sign-in written into it). */
export function webUrl(typed: string): string | null {
  const text = withoutDirectionSigns(typed);
  if (text === '' || /\s/.test(text)) return null;
  const full = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(full);
    const named = /^[^.]+(\.[^.]+)+$/.test(url.hostname);
    return (url.protocol === 'https:' || url.protocol === 'http:') && named && url.username === '' && url.password === '' ? full : null;
  } catch {
    return null;
  }
}

/** `title`, or `title 2`, `title 3`... : the first one whose Bot id is not taken. */
export function freeName(title: string, takenIds: readonly string[]): string {
  let name = title;
  for (let n = 2; takenIds.includes(botIdFromName(name)); n += 1) name = `${title} ${n}`;
  return name;
}

/** The model the catalogue proposes, by its bare name, as the spec this computer can use now; null while it can not.
 *  The same model may be there through several providers: the first one that is ready is taken. */
export function proposedSpec(ev: providers.Evidence | null, proposed: string, plans = false): string | null {
  // The person's own Claude, signed in on this computer, has it too (`plans`: the agent there can run a Bot on it).
  const own = plan.planSpec('claude', proposed);
  if (plans && ev?.claude?.state === 'ok' && providers.readinessOf(ev, own) === 'ready') return own;
  if (!ev || ev.catalogue.state !== 'ok') return null;
  const cat = ev.catalogue.value.cat;
  const specs = new Set([...Object.keys(cat.readySpecs ?? {}), ...Object.keys(cat.bySpec)]);
  return [...specs].find((spec) => (spec === proposed || spec.endsWith(`/${proposed}`)) && providers.readinessOf(ev, spec) === 'ready') ?? null;
}

/** The proposed model as people know it ("claude-haiku-5-5" is Claude Haiku 5.5). Any other name stays as it is. */
export function proposedName(proposed: string): string {
  const [, family = '', big = '', small] = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{6,})?$/.exec(proposed) ?? [];
  return family === '' ? proposed : `Claude ${family.charAt(0).toUpperCase()}${family.slice(1)} ${big}${small ? `.${small}` : ''}`;
}

type Unfinished = Extract<AddResult, { state: 'unfinished' }>;

/** What a person can do about an Add that broke off. unchecked: nothing could be read back, so what it calls missing may
 *  be there, and nothing is said about it. messageUnknown: all is there, but nobody knows whether the first message
 *  arrived. One that was not sent is missing like anything else: Go on sends it, and the Bot gets it only once. */
export type Stop = 'unchecked' | 'noFiles' | 'noBot' | 'withBot' | 'messageUnknown';

export function stopOf(r: Unfinished): Stop {
  if (!r.checked) return 'unchecked';
  if (r.botKey === null) return r.missing.some((m) => m.startsWith('file ')) ? 'noFiles' : 'noBot';
  if (r.missing.some((m) => m !== 'first message')) return 'withBot';
  return r.firstMessage.state === 'unknown' ? 'messageUnknown' : 'withBot';
}

export const STEPS: readonly AddStep[] = ['look', 'files', 'bot', 'check', 'first_message'];
/** What was told of each step last, in this call. A step that was not reached has nothing. */
export type Told = Readonly<Partial<Record<AddStep, AddStepNews>>>;
/** How a step stands. unsure: no answer came to it, and nobody knows yet. stopped: it did not happen. */
export type StepLook = 'done' | 'running' | 'unsure' | 'stopped' | 'later';

/** How each step stands: while the call runs (no `end`), or after it broke off. Each step stands by what was told of it
 *  by name, never by what was told of another: the steps come in more than one order (in a folder that was used before:
 *  look, bot, files, check). An unknown step is no error: `check` reads back what is there, so once that was read the
 *  result says how the step ended. */
export function stepLooks(told: Told, end?: Unfinished | 'lost'): Readonly<Record<AddStep, StepLook>> {
  const settled = (step: AddStep): StepLook => {
    if (end === undefined || end === 'lost' || !end.checked) return 'unsure';
    if (step === 'files') return end.missing.some((m) => m.startsWith('file ')) ? 'stopped' : 'done';
    if (step === 'bot') return end.botKey === null ? 'stopped' : 'done';
    if (step === 'first_message' && end.firstMessage.state !== 'unknown') return end.firstMessage.state === 'sent' ? 'done' : 'stopped';
    return 'unsure';
  };
  const look = (step: AddStep): StepLook => {
    const state = told[step]?.state;
    if (state === undefined) return 'later';
    if (state === 'done') return 'done';
    if (state === 'refused') return 'stopped';
    if (state === 'unknown') return settled(step);
    return end === undefined ? 'running' : end === 'lost' ? 'unsure' : 'stopped';
  };
  const looks: Record<AddStep, StepLook> = { look: look('look'), files: look('files'), bot: look('bot'), check: look('check'), first_message: look('first_message') };
  // Before anything is told, the look is what is under way: every call begins with it. After that nothing is guessed.
  if (end === undefined && Object.keys(told).length === 0) looks.look = 'running';
  return looks;
}
