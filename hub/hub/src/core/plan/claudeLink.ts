// Claude Code's sign-in link, read from what its terminal printed. `claude auth login` prints one long address; a
// terminal's screen cuts it into rows (and a narrowed screen loses characters), so the page reads the terminal's own
// byte output instead and shows the address itself, whole.
//
// Contract:
//   - signInLinkOf(uri): the address, or null. Only https, no user, password or port, no fragment, one of Claude's own
//     sign-in pages (SIGN_IN_PAGES: exact host and exact path), at most LINK_MAX characters, no space or control
//     character, and a query in one of the two shapes Claude Code prints: the long one (it names `client_id` and
//     `state`, asks for a code, and its `redirect_uri` is one of Claude's own code pages, CODE_PAGES, or the
//     computer's own loopback), or the short one (the whole query is one opaque token, `z-` and letters, digits, `-`,
//     `_`: SHORT_QUERY).
//     Anything else is null: whatever a computer's terminal prints, the page never shows another address as "the
//     sign-in link".
//   - signInLinkIn(output): the newest such address in a terminal's byte output, or null. A hyperlink the program
//     declared (OSC 8) is read first: its address is whole whatever the screen's width. It counts only when the text
//     the hyperlink shows is that same address (escape sequences and line breaks aside): a hyperlink whose words say
//     one thing and whose target is another is never taken. Otherwise the text is read with its escape sequences
//     removed. An address that runs to the end of its line continues on the following lines only
//     when the program itself broke it at the screen's edge: every line before the last is exactly as long as the
//     first, and each following line holds address characters only. A line with a space, an empty line or a shorter
//     line ends it, so the words under the address are never joined to it. An address cut by line breaks any other way
//     is not put back together: it does not pass signInLinkOf, and nothing is shown. When the first row is an address
//     by itself and stays one with the lines under it joined, the two readings cannot be told apart and neither is
//     shown (a declared hyperlink, which Claude Code prints, has no such doubt).
//   - An address is taken only once it is finished: something follows it (a line end, another character, or the
//     sequence that closes its hyperlink). An address the output ends on may be half printed, and is not shown.
//   - sinceCommand(output, command): the output from the last time `command` was typed (its echo), or all of it when
//     the echo is not there. The link of an earlier run of the same command in the same terminal is never read as this
//     run's.
//   - atCodePrompt(output): whether the last line printed is Claude's prompt for the code (CODE_PROMPT). The sign-in
//     code is typed only then: typed at a shell prompt it would run as a command and stay in the shell's history.
//   - No browser global, no kit, no core: a terminal Hub reads it the same way.

/** Claude's sign-in pages: exact host, exact path. */
export const SIGN_IN_PAGES: Readonly<Record<string, readonly string[]>> = {
  'claude.com': ['/cai/oauth/authorize'],
  'claude.ai': ['/oauth/authorize'],
};

/** The short form's whole query: one opaque token (Claude Code 2.1 prints `?z-` and 43 such characters). */
export const SHORT_QUERY = /^\?z-[A-Za-z0-9_-]{16,512}$/;

/** The longest address read (Claude's is about 450 characters). */
export const LINK_MAX = 4096;
/** Only the end of a long output is read: the sign-in address is among the last things printed. */
export const OUTPUT_MAX = 262144;

const UNSAFE = /[\u0000-\u0020\u007f-\u009f\u2028\u2029]/;

/** Where the long form sends the code back: Claude's own page that shows it, exact address. */
export const CODE_PAGES: readonly string[] = ['https://platform.claude.com/oauth/code/callback', 'https://console.anthropic.com/oauth/code/callback'];

/** Whether a long form's `redirect_uri` is one of Claude's code pages, or the computer's own loopback (`/callback` on
 *  localhost, any port: Claude Code listens there when it can open a browser itself). */
function returnsToClaude(to: string | null): boolean {
  if (!to || UNSAFE.test(to)) return false;
  if (CODE_PAGES.includes(to)) return true;
  const m = /^http:\/\/localhost:([1-9][0-9]{1,4})\/callback$/.exec(to);
  return m !== null && Number(m[1]) <= 65535;
}

/** The sign-in address when `uri` is one of Claude's own sign-in pages (see the contract), else null. */
export function signInLinkOf(uri: string): string | null {
  if (typeof uri !== 'string' || uri.length === 0 || uri.length > LINK_MAX || UNSAFE.test(uri)) return null;
  let u: URL;
  try {
    u = new URL(uri);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash) return null;
  // The address as written names the host: no backslash, no user part the parser would drop.
  if (!uri.toLowerCase().startsWith(`https://${u.hostname}/`)) return null;
  const paths = Object.hasOwn(SIGN_IN_PAGES, u.hostname) ? SIGN_IN_PAGES[u.hostname] : undefined;
  if (!paths || !paths.includes(u.pathname)) return null;
  if (SHORT_QUERY.test(u.search)) return u.href;
  // The long form: Claude's own sign-in for a code, sent back to one of Claude's own pages (or this computer).
  // No parameter is there twice: a repeated one could mean one thing here and another to the server.
  const names = [...u.searchParams.keys()];
  if (new Set(names).size !== names.length) return null;
  if (!u.searchParams.get('client_id') || !u.searchParams.get('state')) return null;
  if (u.searchParams.get('response_type') !== 'code' || !returnsToClaude(u.searchParams.get('redirect_uri'))) return null;
  return u.href;
}

