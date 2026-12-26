// The agent's own reason for a Run it refused. The agent's contract for POST /todos/:id/run: when the run cannot start it
// answers 409 `run_refused`, and its message says why (the TODO waits for an answer, it is in review, …). Every other code
// says nothing a person can act on, so the page keeps its own sentence for it.

type Rec = Record<string, unknown>;
const rec = (x: unknown): Rec | null => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Rec) : null);

const CODE = 'run_refused';

/** The words of a `run_refused` answer as the agent wrote them (outside text: clean it before it is shown); null for any other
 *  refusal, and when the answer gave no words. The agent writes them in `message` or, beside a `code`, in `error`. */
export function refusedWhy(refusal: { code: string; status: number; error?: unknown } | null): string | null {
  if (!refusal || refusal.status !== 409 || refusal.code !== CODE) return null;
  const body = rec(rec(refusal.error)?.data);
  for (const said of [body?.message, body?.error]) {
    if (typeof said !== 'string') continue;
    const words = said.trim();
    if (words !== '' && words !== CODE) return words;
  }
  return null;
}

const HIDDEN = '[hidden]';
/** A value in quotes, the quotes of a JSON text inside another text (`\"`) included. */
const QUOTED = String.raw`\\+"(?:(?!\\+").)*(?:\\+")?|"[^"]*"?|'[^']*'?`;
const VALUE = String.raw`(?:${QUOTED}|[^\s"',;&]+)`;
/** What stands between a name and its value: `=`, `: `, `": `. */
const IS = String.raw`\\*["']?\s*[:=]\s*`;
/** A name begins here: a name right after a slash is a part of a path. The backslash of `\"name\"` belongs to its quote. */
const NAME = String.raw`(?<![\w/.\\-])(?:--)?[\w.-]{0,60}?`;

/** A header whose whole value signs somebody in, however many parts it has (`Digest username=…, response=…`, `a=1; b=2`): in quotes up to
 *  the quote's end, otherwise to the end of the line. */
const HEADER = String.raw`(?:authorization|cookie)`;
const HEADER_IN_QUOTES = new RegExp(String.raw`((["'])(?:[\w-]{0,40}-)?${HEADER}\s*[:=]\s*)(?:\\.|(?!\2).)+`, 'gi');
const HEADER_QUOTED = new RegExp(String.raw`(\b${HEADER}${IS})(?:${QUOTED})`, 'gi');
const HEADER_REST = new RegExp(String.raw`(\b${HEADER}\s*[:=]\s*)(?![\s"'\\]|\[hidden\]).+`, 'gi');
/** The scheme without its header: only before a long value with a digit in it, so "basic plan" and "bearer token" stay. */
const SCHEME = /\b(bearer|basic)(\s+)(?=[^\s"',;]*\d)[^\s"',;]{8,}/gi;

/** A password may hold a space, a comma, `;` or `&`, so without quotes nothing tells where it ends: the rest of the line goes. In an
 *  address the next `&` ends it, and after `--name ` the next space. */
const PASSWORD = String.raw`(?:pass(?:word|wd|phrase)s?|pwd|(?<!by|com|tres|sur)pass)`;
const PASSWORD_REST = new RegExp(String.raw`(${NAME}${PASSWORD}\s*[:=]\s*)(?![\s"'\\]|\[hidden\]).+`, 'gi');
/** `name=value`, `name: value`, `"name": "value"` and `--name value`, where the name ends in a credential's word, or in one and a word that
 *  still means the value (`SECRET_KEY_BASE`). `max_tokens: 5` and `token_file=…` end in another word. */
const CREDENTIAL = String.raw`(?:(?:(?:api|access|secret|private|session|signing|encryption|master|auth|service|account|shared|license|ssh)[_-]?key|secret|token|${PASSWORD})(?:[_-](?:base|value|hash|data|string|b64|base64|old|new|\d{1,3}))?)`;
const NAMED = new RegExp(String.raw`(${NAME}${CREDENTIAL}(?:${IS}|(?<=--[\w.-]{0,80})\s+))${VALUE}`, 'gi');
/** Words that are a credential's name only right before `=` or in quotes: "auth: not signed in" is a sentence. */
const SHORT = String.raw`(?:auth|credentials?|creds?|sig|signature|jwt|otp|passcode|session[_-]?id|(?<![a-z])pin)`;
const NAMED_SHORT = new RegExp(String.raw`(${NAME}${SHORT}(?:\s*=\s*|\\*["']\s*[:=]\s*))${VALUE}`, 'gi');
/** A setting's name in capitals that ends in `_KEY`: `OPENAI_KEY=…`, `STRIPE_KEY: …`. In small letters `sort_key` and `cache_key` are no secret. */
const CAPITALS_KEY = new RegExp(String.raw`((?<![\w/.\\-])[A-Z][A-Z0-9_]{0,60}_KEY${IS})${VALUE}`, 'g');
/** The parts of an address after `?` that let somebody in. */
const QUERY = /([?&#](?:[\w.-]{0,40}[_-])?(?:key|sig|signature|code|auth|session|sid|ticket|pass|password|pwd)=)[^\s&#"']+/gi;
/** Who signs in, in an address. On the web the part before the colon can be the key itself; elsewhere it is a name. */
const WEB_USER = /(\bhttps?:\/\/)[^\s/"']+(?=@)/gi;
const USER = /(\b[a-z][a-z0-9+.-]{0,20}:\/\/)(?!\[hidden\])[^\s/:@"']+(?=@)/gi;
const USER_PASSWORD = /(\b[a-z][a-z0-9+.-]{0,20}:\/\/[^\s/:@]*:)[^\s/]+(?=@)/gi;
/** curl's `-u name:password`; the key can be either part. */
const USER_OPTION = /((?<!\S)(?:-u\s*|--(?:proxy-)?user(?:\s+|=)))(?:"[^"]*"?|'[^']*'?|[^\s"']*:[^\s"']*)/gi;

const ORDER: ReadonlyArray<readonly [RegExp, string]> = [
  [WEB_USER, `$1${HIDDEN}`], [USER, `$1${HIDDEN}`], [USER_PASSWORD, `$1${HIDDEN}`], [QUERY, `$1${HIDDEN}`],
  [HEADER_IN_QUOTES, `$1${HIDDEN}`], [HEADER_QUOTED, `$1${HIDDEN}`], [HEADER_REST, `$1${HIDDEN}`], [SCHEME, `$1$2${HIDDEN}`],
  [USER_OPTION, `$1${HIDDEN}`], [PASSWORD_REST, `$1${HIDDEN}`], [NAMED, `$1${HIDDEN}`], [NAMED_SHORT, `$1${HIDDEN}`], [CAPITALS_KEY, `$1${HIDDEN}`],
];

/** The value after a credential's name, hidden whatever its shape (scrubSecrets knows a key only by its shape). Names, paths and the
 *  rest of the sentence stay where it is clear that the value has ended. For one cleaned line. */
export const hideNamedValues = (line: string): string => ORDER.reduce((x, [what, to]) => x.replace(what, to), line);
