// SettingsForm: the one form of a page of settings, around SettingGroup, SettingRow, SettingSwitch and MoreSettings.
//
// Order on the page: its title and one sentence (AnatomySection), then this form with
//   - SettingGroup title="…": a frame with a short name over it. Every row in it reads the same way: the name and one short
//     explanation at the start, the control or the value at the end, always on the same edge.
//   - SettingRow below: a control that needs the whole width (a text of several lines, a list) stands under its name.
//   - SettingRow dependent: a row that only counts because of the one above it. Render it only while it applies.
//   - a value nobody can change here is plain words as the row's child, never a disabled field; `info` explains it.
//   - MoreSettings, last: what only experts need, one folded group. It opens by itself for a field that keeps Save off.
// It looks the same on a page, in a card and in a window. Narrow, a field goes under its name; a switch stays at the end.
import type { ReactNode } from 'react';
import { SettingsFormContext } from './SettingsForm.context';
import s from './SettingsForm.module.css';

export interface SettingsFormProps {
  /** SettingGroups, a list of models, at most one MoreSettings at the end. */
  children: ReactNode;
}

/** Lay out a page of settings as framed groups of like rows. */
export function SettingsForm({ children }: SettingsFormProps) {
  return (
    <SettingsFormContext.Provider value="form">
      <div className={s.form} data-settings-form="">{children}</div>
    </SettingsFormContext.Provider>
  );
}
