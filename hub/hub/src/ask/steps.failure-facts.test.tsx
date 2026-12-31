// A failed step says why (the first visible line the tool answered, credentials masked), a step
// held hooks blocked says so, a step whose result never came back says it may have run (never "failed"), and a
// conversation that got too long for the model says so and offers a new conversation instead of a Retry that runs
// out of room again, live and when reopened. Daemon facts: tool_result is_error/output/error_code (a held
// hook's "hook_held" + its deny text, the delegated "outcome_unknown", the ended
// and the unanswered tool result texts: history blocks may carry the text without
// the code), turn error code context_overflow, close marker "[response failed: <code>]" (the turn close:
// the marker alone, or after the partial reply and a blank line).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import sv from '@kit/agent/SessionView.strings.en.json';
import { StepTrail } from '@kit/agent/StepTrail';
import { Column } from './Column';
import { trailSteps } from './columnText';
import * as C from './conv';
import type { AskEngine, CardView, Snapshot } from './engine';
import * as L from './logic';
import { previewOf, savedOf, transcript } from './saved';
import { blocksOf } from './source';
import strings from './strings.en.json';

// Builds a fake credential from parts, so no source line holds a whole key-shaped string.
const fake = (...p: string[]) => p.join('');

let SEQ = 0;
const env = (type: string, data: any) => ({ seq: ++SEQ, incarnation: 'i1', turn_id: 'T1', event: { type, data } });
const frame = (e: any, now?: number): L.Action => ({ type: 'frame', name: e.event.type.slice(6), data: e, now });
function started(): C.Conv {
  let c = C.addUser(C.emptyConv('s1'), { id: '1', text: 'Fix the build', at: 0, key: 'k1', via: 'create', state: 'sending', turnId: null, commandId: null, reason: '' });
  c = C.addTurn(c, { turnId: 'T1', user: '1', now: 1000 });
  return C.patchUser(c, '1', { state: 'sent', turnId: 'T1' });
}
const ended = (c: C.Conv, state: string, code = '') => C.onTurn(c, { type: 'receipt', body: { turn_id: 'T1', state, ...(code ? { error_code: code } : {}) } }, 5000);
function withStep(result: Record<string, unknown>): C.Conv {
  let c = started();
  c = C.onTurn(c, frame(env('event.tool_call', { tool_id: 'a', name: 'bash', summary: '$ make' }), 2000));
  return C.onTurn(c, frame(env('event.tool_result', { tool_id: 'a', ...result }), 3000));
}
const fakeEng = () => ({ send: vi.fn(), newConversation: vi.fn(), newWaits: () => false, decide: vi.fn(), answer: vi.fn(), checkDecision: vi.fn() }) as unknown as AskEngine & { send: any; newConversation: any };
function draw(conv: C.Conv, eng = fakeEng()) {
  const snap = { phase: 'ready', conv, status: null, dormant: false, gates: [] } as unknown as Snapshot;
  const r = render(<Column eng={eng} snap={snap} typing empty={null} />);
  // The step trail's button: collapsed, and its name ends with an outcome word (its mark) or the count of failed steps.
  const words = [...['ask.mark.running', 'ask.mark.ok', 'ask.mark.unknown'].map((k) => strings[k as keyof typeof strings]), sv['sv.trail.failed'].slice(-7)];
  const show = screen.queryAllByRole('button', { expanded: false }).find((b) => words.some((w) => (b.textContent ?? '').endsWith(w)));
  if (show) fireEvent.click(show);
  return { eng, ...r };
}
const trailOf = (c: C.Conv) => C.blocks(c, 9000).find((b) => b.k === 'trail') as any;
const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const why = (output: string) => L.resultOf({ is_error: true, output }).why;
// The daemon's own texts (copied from the files named above).
const ENDED = '[no result: the turn ended before this tool finished; it may have run — check before repeating]';
const RESTARTED = '[no result: the agent restarted before this tool finished; it may have run — check before repeating]';
const DELEGATED = 'The turn ended before this call reported its result. It may have run and changed something: check before running it again.';
const HELD = [
  "Blocked: a hook in this computer's settings is waiting for the person to trust it. Don't retry this tool or try another route to the same effect; tell the person to review and trust the hook (Hub Agent panel card, the Hooks tab, or /hooks).",
  "Blocked: the trust record cannot be read, so the hooks that cover this tool stay blocked. Sign in again. Don't retry this tool or try another route to the same effect; tell the person.",
  "Blocked: the hooks that cover this tool are held (isolation unavailable) and cannot run until that is fixed. Don't retry this tool or try another route to the same effect; tell the person.",
];

