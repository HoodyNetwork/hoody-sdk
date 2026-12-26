// Two small rules of the Email page:
//   - replyKey: an address as the API keys it when it compares two (the ASCII spaces at its ends cut, A-Z lowered and
//     nothing else), so a look-alike letter of the sender's address is never taken for the sender's;
//   - localPartProblem: a new address name with two dots, hyphens or underscores in a row says so ('runs'), as the API
//     refuses such a new name; one sign between letters or digits is still a name, one at an end says so ('ends').
// The module is read as a whole (a namespace), so a rule it lacks fails only the case that uses it.
import { describe, expect, it } from 'vitest';
import * as logic from './logic';

const replyKey = (logic as unknown as Record<string, unknown>).replyKey as ((s: string) => string) | undefined;

describe('reply keys and new names', () => {
  it('replyKey cuts only ASCII spaces and lowercases only A-Z', () => {
    expect(typeof replyKey).toBe('function');
    const k = replyKey!;
    expect(k(' \tKate@Lab.Example.Test\r\n')).toBe('kate@lab.example.test');
    expect(k('KATE@LAB.EXAMPLE.TEST')).toBe('kate@lab.example.test');
    // A look-alike letter (the Kelvin sign) stays itself: it is not the sender's k.
    expect(k('\u{212A}ate@lab.example.test')).toBe('\u{212A}ate@lab.example.test');
    expect(k('\u{212A}ate@lab.example.test')).not.toBe(k('kate@lab.example.test'));
    // Only ASCII spaces are cut: a no-break space and a zero-width no-break space stay.
    expect(k('\u{A0}kate@lab.example.test')).toBe('\u{A0}kate@lab.example.test');
    expect(k('kate@lab.example.test\u{FEFF}')).toBe('kate@lab.example.test\u{FEFF}');
    // Only A-Z is lowered: an accented capital stays as it is.
    expect(k('Éva@lab.example.test')).toBe('Éva@lab.example.test');
  });

  it('localPartProblem says runs for two dots, hyphens or underscores in a row', () => {
    for (const name of ['ab__cd', 'ab--cd', 'ab.-cd', 'ab-.cd', 'ab_.cd', 'ab._cd', 'ab_-cd', 'ab-_cd', 'a-_-b']) {
      expect(logic.localPartProblem(name) as string | null, name).toBe('runs');
    }
  });

  it('localPartProblem still takes one sign between letters or digits', () => {
    for (const name of ['ab.cd', 'ab-cd', 'ab_cd', 'a', 'a1', 'a.b-c_d', '1-2']) expect(logic.localPartProblem(name), name).toBeNull();
    expect(logic.localPartProblem('')).toBe('empty');
    expect(logic.localPartProblem('a'.repeat(65))).toBe('long');
  });

  it('each problem has its own answer: a sign at an end is not "a letter that is not allowed"', () => {
    for (const name of ['.ab', 'ab-', '_ab', 'ab.', '-']) expect(logic.localPartProblem(name) as string | null, name).toBe('ends');
    expect(logic.localPartProblem('ab..cd') as string | null).toBe('runs');
    for (const name of ['Ab', 'a b', 'é', 'a+b']) expect(logic.localPartProblem(name), name).toBe('chars');
  });
});
