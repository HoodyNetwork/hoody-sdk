// The first read is out: the areas stand in their final places, with their names.
import { Skeleton } from '@kit';
import { Area, Areas } from '@kit/look';
import type { T } from './types';

export function Loading({ t }: { t: T }) {
  return (
    <div aria-busy="true">
      <Areas split="2-1">
        <Area sign="web" title={t('link.title')}><Skeleton variant="detail" rows={8} /></Area>
        <Area sign="wallet" title={t('credit.title')}><Skeleton variant="detail" rows={5} /></Area>
      </Areas>
    </div>
  );
}
