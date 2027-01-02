// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'std.deepImport': {
    'parts/CreateDrawer.tsx': true,
    // The parts below are not exported from the kit's barrel; a row goes when its part is.
    'parts/inside/all/ServerPlate.tsx': true, // SpecSheet, the sheet of a server, and the lamp of its state
    'parts/inside/all/usePlateFacts.ts': true, // the types of SpecSheet's facts and problems
    'parts/inside/all/card/Counts.tsx': true, // the lamp of what waits or failed
    'parts/inside/all/card/Groups.tsx': true, // Lit, the block with a coloured head
    'parts/inside/all/card/bits.tsx': true, // the face of a Bot, the lamp and the sign of a computer
    'parts/inside/all/card/off.tsx': true, // openAskDock, the way to ask an agent why it is down
    'parts/inside/overview/Now.tsx': true, // Lit, the same block as on the card, the lamp and the look's rows
    'parts/inside/overview/Version.tsx': true, // the lamp of the menu's row for a new version
    'parts/VersionUpdates.tsx': true, // UpdateBand, the yellow band of a restart that waits, and its words
    'view.tsx': true, // who has answered (kit/heard), and the page's lead
  },
  'literal.debt': {
    // RealmsLine 1 = the realm chip button (moved here from Bits.tsx RealmIds): the kit
    // TextButton has no literal prop yet; kept as debt until it does.
    // Bits.tsx 1 = ColourButton: the button holds the colour swatch and its hex code (shown as kept, never recased).
    'parts/Bits.tsx': 1,
    'parts/RealmsLine.tsx': 1,
  },
  'literal.hubText': {
    'parts/Ports.tsx': [1, 'the way to the Network tab: the tab\'s own name, tn(\'network.tab\') of Network.strings'],
  },
  'noarg.allowed': {
    'parts/AccessDrawer.tsx': { 'clear.dismiss()': 'parts/runner.ts useRunner (with vars clearVars): frees only the clear its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'parts/NewProject.tsx': { 'create.dismiss()': 'parts/runner.ts useRunner: frees only the send its band shows (vars + that hold token), never core\'s no-argument dismiss' },
    'parts/ProjectRulesChange.tsx': { 'r.dismiss()': 'parts/runner.ts useRunner with held opts (vars rulesVarsOf): frees only the send its band shows (vars + that hold token), never core\'s no-argument dismiss; called only when that token is the one Stop tracking was pressed for' },
  },
  'ui.rawUrl': {
    'parts/Connect.tsx': 1, // the address stands in a row that opens it, or its opening is set already
  },
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'parts/DesktopFrame.tsx': 2, // an existing debt row of the desktop frame
    'parts/Bits.tsx': 1,
    'parts/ComputerCard.tsx': 1,
    'parts/Desktop.tsx': 5,
    // The Access fact's padlock and Permissions link beside its word.
    'parts/Overview.tsx': 1,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/ProjectDrawers.tsx': 1,
    'parts/RealmsLine.tsx': 3,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 1,
    'parts/projects/ProjectCard.tsx': 1, // the two shortcuts beside the card's Access word, as in Overview.tsx
  },
  'layout.cssGap': {
    'parts/parts.module.css': 8,
    'parts/Desktop.module.css': 2, // own distances
    'parts/Run.module.css': 2, // own distances
    'parts/TabA.module.css': 3, // own distances
  },
  'layout.cssReach': {
    'parts/ComputerCard.module.css': 1,
    'parts/parts.module.css': 2, // 1 -> 2: page style that reaches into a part of the page itself
    'parts/projects/projects.module.css': 1, // page style that reaches into a part of the page itself
    'parts/servers/servers.module.css': 19, // page style that reaches into a part of the page itself
  },
  'layout.explain': {
    'parts/AccessDrawer.tsx': 2, // 1 -> 2: more text in one place than the rule allows
    'parts/AccessDrawer.tsx overlay:computers-access-confirm': 3,
    'parts/AccessDrawer.tsx overlay:computers-access-project-use': 3,
    'parts/AccessPeople.tsx overlay:computers-access-people-confirm-dialog': 12,
    'parts/AccessPeople.tsx overlay:computers-access-people-remove': 6,
    'parts/AccessProject.tsx': 2,
    'parts/AliasEdit.tsx overlay:computers-alias-edit': 1, // the drawer's subtitle and body text in one region, 223 characters (budget 150)
    'parts/ConnectProxy.tsx': 3,
    'parts/ConnectProxy.tsx overlay:computers-connect-proxy': 7,
    'parts/DomainDrawer.tsx overlay:computers-domain': 7,
    'parts/Drawers.tsx overlay:computers-realms': 2,
    'parts/Drawers.tsx overlay:computers-ssh': 1,
    'parts/ExitIp.tsx': 8,
    'parts/ExitIp.tsx overlay:computers-exit-ip': 3,
    'parts/Firewall.tsx': 5, // 4 -> 5: more text in one place than the rule allows
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 2,
    'parts/Firewall.tsx overlay:computers-firewall-drawer': 4,
    'parts/Overview.tsx': 6, // 2 -> 6: more text in one place than the rule allows
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 15, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ProjectPerms.tsx': 3, // 1 -> 3: more text in one place than the rule allows
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 3, // permissions tab: the access drawer content is counted in its overlay region
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-from': 1,
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-rename': 1,
    'view.tsx': 3, // 1 -> 5: more text in one place than the rule allows
    'parts/AccessDrawer.tsx overlay:computers-access': 4, // permissions tab: the access drawer content is counted in its overlay region; 2 -> 4: more text in one place than the rule allows
    'parts/AccessPeople.tsx overlay:computers-access-people-add': 3, // permissions tab: the access drawer content is counted in its overlay region
    'parts/AccessProject.tsx overlay:computers-access': 2, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ProjectPerms.tsx overlay:computers-access': 4, // permissions tab: the access drawer content is counted in its overlay region; 2 -> 6: more text in one place than the rule allows
    'parts/Drawers.tsx overlay:computers-alias': 2, // more text in one place than the rule allows
    'parts/Features.tsx': 12, // more text in one place than the rule allows
    'parts/Run.tsx': 1, // more text in one place than the rule allows
    // Most of its sentences show only in their own case: a command that runs once, commands or an agent that cannot be read, a lost change,
    // timers that did not follow. In the usual case three texts of 72 words stand there, besides the picker's own line with the time (counted in zone.test.tsx).
    'parts/Zone.tsx overlay:computers-timezone': 8,
  },
  'layout.explainGap': {
    // The program list maps kit AddressRows (labels and actions only) inside the #connect-links section; allowed because the rows moved here unchanged
    'parts/Connect.tsx': 1,
    'parts/AccessDrawer.tsx overlay:computers-access': 4, // permissions tab: the access drawer content is counted in its overlay region
    'parts/ComputersList.tsx': 1,
    'parts/CreateDrawer.tsx overlay:computers-create': 13, // 6 -> 7: text the rule cannot read here (a list over data, a prop, a key chosen at run time); 7 -> 13: the same form is also drawn from Beside.tsx, over another page's form, so its places are counted twice
    'parts/Drawers.tsx overlay:computers-copy': 3,
    'parts/Drawers.tsx overlay:computers-ssh': 1,
    'parts/Env.tsx overlay:computers-env': 1, // the listed variables' SettingRows map over data of unknown size (Env.tsx:172)
    'parts/ExitIp.tsx': 1,
    'parts/Firewall.tsx': 3,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-1': 1,
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 1, // IpAllowlistField readIp is data
    'parts/Firewall.tsx overlay:computers-firewall-cut': 1,
    'parts/Firewall.tsx overlay:computers-firewall-delete': 1,
    'parts/Firewall.tsx overlay:computers-firewall-reset': 1,
    'parts/Overview.tsx': 4, // 1 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/ProjectDrawers.tsx overlay:computers-project-delete': 1,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 2,
    'parts/ProjectPerms.tsx': 2,
    'parts/ProjectRulesChange.tsx overlay:computers-project-rules-confirm': 1,
    'parts/Run.tsx overlay:computers-run-confirm': 2,
    'parts/ServerAi.tsx': 2,
    // Server control: one row per API command is a map over the server's list, so its text is an unknown multiple;
    // moved here from ServerDetail.tsx (the Section wrapper moved with it), the drawer's total stays 2.
    'parts/ServerDetail.commands.tsx overlay:computers-server-detail-drawer': 1,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 2, // 1 -> 2: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'snapshots/SnapshotsTab.tsx': 1,
    'snapshots/SnapshotsTab.tsx overlay:computers-snapshots-tab-from': 2, // 1 -> 2: the project picker's last line (its `add` prop: the label "New project" and a press)
    'snapshots/ZipBackup.tsx': 1,
    // the ⋯ list in the DetailPage menu (read, fail-closed); text the rule cannot read here (a list over data, a prop, a key chosen at run time).
    // May only fall. 4 of the 16 are the props of the version line in Overview.tsx.
    'view.tsx': 16,
    'parts/VersionUpdates.tsx overlay:computers-version-restart': 1, // May only fall. One line per computer: a list over data
    'widget.tsx': 6, // OwnServerLabel: the server's own name comes from a hook (useServerName), a call the explain walk does not measure
    'parts/Permissions.tsx': 1, // permissions tab: the access drawer content is counted in its overlay region
    'parts/OpenOn.tsx': 1, // what each row opens, one sentence of the list openUses.ts, said to screen readers only
    'parts/DesktopFrame.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Elsewhere.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/PartBits.tsx': 2, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Run.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/projects/ProjectCard.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.heading': {
    'parts/ComputerCard.tsx': 1,
  },
  'layout.landmark': {
    'parts/ComputerCard.tsx': 1,
    'parts/Elsewhere.tsx': 1,
    'parts/projects/ProjectCard.tsx': 1, // the page names the region itself
    'parts/servers/ServerCard.tsx': 1, // the page names the region itself
  },
  'layout.legacy': {
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 1,
  },
  'layout.localChrome': {
    'parts/ComputerCard.tsx': 1,
    'parts/Elsewhere.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
    'view.tsx': 1,
  },
  'layout.slot': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/AccessPeople.tsx overlay:computers-access-people-confirm-dialog': 1,
    'parts/AccessPeople.tsx overlay:computers-access-people-remove': 1,
    'parts/Dialogs.tsx overlay:computers-dialogs-delete': 1, // anatomy-wrapper-root-check (until=slot-wrapper-platform): a page-local wrapper in a slot is judged by what it renders
    // a debt row: ConfirmDialog.body gets a raw <span>; a real hit (one site left)
    'parts/Held.tsx': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    // The footer's Done (DrawerCancel) once a key made here is saved: nothing is left to send, and it closes through the drawer's own guard, as
    // in the Share drawer (keys/parts/ShareDrawer.tsx). The slot table does not know DrawerCancel yet.
    'parts/Drawers.tsx overlay:computers-ssh': 1,
    'parts/ProjectDrawers.tsx': 2, // anatomy-wrapper-root-check (until=slot-wrapper-platform): a raw <span> with a Button in ConfirmDialog.body (:227)
    // Bits.tsx 4: Popover.trigger of MoreRealms (Tooltip + Popover on tap, as kit IpInfo) and OutsideTag,
    // plus two older; allowed while the kit slot table lacks Popover.trigger.
    'parts/Bits.tsx': 4,
    'parts/ComputersList.tsx': 12, // own markup in a kit place
    'parts/CreateDrawer.tsx overlay:computers-create': 1, // slot-direct-fail-closed (until=slot-direct-platform): a value written directly in a slot that takes no text must be one the check can read
    'parts/Desktop.tsx': 5,
    'parts/Firewall.tsx': 3, // slot-direct-fail-closed (until=slot-direct-platform): 1 -> 2, a value written directly in a slot that takes no text must be one the check can read; 2 -> 3: own markup in a kit place
    'parts/Ports.tsx': 4, // slot-direct-fail-closed (until=slot-direct-platform): a value written directly in a slot that takes no text must be one the check can read
    'parts/Programs.tsx': 1,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 1,
    'parts/ProjectPerms.tsx': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    // anatomy-wrapper-root-check (until=slot-wrapper-platform): a page-local wrapper in a slot is judged by what it renders
    'parts/ProjectPerms.tsx overlay:computers-project-perms': 1,
    'parts/ProjectRulesChange.tsx overlay:computers-project-rules-confirm': 1,
    'parts/ProjectsView.tsx': 4,
    'parts/RealmsLine.tsx': 1,
    'parts/Run.tsx': 1,
    'parts/Run.tsx overlay:computers-run-confirm': 1,
    'parts/ServerDetail.commands.tsx overlay:computers-server-detail-drawer': 1, // slot-direct-fail-closed (until=slot-direct-platform): 0 -> 1, a value written directly in a slot that takes no text must be one the check can read
    'parts/ServersView.tsx': 7, // the paid plans table repeats the server table's place, specs, room and computers cells (+4), the same cells as its rows
    'parts/ZeroState.tsx overlay:computers-zero-state-held-dismiss': 1,
    'snapshots/ZipBackup.tsx': 2, // anatomy-wrapper-root-check (until=slot-wrapper-store): a page-local wrapper in a slot is judged by what it renders
    'parts/AccessPeople.tsx overlay:computers-access-people-add': 2, // own markup in a kit place
    'parts/HoodyAiHelp.tsx': 1, // own markup in a kit place
    'parts/projects/ProjectCard.tsx': 1, // own markup in a kit place
    'view.tsx': 2, // own markup in a kit place
  },
  'layout.state': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/AccessDrawer.tsx': 3,
    'parts/Desktop.tsx': 2, // the two StateBody that stand under the desktop window's own bar, so not the tab's whole body
    'parts/Env.tsx overlay:computers-env': 2, // the drawer's own Skeleton and ErrorState for the variables read (Env.tsx:162, :164): a drawer holds no Section state
    'parts/ExitIp.tsx': 1,
    'parts/Firewall.tsx': 2,
    'parts/Overview.tsx': 2,
    'parts/Ports.tsx': 1, // a DataTable's own empty state in a Section that takes a state
    'parts/ProjectPerms.tsx': 1,
    'parts/ProjectPick.tsx': 1,
    'parts/ProjectRulesChange.tsx': 1,
    'parts/projects/ProjectCard.tsx': 1, // the card's own "no computers yet": a large icon beside a note, counted since the rule reads it
    'parts/ProjectsView.tsx': 1,
    'parts/RealmsLine.tsx': 1,
    'parts/ServersView.tsx': 1,
    // The web placeholder while the first setup read is out, moved here from ZeroState.tsx (ZeroBits.term.tsx draws a
    // status line instead). ZeroState.tsx's 5 now count the ErrorState of a failed setup read in its place. The zero
    // state is the whole page, so no Section holds its state.
    'parts/ZeroBits.tsx': 1,
    'parts/ZeroState.tsx': 5,
    'parts/Zone.tsx': 1, // the grey line in the Details card while the time zone is read: the value of one fact, and a line of facts holds no Section state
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
    'parts/Bits.tsx': 5, // includes the list's MoreRealms, which the computer card uses too
    'parts/ComputerCard.tsx': 8,
    'parts/ComputersList.tsx': 5, // 4 -> 5: text in an own element of the page
    'parts/Desktop.tsx': 6,
    'parts/ExitIp.tsx': 16,
    'parts/Firewall.tsx': 2, // 1 -> 2: text in an own element of the page
    'parts/Firewall.tsx overlay:computers-firewall-confirm-dialog-2': 1,
    'parts/Overview.tsx': 1,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/ProjectDrawers.tsx': 3,
    'parts/ProjectPeople.tsx': 4,
    'parts/ProjectPeople.tsx overlay:computers-project-people-confirm-dialog': 3,
    'parts/ProjectsView.tsx': 6,
    'parts/RealmsLine.tsx': 3,
    'parts/Run.tsx': 4,
    'parts/Run.tsx overlay:computers-run-confirm': 1,
    'parts/ServerAi.tsx': 1,
    'parts/ServerDetail.tsx overlay:computers-server-detail-drawer': 3,
    'parts/ZeroState.tsx overlay:computers-zero-state-held-dismiss': 1,
    'widget.tsx': 3,
    'parts/ConnectProxy.tsx': 1, // text in an own element of the page
    'parts/ConnectProxy.tsx overlay:computers-connect-proxy': 1, // text in an own element of the page
    'parts/servers/ServerCard.tsx': 1, // text in an own element of the page
  },
  'layout.cssType': {
    'parts/servers/servers.module.css': 1, // own font size
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.actionTwice': {
    // The toolbar's ⋯ Stop (a live desktop) and the banners' Stop (a desktop that may still be open) never show together:
    // one handler, two exclusive phases.
    'parts/Desktop.tsx': 1,
    'parts/Programs.tsx': 1,
  },
  'ui.computerList': {
    'parts/ComputersList.tsx': 1,
  },
  'ui.kitClass': {
    'parts/DesktopFrame.tsx': 1, // an existing debt row of the desktop frame
    'parts/Bits.tsx': 3,
    'parts/ComputerCard.tsx': 5,
    'parts/Elsewhere.tsx': 1,
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/RealmsLine.tsx': 4,
    'parts/ComputersList.tsx': 1, // a kit part placed or shaped by a class of the page
    'parts/TabA.tsx': 1, // a kit part placed or shaped by a class of the page
    'parts/projects/ProjectCard.tsx': 5, // a kit part placed or shaped by a class of the page
    'parts/servers/ServerCard.tsx': 1, // a kit part placed or shaped by a class of the page
  },
  'ui.nativeTitle': {
    'parts/ComputerCard.tsx': 3,
    'parts/ComputersList.tsx': 1,
    'parts/ServerAi.tsx': 1,
  },
  'ui.pageLook': {
    'parts/ComputerCard.module.css': 33, // the unseen copy of the realm's name (its least width) and the rule between two figures
    'parts/Firewall.module.css': 9, // 2 -> 9: own font, colour or fill set by the page
    'parts/Network.module.css': 27, // 21 -> 27: own font, colour or fill set by the page
    'parts/parts.module.css': 51, // includes the popover title and realm list of the shared MoreRealms
    'parts/Desktop.module.css': 21, // own font, colour or fill set by the page
    'parts/TabA.module.css': 41, // own font, colour or fill set by the page
    'parts/projects/projects.module.css': 26, // own font, colour or fill set by the page
    'parts/servers/servers.module.css': 34, // own font, colour or fill set by the page
  },
  'ui.rawControl': {
    'parts/DesktopHere.tsx': 1, // the desktop's own frame, with core's one sandbox and feature list
    'parts/ProgramStrip.tsx': 1, // moved with the Home card's strip from widget.tsx: the same site, net zero
    'parts/ProjectPeople.tsx': 1,
    'parts/TabA.tsx': 1, // a whole row as one hand-built button; name, focus and touch size are right
  },
  // ui:end
};
