// What a hidden field tells the browser about filling it in.
//
// A browser ignores autocomplete="off" and "one-time-code" on a password input and fills the saved login of the site into it
// (Firefox and Chromium), and into the text field before it as the username. So a secret says "new-password", and the
// attributes of NO_FILL keep the password managers (1Password, LastPass, Bitwarden, plus the generic data-form-type hint)
// away. They go on the input itself: the field wrapper does not pass data-* down to it.

export const NO_FILL = { 'data-1p-ignore': 'true', 'data-lpignore': 'true', 'data-bwignore': 'true', 'data-form-type': 'other' } as const;

/**
 * What a single-line field of type "password" says, from the `autoComplete` its page gave it: a password the person is asked
 * for again ("current-password") or chooses ("new-password") is left as it is; everything else (a sign-in code, a key, the
 * Hub's own lock) is a secret no browser may fill in. Null: not a hidden field, nothing changes.
 */
export function hiddenFill(type: string | undefined, autoComplete: string | undefined): { autoComplete: string; hints: Partial<typeof NO_FILL> } | null {
  if (type !== 'password') return null;
  if (autoComplete === 'current-password' || autoComplete === 'new-password') return { autoComplete, hints: {} };
  return { autoComplete: 'new-password', hints: NO_FILL };
}
