// The ways on when a copy, or a new computer from a snapshot, finds its server full. It can only land on the server its
// computer runs on, so another server lifts nothing and none is offered: a bigger plan for this very server where it is a
// paid shared one, and its own computers, where one can be deleted. Both open beside the form (kit WayOn).
import { Row, useCanUpgrade, useStrings } from '@kit';
import { WayOn } from '../../../../kit/controls/WayOn';
import { links as billingLinks } from '../../../billing/links';
import { useSubscriptions } from '../../data';
import { links } from '../../links';
import { ownServerId, serverFull, subOf } from '../../logic';
import strings from '../../strings.en.json';
import type { Computer, Server } from '../../types';

export function CopyWays({ source, servers, onBack }: { source: Pick<Computer, 'server_id' | 'server'>; servers: readonly Server[] | undefined; onBack?: (() => unknown) | undefined }) {
  const t = useStrings(strings);
  const canGrow = useCanUpgrade('plan');
  const subs = useSubscriptions().data?.items;
  const id = ownServerId(source);
  const own = id ? servers?.find((x) => x.id === id) : undefined;
  if (!own || !serverFull(own)) return null;
  const sub = own.kind === 'metal' ? null : subOf(own, subs);
  return (
    <Row gap={2} wrap>
      {sub && canGrow ? <WayOn href={billingLinks.plansOn(sub.id)} onBack={onBack}>{t('srv.upgrade')}</WayOn> : null}
      <WayOn href={links.server(own.id)} onBack={onBack}>{t('copyd.openServer')}</WayOn>
    </Row>
  );
}
