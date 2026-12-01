import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink: a fixed site leaves its row in the same change,
// and the test that owns the rule fails on a row that is no longer needed (noarg rows excepted: a call that is gone
// passes, so drop its row when convenient). Delete the file when it is empty.
export const allow: PageAllow = {
  'std.deepImport': {
    'parts/CreateDrawer.tsx': true,
  },
  'literal.debt': {
    // RealmsLine 1 = the realm chip button (moved here from Bits.tsx RealmIds): the kit
    // TextButton has no literal prop yet; kept as debt until it does.
    // Bits.tsx 1 = ColourButton: the button holds the colour swatch and its hex code (shown as kept, never recased).
    'parts/Bits.tsx': 1,
    'parts/RealmsLine.tsx': 1,
  },
  'noarg.allowed': {
    'parts/AccessDrawer.tsx': { 'clear.dismiss()': 'parts/runner.ts useRunner (with vars clearVars): frees only the clear its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'parts/NewProject.tsx': { 'create.dismiss()': 'parts/runner.ts useRunner: frees only the send its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'parts/ProjectRulesChange.tsx': { 'r.dismiss()': 'parts/runner.ts useRunner with held opts (vars rulesVarsOf): frees only the send its band shows (vars + that hold token), never core\'s no-argument dismiss; called only when that token is the one Stop tracking was pressed for' },
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/DesktopFrame.tsx': 2, // an existing debt row of the desktop frame
    'parts/Bits.tsx': 1,
    'parts/ComputerCard.tsx': 1,
    'parts/Desktop.tsx': 5,
    // The Access fact's padlock and Permissions link beside its word.
    'parts/Overview.tsx': 3,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/ProjectDrawers.tsx': 1,
    'parts/RealmsLine.tsx': 3,
    'parts/Run.tsx': 2,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 1,
    'parts/ZeroState.tsx': 2,
  },
  'layout.bandsPerSection': {
    'parts/ExitIp.tsx overlay:computers-exit-ip': 1,
  }, // parts/Firewall.tsx overlay:computers-firewall-drawer has no row: the detector counts 0 there
  'layout.cssGap': {
    'parts/ComputerCard.module.css': 5,
    'parts/parts.module.css': 12,
    'snapshots/snapshots.module.css': 1,
  },
  'layout.cssMargin': {
    'parts/ComputerCard.module.css': 2,
    'parts/parts.module.css': 1,
  },
  'layout.cssReach': {
    'parts/ComputerCard.module.css': 3,
    'parts/parts.module.css': 1,
  },
  'layout.cssType': {
    'parts/parts.module.css': 2,
  },
  'layout.explain': {
    'parts/AccessDrawer.tsx': 1,
    'parts/AccessDrawer.tsx overlay:computers-access-confirm': 3,
    'parts/AccessDrawer.tsx overlay:computers-access-project-use': 3,
    'parts/AccessPeople.tsx overlay:computers-access-people-confirm-dialog': 12,
    'parts/AccessPeople.tsx overlay:computers-access-people-remove': 6,
    'parts/AccessProject.tsx': 2,
    'parts/AliasEdit.tsx overlay:computers-alias-edit': 1, // the drawer's subtitle and body text in one region, 223 characters (budget 150)
    'parts/ConnectProxy.tsx': 3,
    'parts/ConnectProxy.tsx overlay:computers-connect-proxy': 7,
    'parts/CreateDrawer.tsx overlay:computers-create': 1,
    'parts/CreateDrawer.tsx overlay:computers-create-kit-off': 2,
    'parts/DomainDrawer.tsx overlay:computers-domain': 7,
    'parts/Drawers.tsx overlay:computers-import': 1,
    'parts/Drawers.tsx overlay:computers-realms': 2,
    'parts/Drawers.tsx overlay:computers-ssh': 1,
    'parts/ExitIp.tsx': 8,
    'parts/ExitIp.tsx overlay:computers-exit-ip': 7,
    'parts/Firewall.tsx': 5,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 2,
    'parts/Firewall.tsx overlay:computers-firewall-drawer': 5,
    'parts/Firewall.tsx overlay:computers-firewall-ni-ask': 4,
    'parts/Overview.tsx': 2,
    'parts/ProjectDrawers.tsx overlay:computers-project': 2,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 15, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ProjectPerms.tsx': 1,
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 3, // permissions tab: the access drawer content is counted in its overlay region
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-from': 1,
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-rename': 1,
    'view.tsx': 2,
    'parts/AccessDrawer.tsx overlay:computers-access': 2, // permissions tab: the access drawer content is counted in its overlay region
    'parts/AccessPeople.tsx overlay:computers-access-people-add': 3, // permissions tab: the access drawer content is counted in its overlay region
    'parts/AccessProject.tsx overlay:computers-access': 4, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ProjectPerms.tsx overlay:computers-access': 2, // permissions tab: the access drawer content is counted in its overlay region
  },
  'layout.explainGap': {
    // The program list maps kit AddressRows (labels and actions only) inside the #connect-links section; allowed because the rows moved here unchanged
    'parts/Connect.tsx': 1,
    'parts/AccessDrawer.tsx overlay:computers-access': 4, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ComputersList.tsx': 1,
    'parts/CreateDrawer.tsx overlay:computers-create': 6,
    'parts/Drawers.tsx overlay:computers-copy': 3,
    'parts/Drawers.tsx overlay:computers-ssh': 1,
    'parts/Env.tsx overlay:computers-env': 1, // the listed variables' SettingRows map over data of unknown size (Env.tsx:172)
    'parts/ExitIp.tsx': 1,
    'parts/ExitIp.tsx overlay:computers-exit-ip': 1,
    'parts/Firewall.tsx': 3,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-1': 1,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 1, // IpAllowlistField readIp is data
    'parts/Firewall.tsx overlay:computers-firewall-cut': 1,
    'parts/Firewall.tsx overlay:computers-firewall-delete': 1,
    'parts/Firewall.tsx overlay:computers-firewall-reset': 1,
    'parts/Overview.tsx': 1,
    'parts/ProjectDrawers.tsx overlay:computers-project-delete': 1,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 2,
    'parts/ProjectPerms.tsx': 2,
    'parts/ProjectRulesChange.tsx overlay:computers-project-rules-confirm': 1,
    'parts/ProjectsView.tsx': 2,
    'parts/Run.tsx overlay:computers-run-confirm': 3,
    'parts/ServerAi.tsx': 8,
    // Server control: one row per API command is a map over the server's list, so its text is an unknown multiple;
    // moved here from ServerDetail.tsx (the Section wrapper moved with it), the drawer's total stays 2.
    'parts/ServerDetail.commands.tsx overlay:computers-server-detail-drawer': 1,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 1,
    'snapshots/SnapshotsTab.tsx': 1,
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-from': 1,
    'snapshots/ZipBackup.tsx': 1,
    'snapshots/ZipBackup.tsx overlay:computers-snapshots-tab-zip-add': 1,
    'view.tsx': 13, // the ⋯ list in the DetailPage menu (read, fail-closed)
    'widget.tsx': 5,
    'parts/Permissions.tsx': 1, // permissions tab: the access drawer content is counted in its overlay region
  },
  'layout.heading': {
    'parts/ComputerCard.tsx': 1,
  },
  'layout.landmark': {
    'parts/ComputerCard.tsx': 1,
    'parts/Elsewhere.tsx': 1,
    'snapshots/ZipBackup.tsx overlay:computers-snapshots-tab-zip-add': 1,
  },
  'layout.legacy': {
    'parts/ConnectProxy.tsx overlay:computers-connect-proxy': 1,
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 1,
    'parts/ServersView.tsx': 1,
  },
  'layout.localChrome': {
    'parts/ComputerCard.tsx': 1,
    'parts/Elsewhere.tsx': 1,
    'snapshots/ZipBackup.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/AccessPeople.tsx': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    'parts/AccessPeople.tsx overlay:computers-access-people-confirm-dialog': 1,
    'parts/AccessPeople.tsx overlay:computers-access-people-remove': 1,
    'parts/Dialogs.tsx overlay:computers-dialogs-delete': 1, // anatomy-wrapper-root-check (until=slot-wrapper-platform): a page-local wrapper in a slot is judged by what it renders
    // a debt row: ConfirmDialog.body gets a raw <span>; a real hit (one site left)
    'parts/Drawers.tsx overlay:computers-copy': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    'parts/Held.tsx': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    'parts/ProjectDrawers.tsx': 3, // anatomy-wrapper-root-check (until=slot-wrapper-platform): a raw <span> with a Button in ConfirmDialog.body (:227)
    // Bits.tsx 4: Popover.trigger of MoreRealms (Tooltip + Popover on tap, as kit IpInfo) and OutsideTag,
    // plus two older; allowed while the kit slot table lacks Popover.trigger.
    'parts/Bits.tsx': 4,
    'parts/ComputerCard.tsx': 1,
    'parts/ComputersList.tsx': 12,
    'parts/Connect.tsx': 2,
    'parts/CreateDrawer.tsx overlay:computers-create': 1, // slot-direct-fail-closed (until=slot-direct-platform): a value written directly in a slot that takes no text must be one the check can read
    'parts/Desktop.tsx': 6,
    'parts/Firewall.tsx': 2, // slot-direct-fail-closed (until=slot-direct-platform): 1 -> 2, a value written directly in a slot that takes no text must be one the check can read
    'parts/Overview.tsx': 2,
    'parts/Ports.tsx': 8, // slot-direct-fail-closed (until=slot-direct-platform): 7 -> 8, a value written directly in a slot that takes no text must be one the check can read
    'parts/Programs.tsx': 8,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 1,
    'parts/ProjectPerms.tsx': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    // anatomy-wrapper-root-check (until=slot-wrapper-platform): a page-local wrapper in a slot is judged by what it renders
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 1,
    'parts/ProjectPick.tsx': 1,
    'parts/ProjectRulesChange.tsx overlay:computers-project-rules-confirm': 1,
    'parts/ProjectsView.tsx': 5,
    'parts/RealmsLine.tsx': 1,
    'parts/Run.tsx': 1,
    'parts/Run.tsx overlay:computers-run-confirm': 1,
    'parts/ServerDetail.commands.tsx overlay:computers-server-detail-drawer': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    'parts/ServersView.tsx': 11,
    'parts/ZeroState.tsx': 1,
    'parts/ZeroState.tsx overlay:computers-zero-state-held-dismiss': 1,
    'snapshots/ZipBackup.tsx': 2, // anatomy-wrapper-root-check (until=slot-wrapper-store): a page-local wrapper in a slot is judged by what it renders
  },
  'layout.state': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/AccessDrawer.tsx': 3,
    'parts/Desktop.tsx': 2,
    'parts/Env.tsx overlay:computers-env': 2, // the drawer's own Skeleton and ErrorState for the variables read (Env.tsx:162, :164): a drawer holds no Section state
    'parts/ExitIp.tsx': 2,
    'parts/Firewall.tsx': 2,
    'parts/Overview.tsx': 4,
    'parts/Ports.tsx': 1, // a DataTable's own empty state in a Section that takes a state
    'parts/Programs.tsx': 3,
    'parts/ProjectPerms.tsx': 1,
    'parts/ProjectPick.tsx': 1,
    'parts/ProjectRulesChange.tsx': 1,
    'parts/ProjectsView.tsx': 1,
    'parts/RealmsLine.tsx': 1,
    'parts/ServersView.tsx': 1,
    // The web placeholder while the first setup read is out, moved here from ZeroState.tsx (ZeroBits.term.tsx draws a
    // status line instead). ZeroState.tsx's 5 now count the ErrorState of a failed setup read in its place. The zero
    // state is the whole page, so no Section holds its state.
    'parts/ZeroBits.tsx': 1,
    'parts/ZeroState.tsx': 5,
    'view.tsx': 2,
    // the ErrorState for an unreadable list. The kit Widget
    // frame is Home's (pages/home/view.tsx), not visible from widget.tsx, so its Skeleton, ErrorState and EmptyState read
    // as outside a Widget, as in the Bots and Billing widgets.
    'widget.tsx': 3,
  },
  'layout.text': {
    'parts/DesktopFrame.tsx': 2, // an existing debt row of the desktop frame
    'parts/AccessDrawer.tsx': 1,
    'parts/AccessPeople.tsx overlay:computers-access-people-confirm-dialog': 2,
    'parts/AccessPeople.tsx overlay:computers-access-people-remove': 4,
    'parts/Bits.tsx': 6,
    'parts/ComputerCard.tsx': 11,
    'parts/ComputersList.tsx': 5,
    'parts/Desktop.tsx': 6,
    'parts/ExitIp.tsx': 17,
    'parts/Firewall.tsx': 1,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 1,
    'parts/Overview.tsx': 2,
    'parts/Ports.tsx': 4,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/Programs.tsx': 6,
    'parts/ProjectDrawers.tsx': 3,
    'parts/ProjectPeople.tsx': 4,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 3,
    'parts/ProjectPick.tsx': 1,
    'parts/ProjectsView.tsx': 9,
    'parts/RealmsLine.tsx': 4,
    'parts/Run.tsx': 7,
    'parts/Run.tsx overlay:computers-run-confirm': 1,
    'parts/ServerAi.tsx': 3,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 4,
    'parts/ServersView.tsx': 6,
    'parts/ZeroState.tsx overlay:computers-zero-state-held-dismiss': 1,
    'widget.tsx': 3,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    'parts/ComputersList.tsx': 1,
    // The toolbar's ⋯ Stop (a live desktop) and the banners' Stop (a desktop that may still be open) never show together:
    // one handler, two exclusive phases.
    'parts/Desktop.tsx': 1,
    'parts/Programs.tsx': 1,
  },
  'ui.computerList': {
    'parts/ComputersList.tsx': 1,
    'parts/Drawers.tsx overlay:computers-import': 1,
  },
  'ui.folderField': {
    'snapshots/ZipBackup.tsx overlay:computers-snapshots-tab-zip-add': 1,
  },
  'ui.kitClass': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/Bits.tsx': 3,
    'parts/ComputerCard.tsx': 5,
    'parts/Elsewhere.tsx': 1,
    'parts/Overview.tsx': 1,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/RealmsLine.tsx': 4,
  },
  'ui.nativeTitle': {
    'parts/Bits.tsx': 1,
    'parts/ComputerCard.tsx': 4,
    'parts/ComputersList.tsx': 1,
    'parts/Overview.tsx': 1,
    'parts/Programs.tsx': 2,
    'parts/ServerAi.tsx': 1,
    'parts/ServersView.tsx': 1,
  },
  'ui.pageLook': {
    'parts/ComputerCard.module.css': 47,
    'parts/Firewall.module.css': 2,
    'parts/Network.module.css': 21,
    'parts/parts.module.css': 87,
  },
  'ui.rawControl': {
    'parts/Overview.tsx': 1,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/ProjectPeople.tsx': 1,
  },
  // ui:end
};
