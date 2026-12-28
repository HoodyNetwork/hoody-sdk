// Drawers that lose what was typed without a question: a search value of the address opens them, and they do not name it in
// `guardParams`, so an address of the same page without it (the command palette's own entry for the page) takes the form away.
// A row is `<hub/src file> overlay:<overlayId>` -> the values it leaves out, as app/conformance/drawerGuardScan.ts reads
// them (`overlay:?`: the drawer has no overlayId written out). app/conformance.drawerguards.test.ts holds every row equal to
// the scan: a new offender fails, a repaired drawer deletes its row in the same change. This list only shrinks.
export const DRAWER_GUARD_DEBT: Readonly<Record<string, string>> = {};
