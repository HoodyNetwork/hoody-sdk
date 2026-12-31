// The first read is out, in the terminal: the kit's loading lines.
import { AnatomySection } from '@kit';
import type * as Web from './Loading';

export const Loading: typeof Web.Loading = ({ t }) => (
  <AnatomySection id="referral-loading" headless title={t('title')} state={{ kind: 'loading', rows: 4 }} />
);