describe('a tool result\'s failure facts', () => {
  it('a key whose tail is a token of another family (-ak-) is hidden whole in the reason, its start with it', () => {
    expect(why(fake('bad key sk-12345678-ak-', 'Ab12Cd34Ef56Gh78Ij90'))).toBe('bad key [hidden]');
  });
  it('ok unless is_error is true', () => {
    expect(L.resultOf({})).toEqual({ ok: true });
    expect(L.resultOf({ is_error: false, error_code: 'hook_held', output: 'x' })).toEqual({ ok: true });
    expect(L.resultOf({ is_error: 'true' })).toEqual({ ok: true });
  });
  it('the reason is the first visible line: controls removed first, trimmed and bounded', () => {
    expect(why('\n   \n  make: *** No rule to make target  \nsecond line')).toBe('make: *** No rule to make target');
    expect(why('\u001b[31m\u001b[0m\nPermission denied')).toBe('Permission denied');
    expect(why('\u001b]8;;' + 'x'.repeat(1000) + '\u0007\nlater')).toBe('later');
    // An escape longer than the whole visible budget still never hides the reason after it.
    expect(why('\u001b]8;;' + 'x'.repeat(4100) + '\u0007\nPermission denied')).toBe('Permission denied');
    // An OSC that never ends takes nothing after its own line.
    expect(why('\u001b] title\nPermission denied')).toBe('Permission denied');
    expect(why('word '.repeat(200))).toHaveLength(300);
    expect(L.resultOf({ is_error: true })).toEqual({ ok: false });
    expect(L.resultOf({ is_error: true, output: { text: 'no' } })).toEqual({ ok: false });
    expect(L.resultOf({ is_error: true, output: '  \n ' })).toEqual({ ok: false });
  });
  it('credentials in the reason are masked', () => {
    const cases: Array<[string, string]> = [
      ['curl: Authorization: Bearer abcdef1234567890 refused', 'abcdef1234567890'],
      ['login failed password=hunter22 for ada', 'hunter22'],
      ['token: "s3cr3tvalue" rejected', 's3cr3tvalue'],
      [fake('fetch https://ada:', 'pa55word@example.org/x failed'), 'pa55word'],
      ['bad key hdy_0123456789abcdef01234567_0123456789abcdef0123456789abcdef0123456789abcdef', 'hdy_0123'],
      [fake('OPENAI sk-', 'proj-abcdefghijklmnopqrstuv invalid'), 'sk-proj-abcdefghij'],
      ['jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U expired', 'eyJhbGci'],
      ['config: password = "correct horse battery staple" rejected', 'battery staple'],
      ["mysql --password 'two words' -u ada denied", 'two words'],
      ['tool --token=abc123secret failed', 'abc123secret'],
      ['curl: Cookie: session=abcdef123456; theme=dark refused', 'abcdef123456'],
      ['redirect set sessionid=zzzz9999yyyy loop', 'zzzz9999yyyy'],
      ['request Cookie: prefs=1; remember_me=qwerty123456 rejected', 'qwerty123456'],
      ['config {"password": "correct horse battery staple"} rejected', 'battery staple'],
      ['config password="open quote never closed and more words', 'more words'],
      ['--password hunter2secret rejected', 'hunter2secret'],
      ['mysql --password "' + 'w '.repeat(250) + 'tailword" denied', 'tailword'],
      // Short enough that the cut to the reason's length cannot be what hides it.
      ['mysql --password "' + 'w '.repeat(100) + 'tailword" denied', 'tailword'],
      [fake('provider said api_key=AKIA', 'ABCDEFGHIJKLMNOP invalid'), fake('AKIA', 'ABCDEFGHIJKLMNOP')],
      ['config token=review-demo-token rejected', 'review-demo-token'],
      ['config secret=review-demo-secret rejected', 'review-demo-secret'],
      ['config pwd=review-demo-password rejected', 'review-demo-password'],
      ['curl --auth review-demo-password failed', 'review-demo-password'],
      ['server refused X-Hoody-Example: 1234 header', 'X-Hoody-Example'],
      ['server refused X-Hoody-Example: 1234 header', '1234'],
      ['digest 9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08 mismatch', '9f86d081884c7d65'],
    ];
    // A key the shared scrub knows (an access key, an sk- key, a JWT) is hidden before the reason's own masks run, so its
    // reason reads [hidden], pinned whole; every other credential reads •••. Keyed by the case's secret; the whole key,
    // not only its start, is absent.
    const scrubbed: Record<string, string> = { hdy_0123: 'bad key [hidden]', 'sk-proj-abcdefghij': 'OPENAI [hidden] invalid', eyJhbGci: 'jwt [hidden] expired' };
    for (const [line, secret] of cases) {
      const w = why(line) as string;
      expect(w, line).not.toContain(secret);
      const shown = scrubbed[secret];
      if (shown === undefined) {
        expect(w, line).toContain('•••');
        continue;
      }
      expect(w, line).toBe(shown);
      expect(w, line).not.toContain(line.split(' ').find((word) => word.startsWith(secret)));
    }
    expect(Object.keys(scrubbed).filter((secret) => !cases.some(([, s]) => s === secret))).toEqual([]);
    expect(why('container 64f0ada000000000000000a1 not running')).toBe('container 64f0… not running');
    expect(why('cc: error: foo.c: No such file or directory')).toBe('cc: error: foo.c: No such file or directory');
    expect(why('/home/ada/projects/dashboard/src/components/index.tsx: not found')).toBe('/home/ada/projects/dashboard/src/components/index.tsx: not found');
  });
  it('controls go first, then the masker, then the cuts: a credential is never shown in part', () => {
    const w = why('fetch https://ada:' + 'p'.repeat(4100) + '@example.test/ failed') as string;
    expect(w).not.toContain('ada:p');
    expect(w).toContain('•••');
    // A control inside the credential: removed from the whole window before the masker runs.
    for (const c of ['\u0000', '\u200b']) {
      const v = why('fetch https:' + c + '//ada:' + 'p'.repeat(4100) + '@example.test/ failed') as string;
      expect(v, JSON.stringify(c)).not.toContain('ada:p');
      expect(v).toContain('•••');
    }
    // Controls (or blank lines) ahead of a credential no longer push it past a cut taken before the masker: the old
    // 4000-character cut left 'https://ada:se' with no '@' to recognise it.
    for (const pad of ['\u0000'.repeat(3976), '\u200b'.repeat(3976), '  \n'.repeat(1325)]) {
      const v = why(pad + fake('fetch https://ada:', 'secretpass9@example.test/ failed')) as string;
      expect(v, JSON.stringify(pad.slice(0, 3))).toBe('fetch https://•••@example.test/ failed');
    }
    // Past the 64 KiB window: a first line the window cuts is not shown at all (its end was not read).
    expect(why('fetch https://ada:' + 'p'.repeat(70000) + '@example.test/ failed')).toBeUndefined();
    // A whole first line inside the window still shows, whatever follows it.
    expect(why('cc: error: foo.c: No such file\n' + 'x'.repeat(70000))).toBe('cc: error: foo.c: No such file');
  });
  it('hostile text does not stall the masker: only the shown line is masked, and it is bounded', () => {
    let t0 = performance.now();
    expect(why('Permission denied\n' + 'eyJ-'.repeat(16379))).toBe('Permission denied');
    expect(performance.now() - t0).toBeLessThan(1000);
    t0 = performance.now();
    // A first line longer than 8192 characters is not shown at all (never masked or shown in part).
    expect(why('eyJ-'.repeat(16384))).toBeUndefined();
    expect(why('fetch https://ada:' + 'p.'.repeat(4100) + '@example.test/ failed')).toBeUndefined();
    expect(performance.now() - t0).toBeLessThan(1000);
    // At the bound it is still masked and shown.
    expect(why('eyJ-'.repeat(2048))).toBe('•••'.slice(0, 300));
  });
  const maskSecretsTime = (s: string) => { const t0 = performance.now(); L.maskSecrets(s); return performance.now() - t0; };
  it('the linear JWT mask gives what the old JWT pattern gave (fuzz), and stays linear on eyJ- runs', () => {
    const OLD = /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/g;
    let seed = 117, hits = 0;
    const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
    const run = (n: number) => { let r = ''; for (; n > 0; n--) r += 'aZ9_-e'[rnd(6)]; return r; };
    const seg = () => [() => '', () => 'eyJ' + run(rnd(13)), () => run(rnd(5)) + '-_a'[rnd(3)] + 'eyJ' + run(rnd(13)), () => run(rnd(13))][rnd(4)]?.() ?? '';
    for (let k = 0; k < 50000; k++) {
      let s = seg();
      for (let j = rnd(6); j > 0; j--) s += '.... /'[rnd(6)] + seg();
      const want = s.replace(OLD, '•••');
      if (want !== s) hits++;
      expect(s.replace(/[A-Za-z0-9_.-]+/g, L.maskJwt), JSON.stringify(s)).toBe(want);
    }
    expect(hits).toBeGreaterThan(800);
    // The length bounds, exactly: 8 after eyJ, 8, then 4.
    const a8 = 'a'.repeat(8), b8 = 'b'.repeat(8);
    for (const s of [`eyJ${a8}.${b8}.cccc`, `eyJ${a8}.${b8}.ccc`, `eyJ${'a'.repeat(7)}.${b8}.cccc`, `eyJ${a8}.${'b'.repeat(7)}.cccc`, `x-eyJ${a8}.${b8}.cccc.eyJ${a8}.${b8}.dddd`]) {
      expect(s.replace(/[A-Za-z0-9_.-]+/g, L.maskJwt), s).toBe(s.replace(OLD, '•••'));
    }
    expect(`eyJ${a8}.${b8}.cccc`.replace(/[A-Za-z0-9_.-]+/g, L.maskJwt)).toBe('•••');
    expect(`eyJ${a8}.${b8}.ccc`.replace(/[A-Za-z0-9_.-]+/g, L.maskJwt)).toBe(`eyJ${a8}.${b8}.ccc`);
    const s = 'eyJ-'.repeat(16384), t0 = performance.now();
    expect(s.replace(/[A-Za-z0-9_.-]+/g, L.maskJwt)).toBe(s);
    expect(maskSecretsTime('Permission denied ' + s)).toBeLessThan(1000);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
  it('held or of unknown outcome, by code: no reason line', () => {
    expect(L.resultOf({ is_error: true, error_code: 'hook_held', output: 'Error: held' })).toEqual({ ok: false, held: true });
    expect(L.resultOf({ is_error: true, error_code: 'outcome_unknown', output: 'Error: unknown' })).toEqual({ ok: false, unknown: true });
  });
  it('held or of unknown outcome, by the daemon\'s exact text when the code is missing (history blocks)', () => {
    for (const t of [ENDED, RESTARTED, DELEGATED]) expect(L.resultOf({ is_error: true, output: t }), t).toEqual({ ok: false, unknown: true });
    for (const t of HELD) expect(L.resultOf({ is_error: true, output: t }), t).toEqual({ ok: false, held: true });
    // Look-alikes are ordinary failures.
    expect(L.resultOf({ is_error: true, output: 'Blocked: the firewall said no' })).toMatchObject({ ok: false, why: 'Blocked: the firewall said no' });
    expect(L.resultOf({ is_error: true, output: '[no result yet]' }).unknown).toBeUndefined();
    // A code wins over the text.
    expect(L.resultOf({ is_error: true, error_code: 'not_run', output: ENDED })).toMatchObject({ ok: false, why: ENDED.slice(0, 300) });
  });
});

describe('a failed step in the column', () => {
  it('live: says why it failed', () => {
    const c = withStep({ is_error: true, output: 'cc: error: foo.c: No such file\nmore' });
    expect(trailOf(c).rows[0].step).toMatchObject({ ok: false, why: 'cc: error: foo.c: No such file' });
    draw(c);
    expect(screen.getByText(fill(strings['ask.stepFailedWhy'], { why: 'cc: error: foo.c: No such file' }))).toBeTruthy();
  });
  it('the reason is drawn cleaned and cut to 160', () => {
    const words = 'word '.repeat(100).trim();
    draw(withStep({ is_error: true, output: '\u001b[31mred\u001b[0m ' + words }));
    const shown = ('red ' + words).slice(0, 160);
    expect(screen.getByText(fill(strings['ask.stepFailedWhy'], { why: shown }))).toBeTruthy();
  });
  it('without a reason: the plain line', () => {
    draw(withStep({ is_error: true }));
    expect(screen.getByText(strings['ask.stepFailed'])).toBeTruthy();
  });
  it('held: says hooks blocked it, never what the daemon told the model', () => {
    const c = withStep({ is_error: true, error_code: 'hook_held', output: HELD[0] });
    expect(trailOf(c).failed).toBe(true);
    draw(c);
    expect(screen.getByText(strings['ask.stepHeld'])).toBeTruthy();
    expect(screen.queryByText(/Don't retry/)).toBeNull();
  });
  it('marks the trail and step as uncertain when a result never comes back', () => {
    const c = ended(withStep({ is_error: true, error_code: 'outcome_unknown', output: 'Error: no result' }), 'completed');
    expect(trailOf(c)).toMatchObject({ failed: false, unknown: true, done: true });
    const { container } = draw(c);
    const trail = container.querySelector('button[aria-expanded="true"]');
    const step = container.querySelector('[data-step="unknown"]');
    for (const row of [trail, step]) {
      expect(row?.querySelector('[data-state="unknown"][aria-hidden="true"]')).toBeInTheDocument();
      expect(row).toHaveTextContent(strings['ask.mark.unknown']);
    }
    expect(step).toHaveTextContent(strings['ask.stepUnknown']);
    expect(container.textContent).not.toMatch(/failed/i);
    expect(container.querySelector('[data-step="failed"], [data-state="failed"]')).toBeNull();
  });
  it('from the transcript: the same facts, with or without the code', () => {
    const h = C.historyFrom({
      turn_boundaries: [3],
      messages: [
        { role: 'user', blocks: [{ kind: 'text', text: 'Go' }] },
        { role: 'assistant', blocks: ['a', 'b', 'c', 'd', 'e'].map((id) => ({ kind: 'tool_use', tool_id: id, tool_name: 'bash', input: { command: 'make' } })) },
        { role: 'user', blocks: [
          { kind: 'tool_result', tool_id: 'a', is_error: true, output: 'boom\nmore' },
          { kind: 'tool_result', tool_id: 'b', is_error: true, error_code: 'hook_held', output: 'held' },
          { kind: 'tool_result', tool_id: 'c', is_error: true, error_code: 'outcome_unknown', output: 'unknown' },
          { kind: 'tool_result', tool_id: 'd', is_error: true, output: ENDED },
          { kind: 'tool_result', tool_id: 'e', is_error: true, output: HELD[0] },
        ] },
        { role: 'assistant', blocks: [{ kind: 'text', text: 'Done.' }] },
      ],
    }, { liveTail: false, idOf: (i) => 'h' + i, at: 0 });
    const steps = h.turns[0]!.s.steps;
    expect(steps[0]).toMatchObject({ ok: false, why: 'boom' });
    expect(steps[1]).toMatchObject({ ok: false, held: true });
    expect(steps[2]).toMatchObject({ ok: false, unknown: true });
    expect(steps[3]).toMatchObject({ ok: false, unknown: true });
    expect(steps[4]).toMatchObject({ ok: false, held: true });
    expect(steps[3]!.why).toBeUndefined();
  });
});

// The agent's refusal texts: a person's own refusal, and the refusals no person made for this call.
const TAIL = 'Do not achieve the same effect another way (another tool, bash, a different path); if you still need it, say so in your reply.';
const DENIED = [`The user refused this action. ${TAIL}`, `The user refused this action — their reason: use the staging copy. ${TAIL}`];
const NOT_A_PERSON = [
  `permission denied by your session rule for bash — the user denied this tool for the session and can change that rule. ${TAIL}`,
  'Permission denied: nobody answered in time',
  'The user refused this action',
  `cat notes: The user refused this action. ${TAIL}`,
  // A command that ran, failed and printed the words (a saved log): its exit code or its next line follows them.
  `The user refused this action. ${TAIL}\n[exit code 1]`,
  `The user refused this action — their reason: use\nthe staging copy. ${TAIL}`,
];
describe('a step a person refused', () => {
  it('is known by the agent\'s own refusal alone; every other refusal is a failed step', () => {
    for (const t of DENIED) expect(L.resultOf({ is_error: true, output: t }), t).toEqual({ ok: false, denied: true });
    for (const t of NOT_A_PERSON) {
      const r = L.resultOf({ is_error: true, output: t });
      expect(r.denied, t).toBeUndefined();
      expect(r.why, t).toBeTruthy();
    }
    // Only an error is one, and a code wins over the text.
    expect(L.resultOf({ is_error: false, output: DENIED[0] })).toEqual({ ok: true });
    expect(L.resultOf({ is_error: true, error_code: 'not_run', output: DENIED[0] }).denied).toBeUndefined();
  });
  it('says Denied in the trail and in the step, never Failed, and not what the agent told the model', () => {
    for (const t of DENIED) {
      const c = ended(withStep({ is_error: true, output: t }), 'completed');
      expect(trailOf(c)).toMatchObject({ failed: false, unknown: false, denied: true });
      const { container, unmount } = render(<StepTrail b={trailSteps(trailOf(c), ((k: string) => strings[k as keyof typeof strings]) as never)} />);
      const button = screen.getByRole('button', { expanded: false });
      expect(button).toHaveTextContent(sv['sv.step.denied']);
      fireEvent.click(button);
      const step = container.querySelector('[data-step="denied"]');
      expect(step).toHaveTextContent(sv['sv.step.denied']);
      expect(container.textContent).not.toMatch(/failed|refused|another way/i);
      expect(container.querySelector('[data-step="failed"], [data-state="failed"]')).toBeNull();
      unmount();
    }
  });
  it('beside a step that really failed, both are said', () => {
    let c = withStep({ is_error: true, output: DENIED[0] });
    c = C.onTurn(c, frame(env('event.tool_call', { tool_id: 'b', name: 'bash', summary: '$ make test' }), 3100));
    c = C.onTurn(c, frame(env('event.tool_result', { tool_id: 'b', is_error: true, output: 'make: no rule' }), 3200));
    c = ended(c, 'completed');
    expect(trailOf(c)).toMatchObject({ failed: true, denied: true });
    render(<StepTrail b={trailSteps(trailOf(c), ((k: string) => strings[k as keyof typeof strings]) as never)} />);
    const button = screen.getByRole('button', { expanded: false });
    expect(button).toHaveTextContent('2 steps, 1 failed');
    expect(button).toHaveTextContent(sv['sv.step.denied']);
  });
  it('reads the same from the transcript', () => {
    const h = C.historyFrom({
      turn_boundaries: [3],
      messages: [
        { role: 'user', blocks: [{ kind: 'text', text: 'Go' }] },
        { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'a', tool_name: 'bash', input: { command: 'make' } }] },
        { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: true, output: DENIED[1] }] },
        { role: 'assistant', blocks: [{ kind: 'text', text: 'Left as it was.' }] },
      ],
    }, { liveTail: false, idOf: (i) => 'h' + i, at: 0 });
    expect(h.turns[0]!.s.steps[0]).toMatchObject({ ok: false, denied: true });
    expect(h.turns[0]!.s.steps[0]!.why).toBeUndefined();
  });
  it('is still Denied in the copy this browser keeps, which holds no reason and no other output', () => {
    const kept = previewOf({
      session_id: 'one', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [3],
      messages: [
        { role: 'user', blocks: [{ kind: 'text', text: 'Go' }] },
        { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'a', tool_name: 'bash', input: { command: 'make' } }, { kind: 'tool_use', tool_id: 'b', tool_name: 'bash', input: { command: 'ls' } }] },
        { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: true, output: DENIED[1] }, { kind: 'tool_result', tool_id: 'b', is_error: true, output: 'ls: no such file' }] },
        { role: 'assistant', blocks: [{ kind: 'text', text: 'Left as it was.' }] },
      ],
    });
    expect(JSON.stringify(kept)).not.toMatch(/staging copy|no such file/);
    // (as it is read back: the stored text, checked as any transcript is)
    const back = transcript(JSON.parse(JSON.stringify(kept)), 'one');
    expect(back).not.toBeNull();
    const steps = savedOf(back!, 0).turns[0]!.s.steps;
    expect(steps[0]).toMatchObject({ ok: false, denied: true });
    expect(steps[1]).toMatchObject({ ok: false });
    expect(steps[1]!.denied).toBeUndefined();
  });
});

