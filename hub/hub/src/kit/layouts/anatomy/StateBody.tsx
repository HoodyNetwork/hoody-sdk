// The body a data state allows, shared by every holder of a SectionState: the strict Section
// and SubSection, the ListDetailPage list pane and the DetailPage body. One renderer, so a
// pane says "empty", "nothing matches" or "pick a realm" in exactly the words and shape a Section does. A page gives it
// the state of what has no Section of its own: a drawer's or a dialog's whole body, a detail pane.
import type { ReactNode } from 'react';
import { Button } from '../../controls/Button';
import { ComputerReads } from '../../data/ComputerReads';
import { ShutOutOr } from '../../data/ShutOut';
import { Band } from '../../states/Band';
import { EmptyState, ErrorState, Skeleton } from '../../states/States';
import { useStrings } from '../../strings';
import kitStrings from '../../strings.en.json';
import { ActionControl } from './ActionBar';
import type { AnyAction, EmptySpec, SectionState } from './types';
import strings from './strings.en.json';

/** The empty state's action: the section's primary moves here unless the spec names another or none. */
const emptyAction = (spec: EmptySpec, primary: AnyAction | undefined): AnyAction | undefined =>
  spec.action === 'none' ? undefined : spec.action === undefined || spec.action === 'primary' ? primary : spec.action;

export interface StateBodyProps {
  /** Current state to render. */
  state: SectionState | undefined;
  /** Content shown when there are no entries. */
  empty?: EmptySpec | undefined;
  /** Main action for this state. */
  primary?: AnyAction | undefined;
  /** Content supplied by the caller. */
  children?: ReactNode;
}

/** An EmptySpec drawn the one way: the strict holders' empty state, and a DataTable's `emptySpec`. */
export function SpecEmpty({ spec, primary, size = 'sm' }: { spec: EmptySpec; primary?: AnyAction | undefined; size?: 'sm' | 'md' }) {
  const action = emptyAction(spec, primary);
  return (
    <EmptyState
      size={size}
      icon={spec.icon}
      title={spec.title}
      body={spec.body}
      action={action && <ActionControl action={action} variant="primary" />}
      secondary={spec.learn && <ActionControl action={spec.learn} variant="secondary" />}
    />
  );
}

/** The body a state allows: the kit's own renderer, or the page's leaves. In a Section, SubSection, DetailPage or
 *  ListDetailPage give them the `state` instead; this is for a body none of them holds. */
export function StateBody({ state, empty, primary, children }: StateBodyProps) {
  const t = useStrings(kitStrings);
  const ts = useStrings(strings);
  if (!state || state.kind === 'ready') return <>{children}</>;
  switch (state.kind) {
    case 'loading':
      return <Skeleton rows={state.rows ?? 3} variant={state.variant ?? 'rows'} />;
    case 'empty': {
      if (!empty) throw new Error('state "empty" needs an `empty` spec');
      return <SpecEmpty spec={empty} primary={primary} />;
    }
    case 'noMatch':
      return <EmptyState size="sm" icon="search" title={ts('noMatch')} action={<Button onPress={state.onClear}>{t('action.clear')}</Button>} />;
    case 'partial':
      return (
        <>
          <Band tone="warn" size="table" actions={<Button size="sm" busy={state.busy} onPress={state.onRecheck}>{t('outcome.pending.check')}</Button>}>
            {ts('partial')}
          </Band>
          {state.shown > 0 && children}
        </>
      );
    case 'stale':
      return (
        <>
          <Band tone="warn" size="table" error={state.error} actions={<Button size="sm" busy={state.busy} onPress={state.onRetry}>{t('action.retry')}</Button>}>
            {ts('stale')}
          </Band>
          {state.shown > 0 && children}
        </>
      );
    case 'unknown':
      return (
        <Band tone="warn" size="table" actions={<Button size="sm" busy={state.busy} onPress={state.onRecheck}>{t('outcome.pending.check')}</Button>}>
          {state.text}
        </Band>
      );
    case 'failed':
      return <ErrorState size="sm" title={state.title} body={state.body} error={state.error} onRetry={state.onRetry} retrying={state.busy} />;
    case 'readFailed':
      // Nothing to show because the computers' access rules keep the Hub out: the empty place says so, with the way out.
      return <ShutOutOr failures={state.failures}><ComputerReads failures={state.failures} words={state.words} /></ShutOutOr>;
    case 'notHere':
      return (
        <EmptyState
          size="sm"
          icon={state.icon}
          title={state.title}
          body={state.body}
          action={state.way ?? (state.action && <ActionControl action={state.action} variant={state.quiet ? 'secondary' : 'primary'} />)}
          secondary={
            (state.second ?? state.learn) && (
              <>
                {state.second && <ActionControl action={state.second} variant="secondary" />}
                {state.learn && <ActionControl action={state.learn} variant="secondary" />}
              </>
            )
          }
        />
      );
  }
}
