// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  // layout:begin (page-anatomy allowances, one row per file and scope. Lower or delete rows as sites are fixed.)
  'layout.actionRow': {
    'Archive.tsx': 1,
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 2,
    'view.tsx': 2,
  },
  'layout.cssGap': {
    'files.module.css': 3,
  },
  'layout.explain': {
    'Several.tsx overlay:files-several': 6,
    'Transfer.tsx overlay:files-transfer': 6,
    'Upload.tsx overlay:files-upload-progress': 2,
    'changes.tsx overlay:files-name': 3,
    'link/LinkDialog.tsx overlay:files-link-download': 4,
    'storage/StorageTab.tsx overlay:files-storage-close-confirm': 1,
    'storage/StorageTab.tsx overlay:files-storage-connect': 3,
    'storage/StorageTab.tsx overlay:files-storage-remove-confirm': 1,
  },
  'layout.explainGap': {
    'Archive.tsx overlay:files-archive': 4,
    'DeletePlanner.tsx overlay:files-delete': 2,
    'Extract.tsx overlay:files-extract': 1,
    'Find.tsx overlay:files-find': 1,
    'Preview.tsx overlay:files-preview': 7,
    'Several.tsx overlay:files-several': 7,
    'Upload.tsx overlay:files-upload-progress': 2,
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
  'layout.screens': {
    'page.ts': 1,
  },
  'layout.slot': {
    'transfers/Transfers.tsx': 1, // a page-local wrapper in a slot is judged by what it renders
    'view.tsx': 2,
  },
  'layout.state': {
    'Archive.tsx': 4,
    'Find.tsx': 8, // +1: the failed top read (ComputerReads) replaces the content; no kit holder with state yet (a Drawer has no Section state renderer)
    'Preview.tsx': 4,
    'StoragePanel.tsx': 1,
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 3,
    'view.tsx': 9,
  },
  'layout.text': {
    'Archive.tsx': 2,
    'Extract.tsx overlay:files-extract': 2,
    'Upload.tsx overlay:files-upload': 1,
    'Upload.tsx overlay:files-upload-progress': 1,
    'changes.tsx overlay:files-name': 1,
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
    'files.module.css': 4,
    'storage/storage.module.css': 4,
  },
  'ui.rawControl': {
    'Upload.tsx': 1,
  },
  // ui:end
};
