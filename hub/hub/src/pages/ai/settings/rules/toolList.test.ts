// Vitest: a hook's matcher as a list of tool names and back.
import { describe, expect, it } from 'vitest';
import { alsoTaken, matcherOf, namesOf, toolWords } from './toolList';

describe('a matcher as names', () => {
  it.each(['', 'Bash', 'Bash|Write|Edit', 'bash|bash', 'mcp__github__.*', 'mcp__gh__push|bash'])('%j comes back as the very same text', (m) => {
    expect(matcherOf(namesOf(m)!)).toBe(m);
  });
  it.each(['(Bash|Write)', '^(edit|write)_file$', 'Bash | Write', 'Bash|', '[Bb]ash', 'a{1,2}', 'a\\|b', 'Ba\u200bsh'])('%j is a pattern of its own, never cut into parts', (m) => {
    expect(namesOf(m)).toBeNull();
  });
  it('names typed together are taken apart', () => {
    expect(matcherOf(['bash', 'Write|Edit'])).toBe('bash|Write|Edit');
  });
  it('says the agent\'s own names in words and leaves the others alone', () => {
    expect(['write_file', 'bash', 'Bash', 'mcp__github__push', '^bash$'].map(toolWords)).toEqual(['Write file', 'Bash', 'Bash', 'mcp__github__push', '^bash$']);
  });
  it('knows which names the agent takes beside its own', () => {
    expect(['Bash', 'Write', 'mcp__github__.*'].map(alsoTaken)).toEqual([true, true, true]);
    expect(['NotebookEdit', 'no_such_tool'].map(alsoTaken)).toEqual([false, false]);
  });
});