describe('a conversation too long for the model', () => {
  it('has its own words', () => {
    expect(L.failureKey('context_overflow')).toBe('ask.tooLong');
  });
  it('ended: offers a new conversation, no Retry', () => {
    const { eng } = draw(ended(started(), 'failed', 'context_overflow'));
    expect(screen.getByText(strings['ask.tooLong'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['ask.retry'] })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: strings['ask.new'] }));
    expect(eng.newConversation).toHaveBeenCalledTimes(1);
    expect(eng.send).not.toHaveBeenCalled();
  });
  it('still running (an error frame, no outcome yet): words only, no new conversation', () => {
    draw(C.onTurn(started(), frame(env('event.error', { code: 'context_overflow' }))));
    expect(screen.getByText(strings['ask.tooLong'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: strings['ask.new'] })).toBeNull();
  });
  it('keeps only the words before the closing line in the live answer and announcement', () => {
    const text = 'Partial answer.\n\n[response failed: context_overflow]';
    const c = ended(C.onTurn(started(), frame(env('event.stream_chunk', { text }))), 'failed', 'context_overflow');
    const { container } = draw(c);
    expect(container.textContent).not.toContain('[response failed');
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe('Partial answer.');
    expect(screen.getAllByText(strings['ask.tooLong'])).toHaveLength(1);
  });
  it('reopened replies keep their literal text without inferring a failure', () => {
    const body = {
      turn_boundaries: [1, 3],
      messages: [
        { role: 'user', blocks: [{ kind: 'text', text: 'Print the marker' }] },
        { role: 'assistant', blocks: [{ kind: 'text', text: '[response failed: context_overflow]' }] },
        { role: 'user', blocks: [{ kind: 'text', text: 'Again, with a line before it' }] },
        { role: 'assistant', blocks: [{ kind: 'text', text: 'Here:\n\n[response failed: context_overflow]' }] },
      ],
    };
    const read = () => {
      const h = C.historyFrom(body, { liveTail: false, idOf: (i) => 'h' + i, at: 0 });
      const c: C.Conv = { ...C.emptyConv('s1'), users: Object.fromEntries(h.users.map((u) => [u.id, u])), turns: h.turns };
      return C.blocks(c, 0);
    };
    const ok = read();
    expect(ok.filter((b) => b.k === 'reply').map((b) => (b as { text: string }).text)).toEqual(['[response failed: context_overflow]', 'Here:\n\n[response failed: context_overflow]']);
    expect(ok.some((b) => b.k === 'outcome' && (b as { state: string }).state === 'failed')).toBe(false);
  });
  it('keeps literal marker text in completed turns', () => {
    let c = C.onTurn(started(), frame(env('event.stream_chunk', { text: '[response failed: context_overflow]' })));
    c = ended(c, 'completed');
    expect(C.blocks(c, 0).find((b) => b.k === 'reply')).toMatchObject({ text: '[response failed: context_overflow]' });
    let d = C.onTurn(started(), frame(env('event.stream_chunk', { text: 'Quoted:\n\n[response failed: refusal]' })));
    d = ended(d, 'completed');
    expect(C.blocks(d, 0).find((b) => b.k === 'reply')).toMatchObject({ text: 'Quoted:\n\n[response failed: refusal]' });
  });
});

