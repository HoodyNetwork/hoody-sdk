// The terminal's plans: the list with its steps (parts/PlansSection.tsx), in the frame it shares with Billing.
import type * as Web from './plansPage';
import { Page } from './frame';
import { PlansSection } from './parts/PlansSection';

const offer = { PlansSection };

export default function PlansPage(): ReturnType<typeof Web.default> {
  return <Page offer={offer} />;
}
