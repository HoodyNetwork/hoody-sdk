// The ready-made Bots in their working clothes, by the Bot's id: the kit's drawing that stands beside the example message on
// a Bot's own page, and on the best hit of a search. All of them are in the chunk of these two screens; the Bots page takes only its first three (Ways.tsx). A Bot
// without one keeps its small mark there.
import { artBackupKeeper, artDailyDesk, artInvoiceDesk, artMeetingNotes, artMorningBrief, artPageWatch, artProjectRemix, artSchoolDigest, artSecondBrain, artServerCaretaker, artSiteGuard, artWebsiteBuilder } from '@kit';
import type { ReadyBot } from './catalogue';

const WORKERS: Readonly<Record<string, typeof artSiteGuard>> = {
  'hoody/site-guard': artSiteGuard, 'hoody/page-watch': artPageWatch, 'hoody/backup-keeper': artBackupKeeper, 'hoody/server-caretaker': artServerCaretaker,
  'hoody/morning-brief': artMorningBrief, 'hoody/daily-desk': artDailyDesk,
  'hoody/invoice-desk': artInvoiceDesk, 'hoody/meeting-notes': artMeetingNotes, 'hoody/school-digest': artSchoolDigest, 'hoody/second-brain': artSecondBrain, 'hoody/website-builder': artWebsiteBuilder, 'hoody/project-remix': artProjectRemix,
};

export const workerArt = (bot: Pick<ReadyBot, 'id'>): typeof artSiteGuard | undefined => (Object.hasOwn(WORKERS, bot.id) ? WORKERS[bot.id] : undefined);
