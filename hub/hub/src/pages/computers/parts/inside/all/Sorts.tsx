// What every form of the page shares: the dropdown between its three orders (the left menu reads the same choice,
// kit/data/computerOrder.ts) and the last line (one more server, one more project).
import { Button, LinkButton, UpgradeScope, useCanUpgrade, useGo, useLiveLocation, useStrings } from '@kit';
import { COMPUTER_ORDERS, useComputerOrder, type ComputerOrder } from '@kit/data/computerOrder';
import { PlainPick } from '@kit/pick';
import { links as billingLinks } from '../../../../billing/links';
import { links } from '../../../links';
import { OneMore } from './Group';
import strings from './strings.en.json';

export type Sort = ComputerOrder;

export function SortPick({ sort }: { sort: Sort }) {
  const t = useStrings(strings);
  const go = useGo();
  const location = useLiveLocation();
  const [, keep] = useComputerOrder();
  return (
    <PlainPick size="toolbar" label={t('sort')} options={COMPUTER_ORDERS.map((v) => ({ value: v, label: t(`sort.${v}`) }))} value={sort}
      onChange={(v) => {
        keep(v);
        // The addresses of one order (/computers/servers, /computers/projects) say it themselves: the choice leads back to the page.
        if (location().pathname !== links.list) go(links.list, { replace: true, keepScroll: true });
      }} />
  );
}

/** Where the person is now, so the window for a server closes to it. */
export function useHere(): string {
  const { pathname, searchStr } = useLiveLocation()();
  return pathname + searchStr;
}

/** Only where no server has a free place: one more server. */
export function MoreServers() {
  const t = useStrings(strings);
  const here = useHere();
  return useCanUpgrade('plan') ? (
    <UpgradeScope>
      <OneMore title={t('server.add')} line={t('server.addWhy')}>
        <LinkButton size="sm" variant="secondary" href={billingLinks.getServer('servers', { from: here })}>{t('server.get')}</LinkButton>
      </OneMore>
    </UpgradeScope>
  ) : null;
}

export function MoreProjects({ onNew }: { onNew: (() => void) | undefined }) {
  const t = useStrings(strings);
  return onNew ? <OneMore title={t('project.add')} line={t('project.addWhy')}><Button size="sm" variant="secondary" chip={false} icon="plus" onPress={onNew}>{t('project.new')}</Button></OneMore> : null;
}
