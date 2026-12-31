// What is kept, one calm row each, under the servers: what is in it now, and a press opens it.
import { Area, Rows, ThingRow } from '@kit/look';
import { useStrings } from '@kit';
import codeStrings from '../codes/strings.en.json';
import { usePlans, useUsage } from '../data';
import { countryLabel } from '../documents/ProfileDrawer';
import { useDocList, useProfile, usePurchases } from '../documents/data';
import { listQuery } from '../documents/logic';
import { links } from '../links';
import type { T } from './Bits';
import { moneyActionInline } from './rowMoney';

const PAGE = 20;
const FIRST = listQuery({ q: '', page: 1, pageSize: PAGE, sort: '-issued', kind: undefined, status: undefined });

export function OnFile({ t, usageOpen }: { t: T; usageOpen: boolean }) {
  const usage = useUsage();
  const ct = useStrings(codeStrings);
  const plans = usePlans();
  // Only an API that knows codes has any to show (a plan then carries `sale`, null when no code lowers it).
  const codes = !moneyActionInline() && !!plans.data?.some((p) => p.sale !== undefined);
  const docs = useDocList(FIRST);
  const profile = useProfile();
  const buys = usePurchases({ page: 1, limit: PAGE });
  const p = profile.isError ? null : profile.data?.profile;
  const servers = usage.isError ? 0 : usage.data?.servers?.length ?? 0;
  return (
    <Area sign="folder" title={t('file.title')}>
      <Rows>
        <ThingRow sign="wallet" name={t('file.movements')} href={links.movements} line={t('file.movementsLine')} />
        <ThingRow sign="ai" name={t('aiu.title')} href={links.usage} selected={usageOpen} line={servers ? t('file.usage', { count: servers }) : t('ai.usage')} />
        {codes && <ThingRow sign="key" name={ct('title')} href={links.codes} line={ct('line')} />}
        <ThingRow sign="list" name={t('doc.list.title')} href={links.documents()} line={t('file.docs')}
          end={!docs.isError && docs.data?.total ? docs.data.total : undefined} />
        <ThingRow sign="clock" name={t('doc.buy.title')} href={`${links.documents()}#past-purchases`} line={t('file.buys')}
          end={!buys.isError && buys.data?.total ? buys.data.total : undefined} />
        <ThingRow sign="office" name={t('doc.profile.title')} href={`${links.documents()}#billing-details`}
          line={p ? `${p.legal_name}, ${countryLabel(p.country_code)}` : t('file.details')} />
        <ThingRow sign="disk" name={t('overview.reservations')} href={links.servers({ tab: 'reservations' })} line={t('file.reservations')} />
      </Rows>
    </Area>
  );
}
