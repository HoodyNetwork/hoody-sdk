// Antigravity's sign-in in a computer's terminal, read from what the terminal printed. The agent's own sign-in command
// (its `login_hint`, the Hoody bridge's Antigravity login command) prints marker lines meant for the Hub, one per line:
//   MARK_URL <address>      the Google sign-in page to open
//   MARK_PASTE              it waits for the code (or the whole address of the page Google lands on)
//   MARK_OK                 signed in
//   MARK_FAILED <word>      not signed in (the word is the bridge's reason, never shown as text)
//
// Contract:
//   - loginCommandOf(hint): the command to type, or null. Only the agent's own shape: a single-quoted absolute path to the
//     bridge, then the Antigravity CLI's login subcommand, and optionally its binary option with '<path or name>'; path characters are letters, digits and `._/+@-`
//     only, so nothing the computer's agent says can make the Hub type another command. Anything else is null and the
//     page offers no typed sign-in.
//   - agyLinkOf(uri): the address, or null. Only https, no user, password, port or fragment, host exactly
//     accounts.google.com, one of Google's sign-in paths (SIGN_IN_PATHS), a code sign-in (`response_type=code`) with a
//     `client_id`, sent back to Antigravity's own page (CALLBACK), no parameter twice, at most LINK_MAX characters.
//   - agyCommandsOf(hint): the bridge's own commands built from a hint loginCommandOf accepts: the sign-in itself, the
//     import of an Antigravity sign-in already on the computer (login with `--import`) and the sign-out (logout),
//     each with the hint's own quoted bridge path and nothing else. null when loginCommandOf is null.
//   - agyLoginOf(output, command): what the newest run of `command` printed: its sign-in address (a finished URL line that
//     passes agyLinkOf), whether its last line is the paste prompt, and its outcome (OK, FAILED, or none yet). The run
//     starts after the newest echo of `command`, found with escapes, controls, line breaks and spaces skipped on both
//     sides (a terminal wraps a long echo), so an earlier run's address or outcome is never this one's; with no echo
//     of `command` in the output there is no run of it (another command's lines are never read as its). Only lines that
//     end are read: a line the output ends on may be half printed. The URL line is the only secret-bearing output;
//     nothing here keeps or logs it.
//     An echo that goes on with an option (`--import` after the sign-in's own) is another command's run, and the newest.
//   - agyLogoutOf(output, command): the newest sign-out run's outcome (MARK_OUT_OK, MARK_OUT_FAILED), or null.
//   - agyCodeOf(text): the pasted value to type, or null: a code (letters, digits, `/._~-`, no space) that does not
//     start like an API key or token, or the whole address of Antigravity's own callback page (host exactly
//     antigravity.google, path CALLBACK_PATH, a `code`, no parameter twice, no user, port or fragment).
//   - No browser global, no kit, no core: a terminal Hub reads it the same way.

/** Google's sign-in host and the paths its code sign-in uses. */
export const SIGN_IN_HOST = 'accounts.google.com';
export const SIGN_IN_PATHS: readonly string[] = ['/o/oauth2/auth', '/o/oauth2/v2/auth'];
/** Antigravity's own page Google sends the code back to. */
export const CALLBACK_HOST = 'antigravity.google';
export const CALLBACK_PATH = '/oauth-callback';
export const CALLBACK = `https://${CALLBACK_HOST}${CALLBACK_PATH}`;

export const MARK_URL = 'HOODY-AGY-LOGIN-URL';
export const MARK_PASTE = 'HOODY-AGY-LOGIN-PASTE';
export const MARK_OK = 'HOODY-AGY-LOGIN-OK';
export const MARK_FAILED = 'HOODY-AGY-LOGIN-FAILED';
/** The sign-out's marker lines (logout): signed out, or not (then a reason word follows, never shown as text). */
export const MARK_OUT_OK = 'HOODY-AGY-LOGOUT-OK';
export const MARK_OUT_FAILED = 'HOODY-AGY-LOGOUT-FAILED';

/** The longest address read or typed. */
export const LINK_MAX = 4096;
/** Only the end of a long output is read: the sign-in lines are among the last things printed. */
export const OUTPUT_MAX = 262144;

