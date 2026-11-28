// The SSH public key check shared by Get a computer, Copy and the SSH key drawer: core's one paste classifier
// (core/ssh-paste.ts), the same rules the Keys tab applies, so the same paste gets the same answer on both pages.
export { checkSshKey, secretLike, startsLikePublicKey, type SshCheck } from '@core/pure';
