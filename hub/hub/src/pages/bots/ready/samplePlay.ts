// Sample data only: the Bots of sample/catalogue.json (seven, none measured) with short texts, and what Add can answer,
// one outcome per fixture state (PLAYS). The Bots page's fixtures.ts installs it through sampleSeam.ts. As the real
// helper, the same Bot id asked again goes on and finishes.
import { botKey } from '../logic';
import { inTheirLanguage } from './add.logic';
import { HOODYS, isShown, parseCatalogue, type ReadyBot } from './catalogue';
import type { AddInput, AddResult, AddStep, AddStepNews, CreateBotFromTemplate } from './create';
import raw from './sample/catalogue.json';
import { sampleHears, sampleMakes, type ReadySample } from './sampleSeam';

const ALL = parseCatalogue(raw as unknown);
// The sample's own versions are measured by nobody; a Bot people really have says here what its real one says, "Not tested yet" only where that is so.
const SAMPLE = ALL.filter((b) => isShown(b, true)).map((b): ReadyBot => ({ ...b, measured: b.measured ?? HOODYS.find((h) => h.id === b.id)?.measured ?? null }));
const AS_ON_LIVE = ALL.filter((b) => isShown(b, false));

/** What a file of made/ holds for one of them: the same fields as the real one, with a few words in each. */
function made(name: string): Promise<unknown> {
  if (name === 'shared') return Promise.resolve({ 'net.ts': "import { connect } from 'node:net';\n" });
  const bot: ReadyBot | undefined = ALL.find((b) => b.slug === name) ?? HOODYS.find((b) => b.slug === name);
  if (!bot) return Promise.reject(new Error(`made/${name}.json is not there.`));
  return Promise.resolve({
    template: bot.id, version: bot.version, name: bot.title, role: bot.role,
    // Real instructions fill pages; these have a few paragraphs, so that a frame shows a text and not one line.
    instructions: [`You are ${bot.title}. ${bot.line} Your folder is {{folder}}.`, 'Read PLAYBOOK.md before you start. Look first, compare with what you wrote last time, then write.', 'Say what is new in one short message. When nothing is new, say nothing.'].join('\n\n'),
    guardrails: bot.toldNotTo.map((x) => `- ${x}`).join('\n'),
    guardrail_check: 'lenient', auto_approve: bot.autoApprove, any_file_type: bot.anyFileType,
    first_message: name === 'site-guard' ? 'Please watch my website {{address}}.' : 'Please start.',
    ask: bot.ask, programs: [],
    files: { 'PLAYBOOK.md': `# ${bot.title}\n\nLook, compare, then write.\n`, 'watch.ts': "import { readFileSync } from 'node:fs';\n", 'net.ts': { shared: 'net.ts' } },
  });
}

const STEPS: readonly AddStep[] = ['look', 'files', 'bot', 'check', 'first_message'];
type Unfinished = Extract<AddResult, { state: 'unfinished' }>;
/** How a play ends, and at which step. 'never': it stays at that step until the drawer closes. `told`: how a step ended
 *  that did not end well; every other one is done. `still`: Go on ends the same way (else it goes on and finishes). */
type Play = { at: AddStep; end: 'never' | ((input: AddInput) => AddResult); told?: Partial<Record<AddStep, Omit<AddStepNews, 'step'>>>; still?: true };

const key = (input: AddInput): string => botKey(input.computerId, 'global', input.botId);
const done = (input: AddInput, programsMissing: readonly string[] = []): AddResult => ({ state: 'ready', botKey: key(input), programsMissing });
const stopped = (over: Partial<Unfinished>): Unfinished => ({ state: 'unfinished', botKey: null, checked: true, missing: [], programsMissing: [], firstMessage: { text: '', state: 'not_sent' }, ...over });
/** The first message as the helper would write it, so that Copy in the sample has the real thing to give. */
const message = (input: AddInput): string => inTheirLanguage(`Please watch my website ${input.answers.address ?? ''}.`);

const NO_ANSWER = { state: 'unknown' } as const;
const refused = (code: string) => ({ state: 'refused', code }) as const;

const maybeSent: Play = { at: 'first_message', told: { first_message: NO_ANSWER }, end: (i) => stopped({ botKey: key(i), missing: ['first message'], firstMessage: { text: message(i), state: 'unknown' } }) };

