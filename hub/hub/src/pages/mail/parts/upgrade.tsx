// The way to a bigger plan on the web: the billing link for a limit or a feature the plan lacks, the same as a button for
// an action slot, and as an action for a kit action slot. Nothing while the person cannot upgrade or billing is not served.
import { Button, UpgradeLink, followPageLink, useCanUpgrade, useGo, usePageLink, useStrings } from '@kit';
import { links as billingLinks } from '../../billing/links';
import type { ReactElement } from 'react';
import strings from '../strings.en.json';
import { WayOn } from './WayOn';

/** Whether this session can buy a bigger plan. */
export function useCanUpgradePlan(): boolean {
  return useCanUpgrade('plan');
}

export function useUpgrade(): (() => void) | null {
  const can = useCanUpgrade('plan');
  const billing = usePageLink('billing');
  const go = useGo();
  if (!can || !billing) return null;
  return () => (billing.kind === 'hub' ? go(billingLinks.plans) : followPageLink(billing, go));
}

/** The billing link for a limit or a feature the plan lacks. */
export function Upgrade(): ReactElement | null {
  return <PlanLink prominence="full" />;
}

/** The same link, quieter, for a limit that is near rather than reached. */
export function UpgradeNear(): ReactElement | null {
  return <PlanLink prominence="near" />;
}

function PlanLink({ prominence }: { prominence: 'near' | 'full' }) {
  const t = useStrings(strings);
  const ok = useCanUpgradePlan();
  if (!ok) return null;
  return <UpgradeLink available="plan" prominence={prominence} href={billingLinks.plans} label={t('usage.upgrade')} />;
}

/** The same way to a bigger plan as a button, for an action slot (a band's, a state's): nothing when this session
 *  cannot buy one or the billing page is not served. */
export function UpgradeButton({ lead = false, beside }: {
  /** The one action of a screen (a plan screen with no header button): full size, the accent. */
  lead?: boolean;
  /** Where something is half written (an email): the plans open beside it, and this reads the limit again on the return. */
  beside?: () => unknown;
} = {}) {
  const t = useStrings(strings);
  const ok = useCanUpgradePlan();
  const billing = usePageLink('billing');
  const go = useGo();
  if (!ok || !billing) return null;
  if (beside) return <WayOn href={billingLinks.plans} onBack={beside}>{t('usage.upgrade')}</WayOn>;
  return <Button {...(lead ? { variant: 'primary' as const } : { size: 'sm' as const })} onPress={() => (billing.kind === 'hub' ? go(billingLinks.plans) : followPageLink(billing, go))}>{t('usage.upgrade')}</Button>;
}

