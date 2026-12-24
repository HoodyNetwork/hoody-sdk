// Hoody's own public places outside the Hub, one constant each for the whole shell: the top bar's two quiet marks and
// their rows in the account menu (SocialLinks.tsx), and the one-file Hub's dialog (install/HubFile.tsx).
import type { IconName } from '@kit/icons';

/** The public repository of the Hoody SDK, where the Hub's source ships too. */
export const HUB_REPO = 'https://github.com/HoodyNetwork/hoody-sdk';
/** Hoody's account on X. */
export const HOODY_X = 'https://x.com/Hoody_AI';

/** The two outside links, in the order they are drawn; `label` is a key of shell/strings.en.json. */
export const SOCIAL = [
  { id: 'x', href: HOODY_X, icon: 'x-com', label: 'social.x' },
  { id: 'github', href: HUB_REPO, icon: 'github', label: 'social.github' },
] as const satisfies readonly { id: string; href: string; icon: IconName; label: string }[];
