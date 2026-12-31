// What the official Bot holds (BotWith.tsx), for a ready-made Bot by its slug: painted once for every size and for light and dark.
import backupKeeper from './botart/things/backup-keeper.webp';
import dailyDesk from './botart/things/daily-desk.webp';
import invoiceDesk from './botart/things/invoice-desk.webp';
import meetingNotes from './botart/things/meeting-notes.webp';
import morningBrief from './botart/things/morning-brief.webp';
import pageWatch from './botart/things/page-watch.webp';
import secondBrain from './botart/things/second-brain.webp';
import serverCaretaker from './botart/things/server-caretaker.webp';
import siteGuard from './botart/things/site-guard.webp';
import websiteBuilder from './botart/things/website-builder.webp';

export const THINGS = {
  'backup-keeper': backupKeeper,
  'daily-desk': dailyDesk,
  'invoice-desk': invoiceDesk,
  'meeting-notes': meetingNotes,
  'morning-brief': morningBrief,
  'page-watch': pageWatch,
  'second-brain': secondBrain,
  'server-caretaker': serverCaretaker,
  'site-guard': siteGuard,
  'website-builder': websiteBuilder,
} as const satisfies Readonly<Record<string, string>>;

export type BotThing = keyof typeof THINGS;
export const isBotThing = (name: string): name is BotThing => Object.hasOwn(THINGS, name);
