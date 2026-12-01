// appStart.ts: the standalone Hub opened from a saved session (boot.ts 'app'), and after a sign-in (entry.tsx shows
// the 'app' start again, by a reload or in place). The Hoody's `hub_file_min` (GET /api/v1/hub/config, one read
// without credentials, bounded by readHubConfig's timeout) is read first; only then does the Hub load.
//
// Contract:
//   - One read of the chosen Hoody only, before any of the Hub loads: the Hub's boot uses the stored session (refresh,
//     signed-in reads, the passcode gate, shortcuts), so a file the Hoody refuses must not start it at all.
//   - Below the floor: `showOld` (OldFile.tsx) shows the out-of-date card; the Hub is never loaded, the session is
//     kept, nothing is purged and nothing else is sent.
//   - No floor (an older Hoody), a floor at or below this build, no answer, a timeout or a failed read: the Hub loads
//     as before. A Hoody that cannot be reached cannot keep a working file shut.
//   - The same answer's `hub_file_version`: when it is higher than this file's own version (build.ts newerFile),
//     `offer` gets it with the download address on the same Hoody, before the Hub loads (the shell's notice reads it).
//     Equal, older, missing or malformed: no offer. It never stops the Hub from loading.
import { HUB_FILE_NAME, type HubConfigRead, type HubFileOffer, type StandaloneApi } from '@core/origin';
import { fileTooOld, fileVersion, newerFile } from './build';

export interface AppStartDeps {
  read: (origin: string) => Promise<HubConfigRead>;
  loadHub: () => Promise<unknown>;
  showOld: (floor: number) => void;
  offer: (offer: HubFileOffer) => void;
  /** This file's own version (build.ts fileVersion); a seam for tests. */
  ownVersion?: () => string | null;
}

/** Where a Hoody answers the one-file Hub as a download. */
export const hubFileAt = (origin: string): string => `${origin}/auth/${HUB_FILE_NAME}`;

/** Reads the floor, then loads the Hub ('hub') or shows the old-file screen ('old'). */
export async function startApp(api: StandaloneApi, deps: AppStartDeps): Promise<'hub' | 'old'> {
  const read = await deps.read(api.origin).then((r) => (r.ok ? r : null), () => null);
  const floor = read && read.fileMin !== null && fileTooOld(read.fileMin) ? read.fileMin : null;
  if (floor !== null) {
    deps.showOld(floor);
    return 'old';
  }
  const newer = read ? newerFile(read.fileVersion, (deps.ownVersion ?? fileVersion)()) : null;
  if (newer !== null) deps.offer({ version: newer, url: hubFileAt(api.origin) });
  await deps.loadHub();
  return 'hub';
}
