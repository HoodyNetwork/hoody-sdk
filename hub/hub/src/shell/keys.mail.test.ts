// Email has a go-to key: g then m, in the Go to group as "Email", for the web keys, the ? sheet and the
// terminal keymap (all read JUMPS and TABLE).
import { describe, expect, it } from 'vitest';
import { JUMPS } from './keys.pure';
import { TABLE } from './shortcuts.pure';
import strings from './strings.en.json';

describe('g m', () => {
  it('goes to Email, listed in the Go to group as Email', () => {
    expect(JUMPS.m).toBe('mail');
    const go = TABLE.find((g) => g.id === 'go')!.rows;
    expect(go).toContainEqual({ keys: ['g', 'm'], msg: 'keys.goMail' });
    expect(strings['keys.goMail']).toBe('Email');
  });
});