describe('a step left waiting for approval', () => {
  const output = 'A step was left waiting for your approval.';
  const card: CardView = {
    key: 'g', helper: false, addressing: false, decision: null, held: null, decidable: true,
    gate: { kind: 'confirm', id: 'g', generation: 2, cause: '', risk: '', leaseRequired: false, dnum: 1 },
  };
  const saved = transcript({
    session_id: 'one', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [3],
    messages: [
      { role: 'user', blocks: [{ kind: 'text', text: 'Review the notes' }] },
      { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'a', tool_name: 'edit_file' }] },
      { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: true, output }] },
      { role: 'assistant', blocks: [{ kind: 'text', text: output }] },
    ],
  }, 'one')!;
  const bs = savedOf(saved, 0).closed;
  it('only says Waiting for approval while the lead approval is open', () => {
    const trail = (gates: CardView[]) => blocksOf(bs, { gates }).find(b => b.k === 'steps')!;
    const view = render(<StepTrail b={trail([])} />);
    const button = screen.getByRole('button', { expanded: false });
    expect(button).toHaveTextContent(sv['sv.step.notDone']);
    view.rerender(<StepTrail b={trail([card])} />);
    expect(button).toHaveTextContent(sv['sv.step.waits']);
    fireEvent.click(button);
    expect(screen.getByRole('listitem')).toHaveTextContent(sv['sv.step.waits']);
    // (the press alone changes nothing: the card is still there until the agent has taken the decision)
    view.rerender(<StepTrail b={trail([{ ...card, decision: 'sending' }])} />);
    expect(button).toHaveTextContent(sv['sv.step.waits']);
    for (const gates of [[], [{ ...card, helper: true }]]) {
      view.rerender(<StepTrail b={trail(gates)} />);
      expect(button).toHaveTextContent(sv['sv.step.notDone']);
      expect(screen.getByRole('listitem')).toHaveTextContent(sv['sv.step.notDone']);
      expect(view.container.textContent).not.toMatch(/failed|waiting for approval/i);
    }
    expect(blocksOf(bs).find(b => b.k === 'reply')).toMatchObject({ text: output });
  });
  it('only the last such step in the conversation waits', () => {
    const other = saved.messages.map(m => ({ ...m, blocks: m.blocks.map(b => ('tool_id' in b ? { ...b, tool_id: 'b' } : b)) }));
    const two = savedOf({ ...saved, turns_total: 2, turns_returned: 2, turn_boundaries: [3, 7], messages: [...saved.messages, ...other] }, 0);
    expect(blocksOf(two.closed, { gates: [card] }).filter(b => b.k === 'steps')).toMatchObject([
      { state: 'notDone', rows: [{ state: 'notDone' }] }, { state: 'waits', rows: [{ state: 'waits' }] },
    ]);
  });
  it('after the yes the step stands once, where it runs under the same id, and nothing says Not done', () => {
    const waited = bs.find((b): b is Extract<C.Block, { k: 'trail' }> => b.k === 'trail')!;
    const row = waited.rows.find((r): r is C.TrailRow => r.k === 'step')!;
    const { waits: _, ...step } = row.step;
    const again = (id: string, ok: true | null): C.Block => ({ ...waited, key: 'again', done: ok === true, live: ok ? null : { ...step, id, ok }, rows: [{ k: 'step', step: { ...step, id, ok } }] });
    const states = (blocks: C.Block[]) => blocksOf(blocks, { gates: [] }).flatMap(b => b.k === 'steps' ? [[b.state, ...b.rows.map(r => r.state)]] : []);
    expect(states([...bs, again('a', null)])).toEqual([['running', 'running']]);
    // the group the waiting step leaves empty goes with it: every other block stays
    expect(blocksOf([...bs, again('a', null)], { gates: [] }).map(b => b.key)).toEqual([...blocksOf(bs, { gates: [] }).map(b => b.key).filter(k => k !== waited.key), 'again']);
    expect(states([...bs, again('a', true)])).toEqual([['ok', 'ok']]);
    // another step's id leaves the one that waited where it is
    expect(states([...bs, again('b', true)])).toEqual([['notDone', 'notDone'], ['ok', 'ok']]);
    // its other steps and notes stay, and are counted without it
    const both: C.Block = { ...waited, total: 2, shown: 2, rows: [{ k: 'step', step: { ...step, id: 'c', ok: true } }, row] };
    expect(blocksOf([both, again('a', true)], { gates: [] }).find(b => b.k === 'steps')).toMatchObject({ rows: [{ id: 'c', state: 'ok' }], state: 'ok' });
    // read back from the saved record, the step has run in the turn after
    const done = savedOf({ ...saved, turns_total: 2, turns_returned: 2, turn_boundaries: [3, 7], messages: [...saved.messages,
      saved.messages[0]!, saved.messages[1]!, { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: false, output: 'ok' }] },
      { role: 'assistant', blocks: [{ kind: 'text', text: 'Reviewed.' }] }] }, 0);
    expect(states(done.closed)).toEqual([['ok', 'ok']]);
  });
  it('reads Not done from the page cache', () => {
    const back = transcript(JSON.parse(JSON.stringify(previewOf(saved))), 'one')!;
    expect(back.messages[2]!.blocks[0]).toEqual({ kind: 'tool_result', tool_id: '1', is_error: true, output });
    expect(blocksOf(savedOf(back, 0).closed).find(b => b.k === 'steps')).toMatchObject({ state: 'notDone', rows: [{ state: 'notDone' }] });
  });
  it('requires an error, the whole sentence and no code', () => {
    expect(L.resultOf({ is_error: true, output })).toEqual({ ok: false, waits: true });
    expect(L.resultOf({ is_error: false, output })).toEqual({ ok: true });
    for (const result of [{ output: output + '\nexit 1' }, { output, error_code: 'other' }]) {
      const c = ended(withStep({ is_error: true, ...result }), 'completed');
      expect(blocksOf(C.blocks(c, 9000), { gates: [card] }).find(b => b.k === 'steps')).toMatchObject({ state: 'failed', rows: [{ state: 'failed' }] });
    }
  });
});

