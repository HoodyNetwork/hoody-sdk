// The terminal Hub sells no plans: no upgrade link, button or action is offered there.
import type * as Web from './upgrade';

export const useCanUpgradePlan: typeof Web.useCanUpgradePlan = () => false;
export const useUpgrade: typeof Web.useUpgrade = () => null;
export const Upgrade: typeof Web.Upgrade = () => null;
export const UpgradeNear: typeof Web.UpgradeNear = () => null;
// `lead` only changes the web button's look (full size, the accent); there is no button here.
export const UpgradeButton: typeof Web.UpgradeButton = (props) => (props?.lead ? null : null);
