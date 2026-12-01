// build.ts: the one-file Hub's own build number, held against the `hub_file_min` a Hoody answers on
// GET /api/v1/hub/config (core/origin.ts readHubConfig), and its own version, held against the `hub_file_version`
// the same answer names.
//
// Contract:
//   - HUB_FILE_BUILD is a whole number that only grows. Raise it in a release whose file a Hoody must be able to tell
//     apart from older files; a Hoody then raises its `hub_file_min` floor to it when an API change breaks older files.
//   - fileTooOld is true only when the Hoody named a floor above this build. No floor (an older Hoody, a malformed
//     value, no answer) never refuses: the check tells the person to get the current file before signing in; it is not
//     a security boundary, and nothing is downloaded for them.
//   - The file's version is the one its build wrote into its head (`<meta name="hoody-hub-version" content="X.Y.Z">`,
//     hub:build-single): read from the page, never baked into the bundle. A page without it (a test, a build that
//     predates it) has none.
//   - newerFile is the offered version only when both are X.Y.Z and the offer is higher, part by part as numbers.
//     Equal, older, missing or malformed: null. It only asks the person whether they want the newer file; it never
//     refuses anything.
import { hubVersionOf } from '@core/origin';

export const HUB_FILE_BUILD = 1;

export function fileTooOld(fileMin: number | null, build: number = HUB_FILE_BUILD): boolean {
  return fileMin !== null && build < fileMin;
}

/** The name of the meta the one-file build writes its version into. */
export const VERSION_META = 'hoody-hub-version';

/** This file's own version (X.Y.Z), or null when the page names none or names one that is not X.Y.Z. */
export function fileVersion(doc: Document | null = typeof document === 'undefined' ? null : document): string | null {
  try {
    return hubVersionOf(doc?.querySelector(`meta[name="${VERSION_META}"]`)?.getAttribute('content'));
  } catch {
    return null;
  }
}

/** `offer` when it is a higher X.Y.Z than `own`, else null. */
export function newerFile(offer: string | null | undefined, own: string | null): string | null {
  const a = hubVersionOf(offer);
  const b = hubVersionOf(own);
  if (a === null || b === null) return null;
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i]! !== pb[i]!) return pa[i]! > pb[i]! ? a : null;
  }
  return null;
}
