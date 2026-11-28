// A security key's public line (sk-*) on the Keys tab (computers/ssh-other-types.test.ts: the Computers drawer, the same answer): one list of
// public key types the Hub does not take (core OTHER_PUBLIC_KEY_TYPES), so the same paste gets the same answer on both.
// It is a public key, never private material: it stays on screen and the check answers "notkey" (the API refuses it).
import { describe, expect, it } from "vitest";
import { OTHER_PUBLIC_KEY_TYPES } from "@core/pure";
import * as K from "./ssh-logic";

const SK = "sk-ssh-ed25519@openssh.com AAAAGnNrLXNzaC1lZDI1NTE5QG9wZW5zc2guY29tAAAAIAABAgMEBQYHCAkKCwwNDg8QERITFBUWFxgZGhscHR4fAAAABHNzaDo= me@yubi";
const SK_ECDSA = "sk-ecdsa-sha2-nistp256@openssh.com AAAAInNrLWVjZHNhLXNoYTItbmlzdHAyNTZAb3BlbnNzaC5jb20AAAAIbmlzdHAyNTYAAABBBAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+P0AAAAAEc3NoOg== me@yubi";

describe("public key types the Hub does not take", () => {
  it("the list names the security key types and DSA", () => {
    expect(OTHER_PUBLIC_KEY_TYPES).toEqual(["ssh-dss", "sk-ssh-ed25519@openssh.com", "sk-ecdsa-sha2-nistp256@openssh.com"]);
  });
  for (const line of [SK, SK_ECDSA]) {
    it(`${line.split(" ")[0]}: kept on screen and answered notkey`, () => {
      expect(K.secretLike(line, false)).toBe(false);
      expect(K.startsLikePublicKey(line)).toBe(true);
      expect(K.checkSshKey(line)).toEqual({ ok: false, why: "notkey" });
      // Being typed: a prefix of the type name is still a key line in the making.
      expect(K.startsLikePublicKey("sk-ssh")).toBe(true);
    });
  }
  it("a private key body after a security key type still does not start like a public key", () => {
    expect(K.startsLikePublicKey("sk-ssh-ed25519@openssh.com b3BlbnNzaC1rZXktdjEAAAAA")).toBe(false);
    expect(K.secretLike("sk-ssh-ed25519@openssh.com b3BlbnNzaC1rZXktdjEAAAAA", false)).toBe(true);
    // A word glued onto a type name is not that type.
    expect(K.startsLikePublicKey("sk-ssh-ed25519@openssh.comX AAAA")).toBe(false);
  });
});
