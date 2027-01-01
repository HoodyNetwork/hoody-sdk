// What a step carries besides its summary, read alike from the live frames and from the saved transcript.
import { describe, expect, it } from 'vitest';
import { trailSteps } from './columnText';
import { endOfStep, maskSecrets, type Step } from './logic';
import { callFacts, logsAsked, OUT_MAX, resultFacts } from './ranFacts';
import { previewOf, savedOf, transcript } from './saved';

describe('the call', () => {
  it('keeps the whole command and the agent\'s own reason; Claude Code calls it description', () => {
    expect(callFacts('bash', { command: 'a &&\nb', reason: ' See  what\nis here ' })).toEqual({ ran: { cmd: 'a &&\nb', purpose: 'See what is here' } });
    expect(callFacts('Bash', { command: 'ls', description: 'List files' })).toEqual({ ran: { cmd: 'ls', purpose: 'List files' } });
    expect(callFacts('bash', { command: 'ls' }, 'From the frame')).toEqual({ ran: { cmd: 'ls', purpose: 'From the frame' } });
    expect(callFacts('bash', { command: 'ls', reason: 'N/A' })).toEqual({ ran: { cmd: 'ls' } });
  });
  it('any other tool gives its reason only, and never its description field', () => {
    expect(callFacts('read_file', { path: '/a', reason: 'Look for the port' })).toEqual({ ran: { purpose: 'Look for the port' } });
    expect(callFacts('create_todo', { description: 'x' })).toEqual({});
    expect(callFacts('read_file', null)).toEqual({});
  });
  it('a command too long to keep is left to its summary', () => {
    expect(callFacts('bash', { command: 'x'.repeat(20_001) })).toEqual({});
  });
});

