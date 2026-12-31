// The Bot settings drawer's last-started save per Bot, kept by whoever holds the saves (the Bot's pane, beside them). Apart
// from SettingsDrawer.tsx so the pane keeps it while the drawer is a lazy chunk.
import { useCallback, useState } from 'react';
import type { SettingsSection } from '../logic';

/** The save a Settings change went through: `save` (Model, Behaviour, Helpers, Voice) or `rules` (Guardrails). */
type LastSave = 'save' | 'rules';
/** The save started last, for one Bot (key and uid): the owner of a refusal the saves hold. Kept by whoever holds the saves, as long as their outcomes live. */
export interface SettingsLastSave {
  bot: string;
  hook: LastSave;
  /** The section whose Save it was: its settled outcome shows there again when the drawer is opened anew. */
  section?: SettingsSection;
  /** Behaviour only: whether it sends another Allow everything than the Bot had. Then the setting is not known until it is read back
   *  (AutoApprove settingsLeaveOpen). */
  allow?: boolean;
}

/** Every Bot's (key and uid) last-started save, by `SettingsLastSave.bot`: the outcomes live per Bot (data.ts useChange keeps
 *  a slot per change id), so their owners do too. A save started on another Bot never replaces this Bot's entry. */
export type SettingsLastSaves = Readonly<Record<string, SettingsLastSave>>;
export const withLastSave = (all: SettingsLastSaves, last: SettingsLastSave): SettingsLastSaves => ({ ...all, [last.bot]: last });
/** The holder's state for `lastSave` / `onSaveStart` (the Bot's pane keeps it beside the saves). */
export function useSettingsLastSaves(): readonly [SettingsLastSaves, (last: SettingsLastSave) => void] {
  const [all, setAll] = useState<SettingsLastSaves>({});
  return [all, useCallback((last: SettingsLastSave) => setAll((was) => withLastSave(was, last)), [])];
}