describe('an approval nobody answered', () => {
  const SENTENCE = 'This step was not decided in time. Nobody answered. Nothing ran. You may ask again.';
  const show = (output: string, code?: string) => {
    const c = ended(withStep({ is_error: true, output, ...(code ? { error_code: code } : {}) }), 'completed');
    return render(<StepTrail b={trailSteps(trailOf(c), ((k: string) => strings[k as keyof typeof strings]) as never)} />);
  };
  it('keeps the not_decided code without the sentence and reads the step back as not decided', () => {
    const stored = JSON.stringify(previewOf({
      session_id: 'one', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [2],
      messages: [
        { role: 'user', blocks: [{ kind: 'text', text: 'Go' }] },
        { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'a', tool_name: 'bash' }] },
        { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: true, error_code: 'not_decided', output: SENTENCE }] },
      ],
    }));
    expect(stored).not.toContain(SENTENCE);
    const back = transcript(JSON.parse(stored), 'one')!;
    expect(back.messages[2]!.blocks[0]).toEqual({ kind: 'tool_result', tool_id: '1', is_error: true, error_code: 'not_decided' });
    expect(savedOf(back, 0).turns[0]!.s.steps[0]).toMatchObject({ notDecided: true });
  });
  it('says Not decided in time in the summary and in the step', () => {
    const { container } = show(SENTENCE, 'not_decided');
    const button = screen.getByRole('button', { expanded: false });
    expect(button).toHaveTextContent(sv['sv.step.notDecided']);
    fireEvent.click(button);
    expect(screen.getByRole('listitem')).toHaveTextContent(sv['sv.step.notDecided']);
    expect(container.textContent).not.toMatch(/failed|denied|cancelled/i);
  });
  it.each([
    SENTENCE,
    'The step was approved. It is not known whether it ran. Check before trying again.',
    'The step was not approved. It was not done.',
    'Hoody could not save the decision. Nothing ran.',
  ])('keeps another error as a failed step (%s)', (output) => {
    show(output);
    expect(screen.getByRole('button', { expanded: false })).toHaveTextContent('1 step, 1 failed');
  });
});
