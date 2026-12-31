// Terminal SettingsForm: a group is a card there already (SettingGroup.term.tsx), so the form only sets them apart.
import type * as Web from './SettingsForm';
import { Stack } from '../layouts/Stack';

export type { SettingsFormProps } from './SettingsForm';

/** Terminal SettingsForm — lay out a page of settings as groups of like rows. */
export const SettingsForm: typeof Web.SettingsForm = ({ children }) => <Stack>{children}</Stack>;
