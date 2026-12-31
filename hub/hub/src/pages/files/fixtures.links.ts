// Fixture-only entry of the Files page: its Storage tab's fake files-program answers, for the computers page's
// fixtures and tests (hub/page-boundaries allows this file only from a page's fixtures.ts and test/spec files).
// Reaches the storage fixtures and their routes, the Shared folders answers (the computer page's Storage tab shows that
// section too), the top-folder route (`GET /?json`) and the folder route (one `*parts` route at every depth below it),
// never the tab or the page.
export { storageRules } from './storage/fixtures';
export { shareRules } from './shares/fixtures';
export { folderRoute, putRoute, rootRoute } from './routes';
/** A text preview's read (a file's first lines), one route per depth. */
export { linesRoutes } from './ro.routes';
/** The storage and shares of atlas as this page's first state (placesHome) shows them, so both pages show the same. */
export { fivePlaces as atlasStorage, oneBroken as atlasStorageBroken, uploadsWaiting as atlasStorageWaiting, cedarPhotos, atlasProjects } from './places.fixtures';
