// The SSH key tab's rules. The key is a
// container field (PUT /computers/:id {ssh_public_key} on the realm host); there is no account-level SSH key.
//
// Rules kept: nothing that is not a plausible public key leaves the page (a private key least of all, checked
// first); one change per computer at a time; a write for a computer the Hub no longer shows is refused before
// sending; an unknown outcome reads the computer back and never resends.
// One public key is ONE line: the type, the body, then at most a comment, to the end of the text. Nothing may follow
// on a further line (a second key, or the body of a private key pasted under its .pub line).
import { sshKeyBody as keyBody, sshKeyPrint as keyPrint } from "@core";

export { keyBody, keyPrint };
// The paste classifier: core's one (core/ssh-paste.ts), the same rules as the Computers drawer and Get a computer, so
// the same paste gets the same answer on both pages (a security key's public line is kept and answered "notkey").
export { SSH_KEY_TEXT_MAX, checkSshKey, secretLike, startsLikePublicKey, type SshCheck } from "@core/pure";
const HOST_RE = /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i;

export interface SshDisplay {
  /** The comment, cleaned and at most 24 characters; null when there is none. */
  name: string | null;
  /** Short readable algorithm name (ed25519, rsa, ecdsa). */
  algo: string;
  /** The algorithm and the TAIL of the body: its head is a per-algorithm constant and identifies nothing. */
  detail: string;
}

const shortAlgo = (raw: string): string =>
  raw.startsWith("sk-ssh-")
    ? raw.slice(7).split("@")[0] || raw
    : raw.startsWith("sk-ecdsa-")
      ? "ecdsa"
      : raw.startsWith("ssh-")
        ? raw.slice(4)
        : raw.startsWith("ecdsa-")
          ? "ecdsa"
          : raw;

/** Comment-first display of a public key, with control and bidi characters stripped. null for anything else. */
export function sshKeyDisplay(key: unknown): SshDisplay | null {
  if (typeof key !== "string") return null;
  const parts = key.trim().split(/\s+/);
  if (parts.length < 2 || !parts[1]) return null;
  const algo = parts[0] as string;
  const body = parts[1];
  const tail = body.length > 8 ? `…${body.slice(-8)}` : body;
  const comment = sshComment(key);
  const name = comment.length > 24 ? `${comment.slice(0, 21)}…` : comment || null;
  return { name, algo: shortAlgo(algo), detail: `${algo} ${tail}` };
}

/** The key's comment, whole and cleaned; '' when there is none. */
export function sshComment(key: string): string {
  return (
    key
      .trim()
      .split(/\s+/)
      .slice(2)
      .join(" ")
      // C0 controls and DEL, then bidi and directional formatting characters.
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .replace(/[‎‏‪-‮⁦-⁩]/g, "")
      .trim()
  );
}

/** The host to connect to, only when it is a plain host name. */
export function sshHost(host: unknown): string {
  return typeof host === "string" && HOST_RE.test(host) ? host : "";
}

// keyBody / keyPrint: core's sshKeyBody / sshKeyPrint (computer-proofs.ts), one copy for every page that records or
// proves a change under the shared `computer.ssh_key` lock.
/** The read-back after an unknown outcome: did the computer end up holding what was sent? (want null = removed.)
 *  Only the algorithm and body count: a server that drops the comment or spacing still holds the key sent. A slot
 *  the read did not carry (undefined) proves nothing, a removal included; '' is a known-empty slot. */
export function applied(
  read: string | null | undefined,
  want: string | null,
): boolean {
  if (typeof read !== "string") return false;
  const now = read.trim() ? read : null;
  if (now === null || want === null) return now === want;
  return now.trim() === want.trim() || keyBody(now) === keyBody(want);
}

