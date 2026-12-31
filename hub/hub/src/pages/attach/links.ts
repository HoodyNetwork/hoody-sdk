// The add menu of a chat's message box, shared by the AI chat and a Bot's chat: its sources and their dialogs. This folder is no page
// (it has no page.ts); like a page's, its links.ts is the only file others import.
export { AttachDialogs, useAttachSources, type AttachDialogsShown, type AttachMenuWords, type AttachSourcesInput } from './attachSources';
export { startPath } from './attachComputers';
export { typeOfName, type AttachHost } from './AttachComputerDialog';
export type { OnReading } from './reading';
export { noteFileName } from './AttachNotesDialog';
export { AttachUrlDialog, urlFile } from './AttachUrlDialog';
/** The files of a box on the page of a thing, and their words. */
export { forgetBoxFiles, useBoxFiles, type BoxFiles } from './useBoxFiles';
export { fileAtOf, fileFrom, fromOf, type FileAt } from './attachOrigin';
export * from './attachUrl';
/** The dialogs' words, for the tests of the pages that open them. */
export { default as attachStrings } from './Attach.strings.en.json';
