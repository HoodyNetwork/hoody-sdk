// The gallery's shell sample is a command the Hoody CLI takes: output format is `-o json` (`--json` is not a flag).
import { describe, expect, it } from 'vitest';
import { CODE_SAMPLES } from './codeSamples';

describe('gallery syntax samples', () => {
  it('the shell sample asks for JSON with -o json', () => {
    const bash = CODE_SAMPLES.find((x) => x.lang === 'bash')!.code;
    expect(bash).toContain('hoody computers list');
    expect(bash).toContain('-o json');
    expect(bash).not.toMatch(/--json\b/);
  });
});
