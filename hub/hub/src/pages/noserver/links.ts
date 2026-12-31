// What every page shows an account with no server, and the samples it shows there. This folder is no page (it has no page.ts); like a
// page's, its links.ts is the only file others import. It does not stand in onboarding/links.ts: Home reads that one before its first
// drawing, and shows this part late or never (app/home.foreign.test.ts).
export { ServerPitch, usePitched, type ServerPitchProps } from './ServerPitch';
export { Desk, DeskWindow } from './Desk';
export * as screens from './sampleScreens';
export { Cut, CutPane } from './Cut';
