import type { ReactNode } from 'react';
import { isFramed, useCan, useSetupState } from '@core';
import { usePageLink } from '../../shell/pageLinks';
import { useInShell, useShellData } from '../../shell/context';
import { LinkButton } from '../controls/Button';
import { Link, TextButton } from '../controls/Link';
import { RowNote } from '../data/Display';
import { Row, Stack } from '../layouts/Stack';
import { useContainerNarrow } from '../media';
import { useStrings } from '../strings';
import { EmptyState } from './States';
import strings from './strings.en.json';

type Mode = 'unavailable' | 'unknown' | 'checking' | 'replacing' | 'paidReserved' | 'paidSetup' | 'owned' | 'preparing' | 'full' | 'choices';
interface Props {
  mode?: Mode;
  home?: boolean;
  compact?: boolean;
  here?: 'plans' | 'servers' | 'funds';
  title?: string;
  onRefresh?: () => unknown;
  destinations?: { plans: string; servers: string; funds: string; subscriptions: string; reservations: string };
  /** Preserve existing chooser, placement and realm actions outside an empty account. */
  children?: ReactNode;
}

export function FreePlanAvailability(props: Props) {
  if (props.mode) return <Choices {...props} mode={props.mode} />;
  return <ComputerChoice {...props} />;
}

function ComputerChoice(props: Props) {
  const shell = useShellData();
  const account = useCan('account');
  const empty = useInShell() && account && !shell.computersRead && !shell.computers.length;
  return empty ? <EmptyChoice {...props} all={shell.realmId === 'all'} /> : <>{props.children}</>;
}

function EmptyChoice(props: Props & { all: boolean }) {
  const q = useSetupState();
  const state = q.data;
  // The answer decides first: a failed background read keeps the last answer. With no answer yet the page shows what
  // it shows today (never a "Checking" block on first paint); only a failed read with no answer at all says so.
  if (!state) return q.isError && props.all ? <Choices {...props} mode="unknown" onRefresh={q.refetch} /> : <>{props.children}</>;
  if (!props.all && state.accountComputers !== false) return <>{props.children}</>;
  if (state?.kind === 'unavailable' || state?.kind === 'replacing' || state?.kind === 'paidReserved' || state?.kind === 'owned' || state?.kind === 'paidSetup') {
    return <Choices {...props} mode={state.preparing ? 'preparing' : state.kind === 'owned' && state.room === 'none' ? 'full' : state.kind} onRefresh={q.refetch} />;
  }
  return <>{props.children}</>;
}

function Choices({ mode, title, home, compact, destinations, here, onRefresh }: Props & { mode: Mode }) {
  const t = useStrings(strings);
  const narrow = useContainerNarrow(460);
  const billing = usePageLink('billing');
  const plans = useCan('financial.subscriptions.purchase');
  const metal = useCan('financial.server_rental.rent_servers');
  const owner = useCan('account');
  const base = billing?.href;
  const links = base && !isFramed() && owner ? destinations ?? {
    plans: base + '?view=plans#plans', servers: base + '?view=servers', funds: base + '?sheet=funds',
    subscriptions: base + '?view=wallet#subscriptions', reservations: base + '?view=servers&tab=reservations',
  } : null;
  // While the answer is read: the one line, no links that may change a moment later, no wallet note.
  if (mode === 'checking') return compact ? <RowNote>{t('availability.checking')}</RowNote> : <EmptyState icon="server" title={title ?? t('availability.checking')} />;
  const recovery = mode === 'replacing' || mode === 'paidReserved' || mode === 'owned' || mode === 'preparing' || mode === 'paidSetup';
  const message = mode === 'choices' ? null : t(`availability.${mode}`);
  const explain = links ? t('availability.choice') : t('availability.noLinks');
  // One button: the first way this account has (the shared plans, else bare metal, else funds). The other ways are links
  // beside it, never a row of framed buttons that all ask for the press.
  const ways = !links ? [] : recovery
    ? [mode === 'paidReserved' ? { href: links.reservations, label: t('availability.reservations') } : { href: links.subscriptions, label: t('availability.servers') }]
    : [
      ...(plans && here !== 'plans' ? [{ href: links.plans, label: t('availability.plans') }] : []),
      ...(metal && here !== 'servers' ? [{ href: links.servers, label: t('availability.metal') }] : []),
      ...(here !== 'funds' ? [{ href: links.funds, label: t('availability.funds') }] : []),
    ];
  const [main, ...others] = ways;
  const button = main && <LinkButton variant={compact || recovery ? 'secondary' : 'primary'} href={main.href}>{main.label}</LinkButton>;
  const rest = others.map((w) => <Link key={w.href} variant="nav" href={w.href}>{w.label}</Link>);
  const actions = button && (narrow && rest.length > 0 ? <Stack gap={2}>{button}<Row gap={4} wrap>{rest}</Row></Stack> : <Row gap={4} wrap>{button}{rest}</Row>);
  const retry = onRefresh && (mode === 'unknown' || recovery) && <TextButton onPress={() => void Promise.resolve(onRefresh()).catch(() => undefined)}>{t(mode === 'unknown' ? 'availability.retry' : 'availability.refresh')}</TextButton>;
  const note = !recovery && links && here !== 'funds' ? t('availability.wallet') : undefined;
  if (compact) return <Stack gap={2}>
    {title && <RowNote>{title}</RowNote>}
    {message && <RowNote>{message}</RowNote>}
    {(!links || mode === 'choices') && <RowNote>{explain}</RowNote>}
    {actions}
    {note && <RowNote>{note}</RowNote>}
    {retry}
  </Stack>;
  return <EmptyState icon="server" title={title ?? (recovery && message ? message : t('availability.choose'))}
    body={<>{home && <>{t('availability.ready')}<br /></>}{(!recovery || title) && message}{!recovery && <>{message && <br />}{explain}</>}</>}
    action={actions} secondary={retry} hint={note} />;
}
