// The SSH key drawer names the key already on a computer by its type and comment, never by the whole key.
import { describe, expect, it } from 'vitest';
import { keySummary } from './ssh-logic';

describe('computers: keySummary', () => {
  it('type and comment', () => {
    expect(keySummary('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIabcdefgh ada@laptop')).toBe('ssh-ed25519 ada@laptop');
  });
  it('a comment with spaces stays whole; a long one is cut to 32 characters', () => {
    expect(keySummary('ssh-rsa AAAAB3Nza work laptop')).toBe('ssh-rsa work laptop');
    const long = 'x'.repeat(40);
    expect(keySummary(`ssh-rsa AAAAB3Nza ${long}`)).toBe(`ssh-rsa ${'x'.repeat(31)}…`);
  });
  it('no comment: the type and the last 8 characters of the key', () => {
    expect(keySummary('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIabcdefgh')).toBe('ssh-ed25519 …abcdefgh');
  });
  it('extra spaces and a bare type', () => {
    expect(keySummary('  ssh-ed25519   AAAA1234  ')).toBe('ssh-ed25519');
  });
});
