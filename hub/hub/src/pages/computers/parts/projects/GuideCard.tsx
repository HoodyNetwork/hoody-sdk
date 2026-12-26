// The card under the Projects explanations: a look may draw a picture behind the page, and only the page's head and headings
// stand on it (kit/page.ts wallpaper). Its own part so the terminal (GuideCard.term.tsx), which draws no picture, keeps its rows.
import type { ReactElement, ReactNode } from 'react';
import { CutFrame } from '@kit';
import s from './projects.module.css';

export function GuideCard({ children }: { children: ReactNode }): ReactElement {
  return <CutFrame innerClassName={`${s.face} ${s.guideCard}`}>{children}</CutFrame>;
}