// A declared hyperlink: its target, then what it shows, up to the sequence that closes it (an OSC 8 with no target).
const OSC8 = /\u001b\]8;[^;\u0007\u001b]*;([^\u0007\u001b]+)(?:\u0007|\u001b\\)([\s\S]*?)\u001b\]8;[^;\u0007\u001b]*;(?:\u0007|\u001b\\)/g;
// OSC and other string sequences (to BEL or ST), CSI, then the two- and three-byte escapes.
const ESCAPES = /\u001b(?:[\]PX^_][^\u0007\u001b]*(?:\u0007|\u001b\\)?|\[[0-?]*[ -/]*[@-~]|[()*+#%][0-~]|[ -~])/g;
const CONTROLS = /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
/** The characters an address is written with (RFC 3986, percent included). */
const ADDRESS_CHARS = "A-Za-z0-9\\-._~:/?#\\[\\]@!$&'()*+,;=%";
const ADDRESS_RUN = new RegExp(`https://[${ADDRESS_CHARS}]*`, 'g');
const ADDRESS_ONLY = new RegExp(`^[${ADDRESS_CHARS}]+$`);

/** The newest sign-in address in a terminal's byte output (see the contract), or null. */
export function signInLinkIn(output: string): string | null {
  if (typeof output !== 'string' || output === '') return null;
  const text = output.length > OUTPUT_MAX ? output.slice(output.length - OUTPUT_MAX) : output;
  let found: string | null = null;
  for (const m of text.matchAll(OSC8)) {
    const target = m[1] ?? '';
    // What the hyperlink shows, as a person reads it: the same address, or the hyperlink is not taken.
    const shown = (m[2] ?? '').replace(ESCAPES, '').replace(CONTROLS, '').replace(/\s+/g, '');
    const link = shown === target ? signInLinkOf(target) : null;
    if (link) found = link;
  }
  if (found) return found;
  // One entry per line as the program wrote it; a carriage return inside a line starts the line again.
  const lines = text.replace(ESCAPES, '').replace(CONTROLS, '').split(/\r*\n|\r/).map((l) => l.replace(/\s+$/, ''));
  const last = lines.length - 1;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] as string;
    for (const m of line.matchAll(ADDRESS_RUN)) {
      let candidate = m[0];
      const toEnd = (m.index ?? 0) + candidate.length === line.length;
      // The output ends on this address: it may be half printed.
      const one = toEnd && i === last ? null : signInLinkOf(candidate);
      let end = i;
      // The address runs to the line's end: it goes on below only as the screen's edge would break it.
      if (toEnd) {
        const width = line.length;
        for (let j = i + 1; j < lines.length; j += 1) {
          const next = lines[j] as string;
          if (next.length > width || !ADDRESS_ONLY.test(next) || candidate.length + next.length > LINK_MAX) break;
          candidate += next;
          end = j;
          if (next.length < width) break;
        }
      }
      const joined = end > i && end < last ? signInLinkOf(candidate) : null;
      // The row alone is an address AND so is the row with the lines under it: either the screen's edge broke one
      // address (the row alone is cut short), or an unrelated line follows a whole one (joined, it is spoiled). The
      // output cannot say which, so neither is shown: a wrong address is worse than none.
      if (one && joined && one !== joined) continue;
      const link = joined ?? one;
      if (link) found = link;
    }
  }
  return found;
}

/** The output from the last time `command` was typed in the terminal (its echo), or all of it (see the contract). */
export function sinceCommand(output: string, command: string): string {
  if (typeof output !== 'string' || !command) return typeof output === 'string' ? output : '';
  const at = output.lastIndexOf(command);
  return at < 0 ? output : output.slice(at + command.length);
}

/** What Claude Code prints when it waits for the sign-in code. */
export const CODE_PROMPT = 'Paste code here if prompted >';

/** The lines a terminal printed, as a person reads them: escape sequences and controls removed, trimmed, no empty one. */
export function printedLines(output: string): string[] {
  const text = output.length > OUTPUT_MAX ? output.slice(output.length - OUTPUT_MAX) : output;
  return text.replace(ESCAPES, '').replace(CONTROLS, '').split(/\r*\n|\r/).map((l) => l.trim()).filter((l) => l !== '');
}

/** Whether the last line the terminal printed is Claude's prompt for the code (see the contract). */
export function atCodePrompt(output: string): boolean {
  if (typeof output !== 'string' || output === '') return false;
  const lines = printedLines(output);
  const line = lines[lines.length - 1];
  return line !== undefined && line.startsWith(CODE_PROMPT);
}
