import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.explainGap': {
    // lazy chunk: VmScreen, Images and KvmTab are React.lazy imports (first VMs screen 155.8 -> 124.8 KB
    // gz); the rule cannot follow a lazy component, one gap each. Goes when it can.
    'view.tsx': 4, // 3 -> 4: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/CreateDrawer.tsx overlay:vms-create': 2, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Images.tsx': 2, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Ports.tsx': 2, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/ScreenTab.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'parts/Snapshots.tsx': 1, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
  },
  'layout.slot': {
    'parts/CreateDrawer.tsx overlay:vms-create': 1, // own markup in a kit place
  },
  // layout:end
};