describe('the result', () => {
  it('takes the exit code from the agent\'s own last line, and no code when it is 0', () => {
    expect(resultFacts('bash', { output: 'no\n[exit code: 2]', elapsed_ms: 40 }, { cmd: 'x' })).toEqual({ ran: { cmd: 'x', known: true, out: 'no', exit: 2, ms: 40 } });
    expect(resultFacts('bash', { output: '[exit code: 1]' })).toEqual({ ran: { known: true, exit: 1 } });
    expect(resultFacts('bash', { output: 'it says [exit code: 1] here' }).ran?.exit).toBeUndefined();
  });
  it('believes the code the agent names over a line the command printed', () => {
    expect(resultFacts('bash', { output: 'old log\n[exit code: 1]', exit_code: 0 })).toEqual({ ran: { known: true, out: 'old log\n[exit code: 1]' } });
    expect(resultFacts('bash', { output: 'no\n[exit code: 2]', exit_code: 2 })).toEqual({ ran: { known: true, out: 'no', exit: 2 } });
    // a printed file ends with a line break; the agent's own line does not
    expect(resultFacts('bash', { output: 'old log\n[exit code: 1]\n' }).ran?.exit).toBeUndefined();
  });
  it('hides a key before colours go and before the text is cut', () => {
    const key = ['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('');
    expect(resultFacts('bash', { output: `id\u001b[32m${key}\u001b[0m` }).ran?.out).not.toContain(key);
    const body = Array.from({ length: 300 }, (_, i) => `Ab/${String(i).padStart(4, '0')}+cdEFgh/ijKLmn`).join('\n');
    const pem = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ') + `\n${body}\n` + ['-----END', 'PRIVATE KEY-----'].join(' ');
    expect(resultFacts('bash', { output: `${pem}\ndone` }).ran?.out).not.toMatch(/cdEFgh/);
    expect(callFacts('bash', { command: 'ls', reason: `${'word '.repeat(37)}${key}` }).ran?.purpose).not.toContain(key.slice(0, 8));
  });
  it('without an output in the result nothing is claimed about it', () => {
    expect(resultFacts('bash', { is_error: true }, { cmd: 'x' })).toEqual({ ran: { cmd: 'x' } });
  });
  it('keeps the end of a long output, from a whole line on, and counts the lines before it', () => {
    const lines = Array.from({ length: 2000 }, (_, i) => `line ${i}`);
    const { ran } = resultFacts('bash', { output: lines.join('\n') });
    const kept = ran!.out!.split('\n');
    expect(ran!.out!.length).toBeLessThanOrEqual(OUT_MAX);
    expect(kept.at(-1)).toBe('line 1999');
    expect(lines).toContain(kept[0]);
    expect(ran!.outCut! + kept.length).toBe(2000);
  });
  it('one line longer than what is kept shows its end, marked as cut, and no line is said to be missing', () => {
    const { ran } = resultFacts('bash', { output: `${'word '.repeat(OUT_MAX)}end` });
    expect(ran?.out).toMatch(/^….*word end$/u);
    expect(ran?.outCut).toBeUndefined();
  });
  it('masks only the lines it keeps, and says the same as when every line is masked first', () => {
    // The rule as it is read: every line masked, then the end kept from a whole line on.
    const allMasked = (output: string) => {
      const whole = output.split('\n').map(maskSecrets).join('\n').replace(/\s+$/u, ''), long = whole.length > OUT_MAX;
      const next = long ? whole.indexOf('\n', whole.length - OUT_MAX - 1) : -1, from = !long ? 0 : next < 0 ? whole.length - OUT_MAX : next + 1;
      const out = (long && next < 0 ? '…' : '') + whole.slice(from), before = whole.slice(0, from).split('\n').length - 1;
      return { known: true, ...(out ? { out } : {}), ...(before ? { outCut: before } : {}) };
    };
    let seed = 7;
    const roll = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    const secret = ['pass', 'word=', 'hunter22'].join('');
    const parts = ['', '   ', 'ok', `${secret} next`, 'a longer line of the log with a few words in it', 'word '.repeat(60), `--token ${'z'.repeat(30)}`, 'x: y'];
    let cut = 0;
    for (let k = 0; k < 300; k++) {
      const output = Array.from({ length: roll(k % 3 ? 40 : 900) }, () => parts[roll(parts.length)]).join('\n') + ['', '\n', '\n \n\n', ` ${'word '.repeat(1700)}`][roll(4)];
      const got = endOfStep({ name: 'bash' } as unknown as Step, { output }).ran!;
      expect(got).toEqual(allMasked(output));
      expect(got.out ?? '').not.toContain('hunter22');
      if (got.outCut) cut++;
    }
    expect(cut).toBeGreaterThan(20);
    // Lines that make exactly what is kept, one character less and one more.
    for (const last of [7998, 7999, 8000, 8001]) {
      const output = `first\n${'b '.repeat(2000)}\n${' d'.repeat(last).slice(-last)}`;
      expect(endOfStep({ name: 'bash' } as unknown as Step, { output }).ran).toEqual(allMasked(output));
    }
    // A whole text that is exactly what is kept once it is masked, one less and one more: the raw text is longer or shorter than that.
    for (const line of [secret, `${secret}${'9'.repeat(40)}`]) for (const off of [-1, 0, 1]) {
      const masked = maskSecrets(line).length + 1, output = `${`${line}\n`.repeat(20)}${'e '.repeat(OUT_MAX).slice(0, OUT_MAX + off - 20 * masked - 1)}e`;
      expect(output.split('\n').map(maskSecrets).join('\n')).toHaveLength(OUT_MAX + off);
      const got = endOfStep({ name: 'bash' } as unknown as Step, { output }).ran!;
      expect(got).toEqual(allMasked(output));
      expect(got.outCut).toBe(off > 0 ? 1 : undefined);
    }
    // A key of many lines that lies across the cut: hidden as a whole before anything is cut, so no line of it is left.
    const body = Array.from({ length: 200 }, (_, i) => `Ab/${String(i).padStart(4, '0')}+cdEFgh/ijKLmn`).join('\n');
    const pem = `${['-----BEGIN', 'PRIVATE KEY-----'].join(' ')}\n${body}\n${['-----END', 'PRIVATE KEY-----'].join(' ')}`;
    for (const after of [100, 250, 390]) {
      const got = endOfStep({ name: 'bash' } as unknown as Step, { output: `${'before it\n'.repeat(900)}${pem}\n${'a line after the key\n'.repeat(after)}` }).ran!;
      expect(got.out).not.toMatch(/cdEFgh|PRIVATE KEY/);
      expect(got.out).toContain('a line after the key');
    }
    let asked = 0;
    resultFacts('bash', { output: Array.from({ length: 5000 }, (_, i) => `line ${i}`).join('\n') }, undefined, (l) => { asked++; return l; });
    expect(asked).toBeLessThan(1000);
  });
  it('drops colours, and of a line written over itself keeps the last state', () => {
    expect(resultFacts('bash', { output: '\u001b[32mok\u001b[0m\r\n10%\r50%\r100%' }).ran?.out).toBe('ok\n100%');
  });
  it('another tool\'s output is not kept', () => {
    expect(resultFacts('read_file', { output: 'secret file' })).toEqual({});
  });
  it('what the agent tells the model in place of an output is never shown as one', () => {
    const st = { id: 'a', name: 'bash', summary: '$ make', ok: null, n: 0, ran: { cmd: 'make' } } as unknown as Step;
    for (const error_code of ['hook_held', 'outcome_unknown']) expect(endOfStep(st, { is_error: true, error_code, output: "Don't retry" }).ran).toBeUndefined();
    expect(endOfStep(st, { is_error: true, output: 'make: no rule\n[exit code: 2]' }).ran).toEqual({ cmd: 'make', known: true, out: 'make: no rule', exit: 2 });
  });
  it('a credential in an output is masked, and a quote left open in one line hides nothing of the next', () => {
    const step = { id: 'a', name: 'bash', summary: '$ env', ok: true, n: 0, seg: 0, ran: { cmd: 'env', known: true, out: 'login failed password=hunter22\npassword="open\nall fine' } } as unknown as Step;
    const row = trailSteps({ k: 'trail', key: 't', total: 1, rows: [{ k: 'step', step }] } as unknown as Parameters<typeof trailSteps>[0], ((k: string) => k) as never).rows[0]!;
    expect(row.ran?.output).not.toContain('hunter22');
    expect(row.ran?.output?.split('\n').at(-1)).toBe('all fine');
  });
});

it('an exit code is a fact, not a failure, on a computer too; what could not run, ran out of time or is called failed by the agent is one', () => {
  const st = { id: 'a', name: 'bash', summary: '$ grep x y', ok: null, n: 0 } as unknown as Step;
  const how = (r: Record<string, unknown>) => { const x = endOfStep(st, r); return [x.ok, x.ran?.exit, x.why]; };
  expect(how({ output: '[exit code: 1]', exit_code: 1 })).toEqual([true, 1, undefined]);
  expect(how({ is_error: true, output: 'o\n[exit code 1]', exit_code: 1 })).toEqual([true, 1, undefined]);
  expect(how({ is_error: true, output: 'o\n[exit code 1]' })).toEqual([true, 1, undefined]);
  expect(endOfStep(st, { is_error: true, output: 'o\n[exit code 1]\n[output truncated at 64KB per stream]' }).ran).toEqual({ known: true, exit: 1, out: 'o\n[output truncated at 64KB per stream]' });
  expect(how({ is_error: true, output: 'o\n[command timed out before completing]' })[0]).toBe(false);
  expect(how({ is_error: true, output: 'Error: remote exec failed' })[0]).toBe(false);
  expect(how({ is_error: true, error_code: 'tool_failed', output: 'o\n[exit code 1]' })[0]).toBe(false);
  expect(how({ is_error: true, output: 'o\n[exit code 0]' })[0]).toBe(false);
  expect(how({ is_error: true, output: 'o\n[exit code 1]', exit_code: 2 })[0]).toBe(false);
});

it('the copy this browser keeps of a chat holds the code a command ended with, and nothing it wrote', () => {
  const kept = previewOf({ session_id: 'one', after_turn: 0, turns_total: 1, turns_returned: 1, turn_boundaries: [2], messages: [
    { role: 'user', blocks: [{ kind: 'text', text: 'Go' }] },
    { role: 'assistant', blocks: [{ kind: 'tool_use', tool_id: 'a', tool_name: 'bash', input: { command: 'grep x y' } }] },
    { role: 'user', blocks: [{ kind: 'tool_result', tool_id: 'a', is_error: true, output: 'private\n[exit code 1]' }] },
  ] });
  expect(JSON.stringify(kept)).not.toContain('private');
  const step = savedOf(transcript(JSON.parse(JSON.stringify(kept)), 'one')!, 0).turns[0]!.s.steps[0]!;
  expect([step.ok, step.ran?.exit, step.ran?.known]).toEqual([true, 1, undefined]);
});

it('a secret split by a character that never shows is masked before a long line is cut', () => {
  const step = { id: 'a', name: 'bash', summary: '$ x', ok: null, n: 0 } as unknown as Step;
  const { ran } = endOfStep(step, { output: `${'a '.repeat(3000)}pass\u200bword=hunter22 ${'b '.repeat(3985)}` });
  expect(ran?.out).not.toContain('hunter22');
});

it('a search in the logs is named by its filters', () => {
  expect(logsAsked('query_logs', { text: 'outbox', sources: ['daemon', 'tool'], min_level: 'warn', since: '1h', limit: 50 })).toBe('"outbox", daemon, tool, warn, 1h');
  expect(logsAsked('query_logs', { sources: 'proxy', host: 'example.com' })).toBe('proxy, example.com');
  expect(logsAsked('query_logs', {})).toBe('');
  expect(logsAsked('other', { text: 'x' })).toBe('');
});
