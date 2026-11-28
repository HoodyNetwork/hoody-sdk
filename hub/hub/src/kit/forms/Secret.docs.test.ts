// AGENTS.md describes SecretInput's focus contract as the code has it: it takes `focusOnError` on the
// web and in the terminal, and has no input ref.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const HUB = join(import.meta.dirname, '..', '..', '..');
const read = (p: string) => readFileSync(join(HUB, p), 'utf8');

describe('SecretInput focus contract in AGENTS.md', () => {
  it('names focusOnError as supported, as both renderers implement it', () => {
    const doc = read('AGENTS.md');
    expect(doc).not.toMatch(/SecretInput has no `focusOnError`/);
    expect(doc).toMatch(/SecretInput takes `focusOnError`/);
    expect(read('src/kit/forms/Secret.tsx')).toMatch(/focusOnError\?: boolean;/);
    expect(read('src/kit/forms/Secret.term.tsx')).toMatch(/focusOnError/);
  });
});
