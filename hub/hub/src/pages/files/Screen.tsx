// The Files page's frame: its header, and the page's questions under it. Both looks draw it, the page with its tabs (view.tsx) and
// the one with its places beside the files (places/PlacesPage.tsx), so the page has its questions once.
import { TablePage, useStrings, type PageHeaderProps } from '@kit';
import { hostEnv } from '@core';
import type { ReactNode } from 'react';
import { pageFaq } from './faq';
import strings from './strings.en.json';

/** `questions`: whether they stand under this screen. `places`: beside the list of places. */
export function FilesScreen({ header, questions, places = false, children }: { header: PageHeaderProps; questions: boolean; places?: boolean; children: ReactNode }) {
  const { items } = pageFaq(useStrings(strings), hostEnv().browserPage !== true, places);
  return <TablePage header={header} faq={questions ? { items } : undefined}>{children}</TablePage>;
}
