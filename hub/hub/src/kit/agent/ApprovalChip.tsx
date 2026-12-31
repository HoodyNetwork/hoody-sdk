// ApprovalChip: what an agent or a Bot may do without asking, as it stands in every message box of the Hub. One sign and one place for it:
// the state in words, a warning sign while everything is allowed, a lock while it asks, and a menu that explains and changes it. It holds no state
// and decides nothing: the words, the choices and what they do are the host's (kit ApprovalMode for a chat, the AI panel's PanelMode, a
// Bot's BotAllow, a new chat's own list).
//   - The state is never a sign alone where there is room for its words. Only the box takes them away (kit/chat/rowFit.ts), and the button's
//     name and tooltip say them then.
import { Button } from '../controls/Button';
import { ActionMenu } from '../overlays/Menu';
import type { MenuList } from '../overlays/Menu.model';

export interface ApprovalChipProps {
  /** The menu's name. */
  label: string;
  items: MenuList;
  /** The state in words. */
  words: string;
  /** The button's whole name, with its state ("Approvals: Ask when needed"). */
  name: string;
  /** Everything is allowed, or it cannot be told: the warning sign. */
  warn: boolean;
  busy?: boolean;
  /** The state for the page's own checks (data-approval-mode). */
  state: string;
}

/** The control that says whether an agent asks first, and opens the choice. */
export function ApprovalChip({ label, items, words, name, warn, busy = false, state }: ApprovalChipProps) {
  return (
    <ActionMenu
      label={label}
      placement="top start"
      items={items}
      trigger={<Button variant="ghost" size="sm" icon={warn ? 'warn' : 'lock'} literal shrink nameTooltip busy={busy} aria-label={name} data-approval-mode={state}>{words}</Button>}
    />
  );
}
