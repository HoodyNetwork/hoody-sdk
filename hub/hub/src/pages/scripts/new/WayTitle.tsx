// The title line of a way to start ("How to start"). The web shows each way's own icon: its card's outline says which
// one is picked. A terminal draws no such outline, so its sibling shows the choice itself.
import { Icon, type IconName } from '@kit';

export function WayTitle({ icon, title }: { readonly icon: IconName; readonly title: string; readonly on: boolean }) {
  return <><Icon name={icon} size="sm" /> {title}</>;
}
