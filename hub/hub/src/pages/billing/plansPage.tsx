// The page Plans (pages/plans/view.tsx), in the frame it shares with Billing (frame.tsx).
import { Page } from './frame';
import { ServersPage } from './lineup/ServersPage';

const offer = { ServersPage };

export default function PlansPage() {
  return <Page offer={offer} />;
}
