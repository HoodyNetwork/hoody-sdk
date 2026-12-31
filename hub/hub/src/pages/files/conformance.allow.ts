// Outstanding conformance exceptions for this page. Paths start in the page folder.
import type { PageAllow } from '@app/conformance/allow';

/** Each count falls as its matching sites are fixed. */
export const allow: PageAllow = {
  'literal.hubText': {
    'oneFile/OneFileWindow.tsx': [1, 'again.label: always this window\'s own t(\'take.again\'), a fixed Hub string'],
    'view.tsx': [1, 'signIn.label: the kit\'s own Sign in word (useSignInAction), a fixed Hub string'],
  },
  'ui.rawUrl': {
    'Mount.tsx': 1, // the address stands in a row that opens it, or its opening is set already
    'pc/PcPanel.tsx': 1, // the address stands in a row that opens it, or its opening is set already
  },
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
    'oneFile/OneFileWindow.tsx overlay:files-one-file': 2, // who gets in, for how long, and that it can be taken back: said before a link is made
    'places/PlacePage.tsx overlay:files-place-close': 1, // the Storage tab's own sentence, as in its files-storage-close-confirm
    'places/PlacePage.tsx overlay:files-place-remove': 1, // the same, as in its files-storage-remove-confirm
    'Preview.tsx overlay:files-preview': 2, // the reasons a way is off, one line each; the row is counted twice (with its title, and without it on a phone)
    'Several.tsx overlay:files-several': 6,
    'Transfer.tsx overlay:files-transfer': 12, // 6 -> 12: more text in one place than the rule allows
    'Upload.tsx overlay:files-upload-progress': 2,
    'changes.tsx overlay:files-name': 6, // 3 -> 6: more text in one place than the rule allows
    'link/LinkDialog.tsx overlay:files-link-download': 4,
    'storage/StorageTab.tsx overlay:files-storage-close-confirm': 1,
    'storage/AddStorage.tsx overlay:files-storage-connect': 2, // was 3 in StorageTab.tsx, where the window stood before
    'storage/StorageTab.tsx overlay:files-storage-remove-confirm': 1,
    'Mount.tsx overlay:files-mount': 2, // more text in one place than the rule allows
    'pc/PcPanel.tsx': 6, // more text in one place than the rule allows
  },
  'layout.explainGap': {
    'oneFile/OneFileWindow.tsx overlay:files-one-file': 1, // text the rule cannot read here (a list over data: the sends whose answer got lost, few)
    'Archive.tsx overlay:files-archive': 4,
    'DeletePlanner.tsx overlay:files-delete': 2,
    'Extract.tsx overlay:files-extract': 1,
    'Find.tsx overlay:files-find': 1,
    'Preview.tsx overlay:files-preview': 7, // the same row, with its title and without it on a phone
    'Several.tsx overlay:files-several': 6,
    'Upload.tsx overlay:files-upload-progress': 2,
    'link/LinkDialog.tsx overlay:files-link-download': 2,
    'storage/StorageTab.tsx': 4,
    'storage/AddStorage.tsx overlay:files-storage-connect': 14, // was 6 in StorageTab.tsx; text the rule cannot read here (one window in three steps: the service's own fields, the reasons in its footer)
    'storage/StorageTab.tsx overlay:files-storage-pending-files': 4, // 2 -> 4: the page of one place and the page of everything that waits draw it too (places/PlacePage.tsx WaitingFiles)
    'places/AddPage.tsx': 1, // text the rule cannot read here (a prop: why nothing can be added now)
    'places/PlacePage.tsx': 1, // text the rule cannot read here (a property: why this place can't be opened)
    'places/PlacesList.tsx': 2, // text the rule cannot read here (a property: a place's own line; the rows of the other computers)
    'places/PlacesPage.tsx': 4, // text the rule cannot read here (the Files page handed in, and its parts)
    'transfers/Transfers.tsx': 2, // 1 -> 2: text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'view.tsx': 9, // 8 -> 9: the page with the places list, whose code is a part of its own
    'Transfer.tsx overlay:files-transfer': 5, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'shares/SharesSection.tsx': 6, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
    'shares/SharesSection.tsx overlay:files-shares-ask': 2, // text the rule cannot read here (a list over data, a prop, a key chosen at run time)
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
    'view.tsx': 3, // 2 -> 3: own markup in a kit place
  },
  'layout.state': {
    'places/PlacesPage.tsx': 1, // a place of a stopped computer: the folder's own state with its Start button (view.tsx)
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
