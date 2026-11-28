// A security key's public line (sk-*) in the Computers drawer: the same answer as the Keys tab
// (keys/ssh-other-types.test.ts), from one list (core OTHER_PUBLIC_KEY_TYPES). A public key, kept on screen, "notkey".
import { describe, expect, it } from 'vitest';
import { checkSshKey, secretLike, startsLikePublicKey } from './ssh-logic';

const SK = 'sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29tAAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4fAAAABHNzaDo= me@yubi';
const SK_ECDSA = 'sk-ecdsa-sha2-nistp256@openssh.com AAAAInNrLWVjZHNhLXNoYTItbmlzdHAyNTZAb3BlbnNzaC5jb20AAAAIbmlzdHAyNTYAAABBBAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+P0AAAAAEc3NoOg== me@yubi';

describe('public key types the Hub does not take, in the Computers drawer', () => {
  for (const line of [SK, SK_ECDSA])
    it(`${line.split(' ')[0]}: kept on screen and answered notkey`, () => {
      expect(secretLike(line, false)).toBe(false);
      expect(startsLikePublicKey(line)).toBe(true);
      expect(checkSshKey(line)).toEqual({ ok: false, why: 'notkey' });
    });
});
