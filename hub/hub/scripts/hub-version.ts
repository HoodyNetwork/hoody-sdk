// hub-version.ts: the version label of the one-file Hub (hub:build-single). The file names the version of the package
// it ships in (hoody-sdk's package.json, beside hub/), once, in its head, right after the charset meta:
//   <meta name="hoody-hub-version" content="X.Y.Z">
// The file reads it to know its own version (src/standalone/build.ts fileVersion); a Hoody API serving the file reads
// it from the same bytes for the download's name and its public config; the package's publish check holds it against
// the package version. Only X.Y.Z, each part a whole number without a leading zero: anything else (missing, a
// pre-release, a build suffix) refuses the build, so no file ships with a label the others cannot read.
import fs from 'node:fs';

export const VERSION_META = 'hoody-hub-version';
/** The same pattern as src/core/origin.ts hubVersionOf. */
export const HUB_VERSION_RE = /^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/;
const CHARSET_META = '<meta charset="UTF-8">';

/** The `version` of the package.json at `file`, when it is X.Y.Z; else the problem, naming the file. */
export function packageVersion(file: string): { version: string } | { problem: string } {
  let raw: string;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return { problem: `version: ${file} not found` };
  }
  let v: unknown;
  try {
    v = (JSON.parse(raw) as { version?: unknown }).version;
  } catch {
    return { problem: `version: ${file} is not JSON` };
  }
  if (typeof v !== 'string' || !HUB_VERSION_RE.test(v)) return { problem: `version: ${file} names ${JSON.stringify(v ?? null)}, not X.Y.Z` };
  return { version: v };
}

/** `html` with the version meta right after its charset meta; a problem when the page has no charset meta, already
 *  names a version, or `version` is not X.Y.Z. */
export function withVersionMeta(html: string, version: string): { html: string } | { problem: string } {
  if (!HUB_VERSION_RE.test(version)) return { problem: `version: ${JSON.stringify(version)} is not X.Y.Z` };
  if (html.includes(`name="${VERSION_META}"`)) return { problem: 'version: the page already names a version' };
  const at = html.indexOf(CHARSET_META);
  if (at < 0) return { problem: `version: the page has no ${CHARSET_META}` };
  const end = at + CHARSET_META.length;
  return { html: `${html.slice(0, end)}\n  <meta name="${VERSION_META}" content="${version}">${html.slice(end)}` };
}
