// The lead that Programs, Apps, Ports and Logs share: the title, what is true now, the one yellow button. The menu leads from
// one to the other, on a phone too, as on every other page: no row of tabs of their own.
import { useStrings } from '@kit';
import type { ReactNode } from 'react';
import { PageLead } from '../../../kit/look';
import strings from '../strings.en.json';

export type Place = 'running' | 'apps' | 'ports' | 'logs';

export interface ProgramsTopProps {
  place: Place;
  title?: string;
  line: ReactNode;
  /** The one yellow button. */
  action?: ReactNode;
  more?: ReactNode;
}

export function ProgramsTop({ title, line, action, more }: ProgramsTopProps) {
  const t = useStrings(strings);
  return <PageLead title={title ?? t('title')} why={line} scene="programs" action={action} more={more} />;
}
