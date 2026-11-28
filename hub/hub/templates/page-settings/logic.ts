// Pure functions of the __ID__ page (no React, no I/O): easy to unit-test.
import type { Region, Settings, SettingsDraft } from './data';

export const REGIONS: readonly Region[] = ['eu', 'us', 'asia'];

export function draftOf(s: Settings): SettingsDraft {
  return { name: s.name, region: s.region, emailAlerts: s.emailAlerts };
}

/** Whether the draft differs from what was read (names compared trimmed); the save bar shows while it does, or while an outcome is shown. */
export function isDirty(saved: SettingsDraft, draft: SettingsDraft): boolean {
  return saved.name !== draft.name.trim() || saved.region !== draft.region || saved.emailAlerts !== draft.emailAlerts;
}

/**
 * Whether settings read back are what this save sent: the one proof a save whose answer never came went through. It
 * compares what the API STORES for what was sent. A copied page whose API changes a value as it stores it (folds case,
 * trims, orders a list) puts that same canonical form here, as the API documents it, or proves the save by a version
 * or receipt its answer names. It never loosens the match beyond that: a looser match proves a save that did not happen.
 */
export function sameAsSent(sent: SettingsDraft, read: Settings): boolean {
  return read.name === sent.name && read.region === sent.region && read.emailAlerts === sent.emailAlerts;
}
