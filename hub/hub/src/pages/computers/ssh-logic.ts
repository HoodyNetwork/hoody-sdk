// The SSH public key check shared by Get a computer, Copy and the SSH key drawer: core's one paste classifier
// (core/ssh-paste.ts), the same rules the Keys tab applies, so the same paste gets the same answer on both pages.
export { SSH_KEY_TEXT_MAX, checkSshKey, isBlankSshKeyText, secretLike, startsLikePublicKey, type SshCheck } from '@core/pure';

/** What the SSH key drawer shows for the key already on a computer: its type and its comment (cut to 32 characters),
 *  or, with no comment, the type and the key's last 8 characters. Never the whole key. */
export function keySummary(pub: string): string {
  const [type = '', body = '', ...rest] = pub.trim().split(/\s+/);
  const comment = rest.join(' ');
  if (comment !== '') return `${type} ${comment.length > 32 ? `${comment.slice(0, 31)}…` : comment}`;
  return body.length > 8 ? `${type} …${body.slice(-8)}` : type;
}
