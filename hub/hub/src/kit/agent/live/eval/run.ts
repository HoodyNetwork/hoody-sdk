// Asks a real agent's decision model about the 100 situations and says how often the phrase was right. Run by hand, never by a test
// and never by the Hub. From the repository's root:
//
//   bun hub/src/kit/agent/live/eval/run.ts --dry          no network: how big the requests are, and what the free rules say
//   bun hub/src/kit/agent/live/eval/run.ts                asks all 100, one after the other (100 quick decisions of the allowance)
//   bun hub/src/kit/agent/live/eval/run.ts --time         the time question too (200)
//   bun hub/src/kit/agent/live/eval/run.ts --only fix     only the situations whose name begins so
//
// From the environment, and never printed: HUB_EVAL_AGENT, the agent's address up to and with /api/v1/agent, and HUB_EVAL_AUTH, the
// whole value of the Authorization header. It stops at the first refusal, so a limit is not run into again and again.
import type { Case, Verdict } from './cases';

declare const process: { env: Record<string, string | undefined>; argv: string[]; exitCode?: number };

// The constants a build writes into the Hub (hub/vite.config.mts); here nothing builds, so they stand before its code is loaded.
Object.assign(globalThis, { __HUB_FIXTURES__: false, __HUB_DESIGNER__: false, __HUB_READY_THEMES__: false });
const { DECIDE_MODEL, decisionOf } = await import('../../../../core/agent/decide');
const { groupOf, isActivity } = await import('../activities');
const { kindsOf, ruleOf } = await import('../rules');
const { MIN_CONFIDENCE, questionOf, readingOf, TIME_LEVELS } = await import('../wire');
const { cases: all, judged, knownOf } = await import('./cases');

// eslint-disable-next-line no-console -- a script run by hand: its output is its result
const say = (line: string): void => { console.log(line); };
const args = process.argv.slice(2);
const dry = args.includes('--dry');
const time = args.includes('--time');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] ?? '' : '';
const cases = all().filter((c) => c.id.startsWith(only));
const PAUSE_MS = 300;
const TIMEOUT_MS = 15_000;

const share = (n: number, of: number): string => `${n} of ${of} (${of ? Math.round((100 * n) / of) : 0}%)`;

function rules(): void {
  let sure = 0, fits = 0;
  for (const c of cases) {
    const tool = c.tools.at(-1)?.[0] ?? '';
    const r = ruleOf({ kinds: kindsOf(c.title), step: 'tool', tool, stepMs: c.step * 1000, files: knownOf(c).files, command: null, writes: c.tools.length });
    if (r.sure) sure++;
    if (r.id !== null && c.ok.includes(groupOf(r.id))) fits++;
  }
  say(`Free rules: sure in ${share(sure, cases.length)}, so the Hub would not ask there; their words fit in ${share(fits, cases.length)}.`);
}

function sizes(): void {
  const chars = cases.map((c) => JSON.stringify({ ...questionOf(knownOf(c), time), model: DECIDE_MODEL }).length).sort((a, b) => a - b);
  const sum = chars.reduce((a, b) => a + b, 0);
  say(`Requests: ${cases.length}, ${chars[0] ?? 0} to ${chars.at(-1) ?? 0} characters, ${Math.round(sum / Math.max(1, chars.length))} on average (about a quarter of that in tokens).`);
}

interface Row { c: Case; verdict: Verdict; choice: string; confidence: number; level: number | null }

async function ask(address: string, auth: string): Promise<void> {
  const rows: Row[] = [];
  let input = 0, output = 0, counted = 0, waited = 0;
  for (const c of cases) {
    const known = knownOf(c), body = questionOf(known, time);
    const began = performance.now();
    let res: Response;
    try {
      res = await fetch(`${address.replace(/\/+$/, '')}/jev/decide`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: auth }, body: JSON.stringify({ ...body, model: DECIDE_MODEL, timeout_ms: 10_000 }), signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      say(`${c.id}: no answer. Stopped.`);
      process.exitCode = 1;
      break;
    }
    if (!res.ok) {
      say(`${c.id}: refused with ${res.status}. Stopped.`);
      process.exitCode = 1;
      break;
    }
    const raw: unknown = await res.json().catch(() => null);
    waited += performance.now() - began;
    const reading = readingOf(raw, known, time), d = decisionOf(raw, body.questions), a = d?.answers.activity;
    if (!reading || !d || a?.type !== 'choice') {
      say(`${c.id}: an answer that does not read. Stopped.`);
      process.exitCode = 1;
      break;
    }
    if (d.tokens) { input += d.tokens.input; output += d.tokens.output; counted++; }
    rows.push({ c, verdict: judged(c, reading.activity), choice: a.choice, confidence: a.confidence, level: reading.time ? reading.time.indexOf(Math.max(...reading.time)) : null });
    await new Promise((r) => setTimeout(r, PAUSE_MS));
  }
  const of = (v: Verdict): number => rows.filter((r) => r.verdict === v).length;
  say(`Asked ${rows.length}. Right: ${share(of('right'), rows.length)}. No phrase where one fits: ${share(of('none'), rows.length)}. Wrong: ${share(of('wrong'), rows.length)}.`);
  if (rows.length > 0) say(`Tokens a question: ${counted ? `${Math.round(input / counted)} in, ${Math.round(output / counted)} out` : 'not said'}. Time: ${Math.round(waited / rows.length)} ms on average.`);
  for (const r of rows.filter((x) => x.verdict === 'wrong')) say(`  wrong  ${r.c.id}  "${r.c.title}"  ${r.choice}  ${r.confidence.toFixed(2)}  (fits: ${r.c.ok.join(', ') || 'none'})`);
  // For choosing MIN_CONFIDENCE again: how right the choices were at each height.
  for (const at of [0, 0.3, 0.45, 0.6, 0.75, 0.9]) {
    const named = rows.filter((r) => isActivity(r.choice) && r.confidence >= at);
    const good = named.filter((r) => isActivity(r.choice) && r.c.ok.includes(groupOf(r.choice)));
    say(`  confidence from ${at.toFixed(2)}${at === MIN_CONFIDENCE ? ' (now)' : ''}: ${named.length} phrases, right ${share(good.length, named.length)}`);
  }
  if (time) say(`Time levels chosen: ${TIME_LEVELS.map((l, i) => `${l.words} ${rows.filter((r) => r.level === i).length}`).join(', ')}.`);
}

rules();
sizes();
if (!dry) {
  const address = process.env.HUB_EVAL_AGENT, auth = process.env.HUB_EVAL_AUTH;
  if (!address || !auth) {
    say('Nothing asked: HUB_EVAL_AGENT and HUB_EVAL_AUTH are not both set. With --dry nothing is needed.');
    process.exitCode = 1;
  } else await ask(address, auth);
}
