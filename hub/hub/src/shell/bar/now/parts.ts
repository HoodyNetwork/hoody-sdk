// What two page parts give these windows. They are loaded only where the page has them, so their shape stands here:
//   pages/bots/parts/StopHere.tsx   stops one Bot's turn; without it Stop leads to the Bot's own question.
//   pages/home/away/Since.tsx      what finished since the last visit; without it that group is left out.
import type { ReactNode } from 'react';

export type StopSays = 'reading' | 'ask' | 'sending' | 'done' | 'ended' | 'failed' | 'unknown';

export interface StopHereProps {
  botKey: string;
  children: (says: StopSays, can: boolean, stop: () => void) => ReactNode;
}

export interface SinceRow { key: string; kind: 'bot' | 'computer' | 'mail' | 'link' | 'schedule' | 'program'; name: string; note: string; when: string; href: string; bad: boolean }

export interface SinceProps {
  computers: readonly { id: string; name: string; running: boolean; handle: string }[] | undefined;
  /** That is all of them. */
  whole: boolean;
  children: (now: { rows: readonly SinceRow[]; since: string | null; reading: boolean; /** Did not answer. */ missing: readonly string[] }) => ReactNode;
}
