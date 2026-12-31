// Web addresses in the log. The host of a computer's address holds the ids that open it, and what stands behind "?" and "#",
// or before "@", can be a password or a key in any form, which no list of known forms can promise to find (scrub.ts).

/** An address without its host: what a line, a title or a sentence shows. Only the Address fact shows the host, masked. */
export function pathOnly(url: string): string {
  const rest = url.replace(/^(?:https?|wss?):\/\/[^/?#]*/i, '');
  return rest === url || rest.startsWith('/') ? rest : `/${rest}`;
}

/** A path inside a sentence: a long one keeps how it begins and how it ends, for the lines below have it whole. */
export function pathInWords(url: string): string {
  const all = Array.from(pathOnly(url));
  return all.length > 56 ? `${all.slice(0, 30).join('')}…${all.slice(-24).join('')}` : all.join('');
}

/** What a search finds a group of requests by: the path of its template (rules.ts pathTemplate) up to the first part that is written
 *  as :n, :id or [REDACTED], for no stored address holds those. */
export function searchPath(template: string): string {
  const path = pathOnly(template);
  return path && (path.split(/\/:(?:n|id)(?=\/|$)|\[REDACTED\]/)[0] || '/');
}

const GONE = '…';
/** Between two parameters; "\u0026" is how the agent's JSON writes "&". */
const BETWEEN = /(\\u0026|[?#&;])/i;

/** An address to hand on: every value behind "?" and "#" and the user and password before "@" are "…"; names, host and path stay. */
export function blankAddress(url: string): string {
  const at = url.search(/[?#]/);
  const head = (at < 0 ? url : url.slice(0, at)).replace(/^([a-z][a-z0-9+.-]*:)?\/\/[^/]*@/i, (_, scheme: string | undefined) => `${scheme ?? ''}//${GONE}@`);
  if (at < 0) return head;
  return head + url.slice(at).split(BETWEEN).map((part, i) => {
    // The odd ones are the signs between; a part without "=" can itself be the key.
    if (i % 2 || !part) return part;
    const eq = part.indexOf('=');
    return eq < 0 ? GONE : part.slice(0, eq + 1) + (eq + 1 < part.length ? GONE : '');
  }).join('');
}

/** The same for every address inside a text (a program's line, an error): whole ones, paths with "?" or "#", and "?name=value" behind
 *  anything else. A line of JSON stays JSON. */
export function blankText(text: string): string {
  return text
    .replace(/(?:[a-z][a-z0-9+.-]{0,30}:\/\/|(?<![\w/.:\\-])\/(?=[^\s"'<>\\?#]*[?#]))(?:[^\s"'<>\\]|\\u[0-9a-f]{4})*/gi, blankAddress)
    .replace(/((?:[?#&]|\\u0026)[\w.%[\]-]{1,100}=)(?:(?!\\u0026)(?:[^\s"'<>\\&#;]|\\u[0-9a-f]{4}))+/gi, `$1${GONE}`);
}
