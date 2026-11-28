import type { PageAllow } from '@app/conformance/allow';

// Conformance allow-list rows of this page (types and rule ids in app/conformance/allow.ts).
// Paths are relative to this folder. Rows only shrink. Delete the file when it is empty.
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'Archive.tsx': 1,
    'Find.tsx': 4,
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 2,
    'view.tsx': 2,
  },
  'layout.cssGap': {
    'Upload.module.css': 1,
    'files.module.css': 4,
    'storage/storage.module.css': 1,
  },
  'layout.explain': {
    'DeletePlanner.tsx': 2,
    'Mount.tsx': 4, // StepList rows: the mount steps are a numbered list the anatomy check does not read yet
    'Several.tsx': 6,
    'Transfer.tsx': 6,
    'Upload.tsx': 2,
    'changes.tsx': 6,
    'link/LinkDialog.tsx overlay:files-link-download': 4,
    'storage/StorageTab.tsx overlay:files-storage-close-confirm': 2,
    'storage/StorageTab.tsx overlay:files-storage-connect': 8,
    'storage/StorageTab.tsx overlay:files-storage-remove-confirm': 2,
  },
  'layout.explainGap': {
    'Archive.tsx overlay:files-archive': 4,
    'DeletePlanner.tsx': 2,
    'Extract.tsx overlay:files-extract': 1,
    'Find.tsx': 1,
    'Preview.tsx': 7,
    'Several.tsx': 7,
    'Upload.tsx': 6,
    'link/LinkDialog.tsx overlay:files-link-download': 2,
    'storage/StorageTab.tsx': 4,
    'storage/StorageTab.tsx overlay:files-storage-connect': 4,
    'storage/StorageTab.tsx overlay:files-storage-open-folder': 2,
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 2,
    'transfers/Transfers.tsx': 1,
    // The computer picker sits in the
    // folder bar, inside Folder's region; its computers= are built by choiceOf (imported), which the detector cannot read yet.
    'view.tsx': 8,
  },
  'layout.landmark': {
    'view.tsx': 1,
  },
  'layout.legacy': {
    'view.tsx': 1,
  },
  'layout.localChrome': {
    'view.tsx': 1,
  },
  'layout.overlayId': {
    'DeletePlanner.tsx': 4,
    'Find.tsx': 1,
    'Mount.tsx': 1,
    'Preview.tsx': 1,
    'Several.tsx': 1,
    'Transfer.tsx': 1,
    'Upload.tsx': 3,
    'changes.tsx': 1,
  },
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'DeletePlanner.tsx': 1,
    'transfers/Transfers.tsx': 1, // a page-local wrapper in a slot is judged by what it renders
    'view.tsx': 2,
  },
  'layout.state': {
    'Archive.tsx': 4,
    'Find.tsx': 8, // the top read failure (ErrorState/UnreachableState): a Drawer has no Section state renderer
    'Preview.tsx': 4,
    'StoragePanel.tsx': 1,
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 3,
    'view.tsx': 12,
  },
  'layout.text': {
    'Archive.tsx': 2,
    'DeletePlanner.tsx': 3,
    'Extract.tsx overlay:files-extract': 2,
    'Find.tsx': 6,
    'Upload.tsx': 5,
    'changes.tsx': 2,
    'view.tsx': 1,
  },
  // layout:end
  // ui:begin (UI-standard allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'ui.kitClass': {
    'view.tsx': 1,
  },
  'ui.nativeTitle': {
    'view.tsx': 1,
  },
  'ui.pageLook': {
    'Upload.module.css': 6,
    'files.module.css': 5,
    'storage/storage.module.css': 4,
  },
  'ui.rawControl': {
    'Upload.tsx': 1,
  },
  // ui:end
};