const UNSAFE = /[\u0000-\u0020\u007f-\u009f\u2028\u2029]/;
// OSC and other string sequences (to BEL or ST), CSI, then the two- and three-byte escapes (as claudeLink.ts).
const ESCAPES = /\u001b(?:[\]PX^_][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\[[0-?]*[ -/]*[@-~]|[()*+#%][0-~]|[ -~])/g;
const CONTROLS = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;

// A path as the daemon single-quotes it (shellSingleQuote): path characters and spaces, an apostrophe written '\'' (never
// another shell character, so the typed line is only the bridge's own command).
const PCH = "[A-Za-z0-9._/+@ -]";
const PATH = `${PCH}{0,1024}(?:'\\\\''${PCH}{0,1024}){0,16}`;
const HINT = new RegExp(`^'(/${PATH})' agy login(?: --agy-bin '(${PATH})')?$`);

/** The agent's sign-in command when it is the bridge's own Antigravity login command (see the contract), else null. */
export function loginCommandOf(hint: string | null | undefined): string | null {
  if (typeof hint !== 'string' || hint.length > 2200) return null;
  const m = HINT.exec(hint);
  if (!m) return null;
  // No `..` segment in the bridge's path: an absolute path to the bridge, as the agent resolves it.
  if ((m[1] ?? '').replaceAll("'\\''", "'").split('/').includes('..')) return null;
  return hint;
}

/** The bridge's own Antigravity commands on this computer (see the contract). */
export interface AgyCommands {
  /** The sign-in: Google's page, then the pasted code. */
  readonly login: string;
  /** Copies the Antigravity sign-in already on the computer into the agent's own. */
  readonly import: string;
  /** Removes the agent's own copy of the sign-in (Google's grant and other copies stay). */
  readonly logout: string;
}

/** The bridge's commands when `hint` is its own sign-in command (loginCommandOf), else null. */
export function agyCommandsOf(hint: string | null | undefined): AgyCommands | null {
  const login = loginCommandOf(hint);
  if (login === null) return null;
  const m = HINT.exec(login);
  if (!m) return null;
  // The bridge's path exactly as the hint quotes it.
  const bridge = `'${m[1] ?? ''}'`;
  return { login, import: `${bridge} agy login --import`, logout: `${bridge} agy logout` };
}

/** The sign-in address when `uri` is Google's sign-in for Antigravity (see the contract), else null. */
export function agyLinkOf(uri: string): string | null {
  if (typeof uri !== 'string' || uri.length === 0 || uri.length > LINK_MAX || UNSAFE.test(uri)) return null;
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash) return null;
  // The address as written names the host: no backslash, no user part the parser would drop.
  if (!uri.toLowerCase().startsWith(`https://${SIGN_IN_HOST}/`) || u.hostname !== SIGN_IN_HOST) return null;
  if (!SIGN_IN_PATHS.includes(u.pathname)) return null;
  const names = [...u.searchParams.keys()];
  if (new Set(names).size !== names.length) return null;
  if (!u.searchParams.get('client_id') || u.searchParams.get('response_type') !== 'code') return null;
  if (u.searchParams.get('redirect_uri') !== CALLBACK) return null;
  return u.href;
}

/** What the newest sign-in run printed (see the contract). */
export interface AgyLogin {
  /** The sign-in address of this run, or null while none is printed whole. */
  url: string | null;
  /** The last line printed is the prompt for the code: a paste is typed only then. */
  atPaste: boolean;
  /** The run's outcome, once printed. */
  outcome: 'ok' | 'failed' | null;
}

/** The lines the terminal printed, as the program wrote them, escape sequences and controls removed. The last entry is
 *  the line not ended yet ('' when the output ends on a line break). */
function linesOf(output: string): string[] {
  const text = output.length > OUTPUT_MAX ? output.slice(output.length - OUTPUT_MAX) : output;
  return text.replace(ESCAPES, '').replace(CONTROLS, '').split(/\r*\n|\r/);
}

const ESCAPE_AT = new RegExp(ESCAPES.source, 'y');
/** Skipped when the echo of a command is looked for: controls, spaces and line breaks (a wrapped echo carries them). */
const skipped = (c: number): boolean => c <= 0x20 || (c >= 0x7f && c <= 0xa0);

/** The output after the newest echo of `command` (see the contract), or null when no echo is found: then no run of
 *  `command` is in the output, and nothing printed is its. */
export function sinceTyped(output: string, command: string): string | null {
  const text = output.length > OUTPUT_MAX ? output.slice(output.length - OUTPUT_MAX) : output;
  let want = '';
  for (const ch of command) if (!skipped(ch.charCodeAt(0))) want += ch;
  if (want === '') return null;
  // The output's printed characters, and where each one is in `text`.
  let flat = '';
  const at: number[] = [];
  for (let i = 0; i < text.length; ) {
    const c = text.charCodeAt(i);
    if (c === 0x1b) {
      ESCAPE_AT.lastIndex = i;
      if (ESCAPE_AT.exec(text) && ESCAPE_AT.lastIndex > i) {
        i = ESCAPE_AT.lastIndex;
        continue;
      }
    }
    if (!skipped(c)) {
      flat += text[i];
      at.push(i);
    }
    i += 1;
  }
  const k = flat.lastIndexOf(want);
  if (k < 0) return null;
  // An echo that goes on with an option is a longer command's (the sign-in's is the start of its import's): that run is
  // the newest, and none of this command's has printed since.
  if (flat[k + want.length] === '-') return '';
  return text.slice((at[k + want.length - 1] as number) + 1);
}

/** What the newest run of `command` printed (only the output since it was last typed: sinceTyped). */
export function agyLoginOf(output: string, command: string): AgyLogin {
  const out: AgyLogin = { url: null, atPaste: false, outcome: null };
  if (typeof output !== 'string' || output === '') return out;
  const since = sinceTyped(output, command);
  if (since === null) return out;
  const lines = linesOf(since);
  const open = lines.length - 1;
  for (let i = 0; i < open; i += 1) {
    const line = (lines[i] as string).trim();
    if (line.startsWith(`${MARK_URL} `)) {
      // A newer URL line is a new sign-in: the outcome of an earlier one is not this one's.
      out.url = agyLinkOf(line.slice(MARK_URL.length + 1).trim());
      out.outcome = null;
    } else if (line === MARK_OK) out.outcome = 'ok';
    else if (line === MARK_FAILED || line.startsWith(`${MARK_FAILED} `)) out.outcome = 'failed';
  }
  // The prompt: the last line printed (ended or not) is the paste marker, and no outcome came after it.
  const shown = lines.map((l) => l.trim()).filter((l) => l !== '');
  out.atPaste = out.outcome === null && shown[shown.length - 1] === MARK_PASTE;
  return out;
}

/** The ended lines since the newest echo of `command` (sinceTyped), trimmed, empty ones dropped, and whether the echo
 *  was found (a run of `command` is in the output). */
function runLinesOf(output: string, command: string): { found: boolean; lines: string[] } {
  if (typeof output !== 'string' || output === '') return { found: false, lines: [] };
  const since = sinceTyped(output, command);
  if (since === null) return { found: false, lines: [] };
  return { found: true, lines: linesOf(since).slice(0, -1).map((l) => l.trim()).filter((l) => l !== '') };
}

/** The newest sign-out run's outcome (see the contract). */
export function agyLogoutOf(output: string, command: string): 'ok' | 'failed' | null {
  let out: 'ok' | 'failed' | null = null;
  for (const line of runLinesOf(output, command).lines) {
    if (line === MARK_OUT_OK) out = 'ok';
    else if (line === MARK_OUT_FAILED || line.startsWith(`${MARK_OUT_FAILED} `)) out = 'failed';
  }
  return out;
}

/** A pasted code: letters, digits and `/._~-` (Google's codes carry a slash), no space. */
const CODE = /^[A-Za-z0-9/._~-]{10,1024}$/;
/** What an API key or an access token starts with: pasted here by mistake, it is never typed into a terminal. */
const KEY_LIKE = /^(?:sk-|pk-|rk-|sk_|pk_|ghp_|gho_|ghu_|ghs_|github_pat_|glpat-|xox[a-z]-|AKIA|hf_|AIza|ya29\.|1\/\/)/i;

/** The pasted value without the spaces around it when it is a code or Antigravity's callback address, else null. */
export function agyCodeOf(text: string): string | null {
  const c = typeof text === 'string' ? text.trim() : '';
  if (c === '' || c.length > LINK_MAX || UNSAFE.test(c)) return null;
  if (c.toLowerCase().startsWith('https://')) {
    let u: URL;
    try {
      u = new URL(c);
    } catch {
      return null;
    }
    if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash) return null;
    if (!c.toLowerCase().startsWith(`https://${CALLBACK_HOST}/`) || u.hostname !== CALLBACK_HOST || u.pathname !== CALLBACK_PATH) return null;
    const names = [...u.searchParams.keys()];
    if (new Set(names).size !== names.length) return null;
    // The address's code passes the same checks as a code pasted alone (never a key's shape).
    const code = u.searchParams.get('code') ?? '';
    return CODE.test(code) && !KEY_LIKE.test(code) ? c : null;
  }
  return CODE.test(c) && !KEY_LIKE.test(c) ? c : null;
}