export const PLAYS: Readonly<Record<string, Play>> = {
  readyWorking: { at: 'bot', end: 'never' },
  // No answer came when the Bot was made: it is being read back.
  readyUnsure: { at: 'check', end: 'never', told: { bot: NO_ANSWER } },
  readyRefused: { at: 'look', told: { look: refused('ANSWER_INVALID') }, end: (i) => ({ state: 'refused', code: 'ANSWER_INVALID', field: Object.keys(i.answers)[0] ?? '' }) },
  readyFolder: { at: 'look', told: { look: refused('FOLDER_IN_USE') }, end: () => ({ state: 'refused', code: 'FOLDER_IN_USE' }) },
  // It shows only when the Bot is made; the Bot and its files were taken back.
  readyAgentOld: { at: 'bot', told: { bot: refused('AGENT_TOO_OLD') }, end: () => ({ state: 'refused', code: 'AGENT_TOO_OLD' }) },
  readyNoBot: { at: 'check', told: { bot: refused('bad_gateway') }, end: () => stopped({ missing: ['bot', 'first message'], status: 502, code: 'bad_gateway' }) },
  readyHalf: { at: 'check', told: { files: NO_ANSWER }, end: (i) => stopped({ botKey: key(i), missing: ['file watch.ts', 'any file type', 'first message'], firstMessage: { text: message(i), state: 'not_sent' } }) },
  // The computer went silent while the Bot was made: nothing could be read back, so what is missing is only a guess.
  readyUnchecked: { at: 'check', told: { bot: NO_ANSWER, check: NO_ANSWER }, end: (i) => stopped({ checked: false, missing: ['bot', 'any file type', 'first message'], firstMessage: { text: message(i), state: 'not_sent' } }) },
  readyNotSent: { at: 'first_message', told: { first_message: refused('bad_gateway') }, end: (i) => stopped({ botKey: key(i), missing: ['first message'], firstMessage: { text: message(i), state: 'not_sent' } }) },
  readyMaybeSent: maybeSent,
  // A day later: Go on does not send it any more and answers the same.
  readyMaybeStill: { ...maybeSent, still: true },
  // The agent answers, but a Bot of this name is hidden there. Nothing was touched.
  readyResting: { at: 'look', told: { look: refused('BOT_RESTING') }, end: () => ({ state: 'refused', code: 'BOT_RESTING' }) },
  readyNoProgram: { at: 'first_message', end: (i) => done(i, ['pdftotext']) },
};

const pause = (ms: number, signal: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('aborted'));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => { clearTimeout(timer); reject(new Error('aborted')); }, { once: true });
  });

/** `state`: the fixture state shown now (one object per state set, so what an earlier one began is forgotten with it). */
export function samplePlay(state: () => { state: string | null; latency: string }): ReadySample {
  const begun = new WeakMap<object, Set<string>>();
  const create: CreateBotFromTemplate = async (input, onStep, signal) => {
    const now = state();
    const ids = begun.get(now) ?? new Set<string>();
    begun.set(now, ids);
    const id = key(input);
    const named = PLAYS[now.state ?? ''];
    const play = ids.has(id) && !named?.still ? undefined : named;
    for (const step of STEPS) {
      onStep({ step, state: 'begun' });
      await pause(now.latency === 'instant' ? 0 : 500, signal);
      if (play?.at === step && play.end === 'never') return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted')), { once: true }));
      onStep({ step, ...(play?.told?.[step] ?? { state: 'done' }) });
      if (play?.at !== step || play.end === 'never') continue;
      const result = play.end(input);
      if (result.state === 'unfinished') ids.add(id);
      return result;
    }
    const of = ALL.find((b) => b.id === input.template) ?? HOODYS.find((b) => b.id === input.template);
    const bot = sampleMakes({ id: input.botId, name: input.name, computerId: input.computerId, model: input.model, effort: input.effort ?? '', instructions: of ? `You are ${of.title}. ${of.line}` : '', yolo: of?.autoApprove === true, withLink: false });
    if (!bot) return done(input);
    // As the real helper: the first message is said for the person, and the Bot starts on it.
    sampleHears(bot.botKey, input.template.endsWith('/site-guard') ? message(input) : inTheirLanguage('Please start.'));
    return { state: 'ready', botKey: bot.botKey, programsMissing: [] };
  };
  return { bots: () => (state().state === 'readyNothing' ? AS_ON_LIVE : SAMPLE), made, create, agent: () => (state().state === 'readySignedOut' ? 'signedOut' : 'ready') };
}
