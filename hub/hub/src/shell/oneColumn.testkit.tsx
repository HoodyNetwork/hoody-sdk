// For tests of the menu with one column: the one a person's own menu is drawn as. The Hub's own menu (fullShellNav itself) has
// the strip and the panel. A menu of one's own starts from the kit's whole navigation: its four groups in their order.
import { fullNav } from '@kit/theme/v3/documents';
import { fullShellNav, type ShellNav } from './navDoc';
import { Sidebar as Menu, type SidebarProps } from './Sidebar';

export { render } from './menu.testkit';

export const OWN = { ...(fullNav() as unknown as ShellNav) };

export function Sidebar({ nav, ...props }: SidebarProps) {
  return <Menu {...props} nav={nav && nav !== fullShellNav() ? nav : OWN} />;
}
