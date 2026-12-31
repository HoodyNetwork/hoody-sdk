import type * as Web from './MoreSettings';
import { Stack } from '../layouts/Stack';
import { Disclosure } from '../controls/Disclosure';
import { useSettingsFold } from './settingsFold';

export type { MoreSettingsProps } from './MoreSettings';

export const MoreSettings: typeof Web.MoreSettings = ({ title, description, mustSee = false, startOpen = false, children }) => {
  const { open, setOpen } = useSettingsFold(children, startOpen);
  return <Disclosure title={title} description={description} isExpanded={open || mustSee}onExpandedChange={setOpen}><Stack>{children}</Stack></Disclosure>;
};
